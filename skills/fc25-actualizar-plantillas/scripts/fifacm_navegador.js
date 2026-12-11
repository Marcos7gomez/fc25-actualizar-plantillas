// Extractor de datos FC 27 de FIFACM. Se pega con la herramienta javascript del navegador integrado,
// con una pestaña abierta en https://www.fifacm.com/ (cualquier página del sitio, para usar fetch del mismo origen).
// Todo queda en window.*; se exporta devolviendo '@@' + JSON + '@@' y se guarda con sacar_json.cjs.
//
// LECCIONES (dic 2026):
// - FIFACM limita pedidos: con varios fetch en paralelo devuelve 404 FALSOS (y a veces 500 o fichas vacías).
//   Usar como mucho 2 procesos, 350-400 ms entre pedidos y reintentos con pausa creciente. Un 404 que se repite
//   3 veces es real: jugador retirado o en una liga que FC 27 no tiene.
// - Si se navega la pestaña, se pierde window.*: no navegar mientras corre una bajada.
// - La herramienta corta a los 45 s: lanzar los bucles sin await (window.x = (async()=>{...})()) y consultar
//   el progreso con llamadas cortas (await de ~40 s + contador).
// - Una ficha "ok" puede venir vacía (at = {}): validar que tenga >= 29 atributos y volver a pedirla.
// - Las cesiones a otros clubes ("Loaned Players") no están dentro de .tm-line, así que extraer() devuelve
//   solo a los que juegan físicamente en el club. Así cada jugador aparece en un solo equipo.

// Plantel de un equipo: /27/team/<teamId>/x  (el slug da igual). Los teamId de FC 25 coinciden con FC 27.
window.extraer = (doc) => {
  const out = [];
  doc.querySelectorAll('.tm-line').forEach(line => {
    const sec = (line.querySelector('.tm-line-head .tm-label') || {}).textContent || '';
    line.querySelectorAll('a.hpc').forEach(c => {
      const t = c.querySelector('.hpc-name-txt'), flag = c.querySelector('.hpc-flag');
      const txt = c.textContent.replace(/\s+/g, ' ').trim();
      out.push({
        id: +c.getAttribute('href').split('/')[2], name: t && t.dataset.full,
        ovr: +c.querySelector('.hpc-ovr').firstChild.textContent, pot: +c.querySelector('.hpc-pot').firstChild.textContent,
        pos: [...c.querySelectorAll('.hpc-pos-pill')].map(p => p.textContent.trim()),
        num: +((c.querySelector('.hpc-num') || {}).textContent || '').replace('#', ''),
        nat: flag ? +(flag.src.match(/nations\/(\d+)/) || [])[1] : null,   // ids de nación = los de FC 25
        sec, loan: /^Loan /.test(txt) ? 'in' : '',
      });
    });
  });
  return out;
};

// Ficha de un jugador: /27/player/<id>/x  -> atributos completos, altura, peso, pie, edad, filigranas (sm), pierna mala (wf).
// No hay fecha de nacimiento: solo edad.
window.ficha = (html) => {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const at = {};
  d.querySelectorAll('.pp-stat').forEach(s => { const k = s.querySelector('span').textContent.trim(); if (!(k in at)) at[k] = +s.querySelector('b').textContent; });
  for (const k of ['Diving', 'Handling', 'Kicking', 'Reflexes', 'Speed', 'Positioning']) delete at[k]; // resumen de carta de arquero
  const dd = {}; d.querySelectorAll('.pp-data dt').forEach(dt => dd[dt.textContent.trim()] = dt.nextElementSibling.textContent.replace(/\s+/g, ' ').trim());
  return { at, h: parseInt(dd.Height), w: parseInt(dd.Weight), foot: dd['Preferred Foot'], age: +dd.Age, sm: parseInt(dd['Skill Moves']), wf: parseInt(dd['Weak Foot']) };
};

// Club actual de un jugador (para los que se van): primer enlace a equipo de la ficha.
window.clubDe = (html) => {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const a = d.querySelector('.pp-hero a[href*="/team/"], header a[href*="/team/"], main a[href*="/team/"]') || d.querySelector('a[href*="/27/team/"]');
  return a ? +(a.getAttribute('href').match(/team\/(\d+)/) || [])[1] : null;
};

const pausa = ms => new Promise(r => setTimeout(r, ms));
async function pedir(url, intentos = 3) {
  for (let t = 0; t < intentos; t++) {
    await pausa(380 + t * 1500);
    try { const r = await fetch(url); if (r.ok) return await r.text(); } catch (e) { /* reintentar */ }
  }
  return null; // 404 repetido = real
}

// 1) Planteles: window.bajarEquipos([ids]) -> window.planteles {teamId:[...]}, window.equiposInfo {teamId: título|null}
window.bajarEquipos = ids => (window.equiposP = (async () => {
  window.planteles = {}; window.equiposInfo = {};
  for (const id of ids) {
    const h = await pedir('/27/team/' + id + '/x');
    if (!h) { equiposInfo[id] = null; continue; }
    const d = new DOMParser().parseFromString(h, 'text/html');
    planteles[id] = extraer(d); equiposInfo[id] = d.title.replace(' - Career Mode | FIFACM', '');
  }
})());

// 2) Fichas: window.bajarFichas([ids]) con 2 procesos -> window.fichasN {id: ficha}
window.bajarFichas = ids => {
  window.fichasN = window.fichasN || {};
  const cola = ids.filter(i => !(fichasN[i] && Object.keys(fichasN[i].at).length >= 29));
  const uno = async lista => { for (const id of lista) {
    if (fichasN[id] && Object.keys(fichasN[id].at).length >= 29) continue;
    for (let t = 0; t < 3; t++) { const h = await pedir('/27/player/' + id + '/x', 1); if (!h) continue; const f = ficha(h); if (Object.keys(f.at).length >= 29) { fichasN[id] = f; break; } }
  } };
  return (window.fichasP = Promise.all([uno(cola), uno([...cola].reverse())]));
};

// 3) Destinos de los que se van: window.bajarDestinos([ids]) -> window.destinos {id: {club}}
window.bajarDestinos = ids => {
  window.destinos = window.destinos || {};
  const uno = async lista => { for (const id of lista) {
    if (destinos[id]) continue; destinos[id] = { club: null, pendiente: 1 };
    const h = await pedir('/27/player/' + id + '/x', 2);
    destinos[id] = { club: h ? clubDe(h) : null };
  } };
  return (window.destinosP = Promise.all([uno(ids), uno([...ids].reverse())]));
};

// Progreso (llamar cada ~40 s):
//   await pausa(40000); JSON.stringify({ eq: Object.keys(equiposInfo).length, f: Object.keys(fichasN).length,
//     d: Object.values(destinos).filter(x => !x.pendiente).length })
// Exportar (la salida grande se guarda sola en un archivo de tool-results; sacarla con sacar_json.cjs):
//   '@@' + JSON.stringify(planteles) + '@@'
//   '@@' + JSON.stringify(fichasN) + '@@'
//   '@@' + JSON.stringify(Object.fromEntries(Object.entries(destinos).filter(([k, v]) => v.club))) + '@@'
// Equipos de una copa en FC 27: /27/league/1003 (Libertadores), /27/league/1014 (Sudamericana).
