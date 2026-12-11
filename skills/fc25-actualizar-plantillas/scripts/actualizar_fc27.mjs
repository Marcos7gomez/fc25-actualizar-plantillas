// Actualiza equipos de un squad file de FC 25 a partir de datos de FC 27 (FIFACM) bajados con el navegador.
// Uso: node actualizar_fc27.mjs <origen> <config.json> <salida-intermedia>
// config: { planteles: "fc27.json", fichas: "fichas.json", destinos: "destinos.json", ajustes: "ajustes.json"?,
//           nombreEnJuego: "LPF 2026" }
//   planteles: { teamId: [{id,name,ovr,pot,pos[],num,nat}] }  (solo los que juegan en ese club)
//   fichas:    { playerId: {at:{...}, h, w, foot, age, sm, wf} }
//   destinos:  { playerId: {club} }  club actual en FC 27 de los que se van (null o ausente = libre)
//   ajustes:   { playerId: { ovr?, pot?, sm?, at: { "Acceleration": 77, ... } } }  retoques pedidos por el usuario.
//              Los atributos de "at" nunca bajan el valor oficial (se usa el mayor).
//   soloDatos: archivo (o lista) de planteles de tandas anteriores: los jugadores con ajustes que estén ahí
//              reciben atributos FC 27 + ajustes sin moverse de club.
// La salida es INTERMEDIA y NO sirve en el juego: hay que pasarla por reacomodar.mjs, que rearma las tablas
// compactadas por la librería y recalcula la firma.
import fs from 'node:fs';
import path from 'node:path';
import { eaFcFileService } from 'eafc-db-kit';
import { POS } from './comun.mjs';

const [,, src, cfgPath, out] = process.argv;
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const base = path.dirname(cfgPath);
const leer = f => f ? JSON.parse(fs.readFileSync(path.resolve(base, f), 'utf8')) : {};
const planteles = leer(cfg.planteles), fichas = leer(cfg.fichas), destinos = leer(cfg.destinos), ajustes = leer(cfg.ajustes);

const file = await eaFcFileService.read(src, { version: 'FC 25', kind: 'squad' });
const T = n => file.databases[0].tables.find(t => t.name === n);
const LIBRES = 111592, AUX = 131680;
const NACIONALES = new Set([78, 2136]);
const ligaDe = new Map(T('leagueteamlinks').records.map(l => [l.teamid, l.leagueid]));
const existeEquipo = new Set(T('teams').records.map(t => t.teamid));
const esClub = tid => existeEquipo.has(tid) && !NACIONALES.has(ligaDe.get(tid));
const links = () => T('teamplayerlinks').records;
const clubDe = pid => links().filter(l => l.playerid === pid && esClub(l.teamid)).map(l => l.teamid);
const tamano = tid => links().filter(l => l.teamid === tid).length;
const log = [], avisos = [];

function aLibres(pid, desde) {
  file.transferPlayer(pid, AUX, { fromTeamId: desde });
  const link = links().find(l => l.playerid === pid && l.teamid === AUX);
  link.teamid = LIBRES; link.jerseynumber = 99; link.position = 29;
  for (const s of T('default_teamsheets').records.filter(s => s.teamid === AUX))
    for (let i = 0; i < 52; i++) if (s['playerid' + i] === pid) s['playerid' + i] = -1;
}
function traer(pid, a) {
  const cs = clubDe(pid);
  if (cs.includes(a)) return 'ya';
  if (cs.length === 0 || cs.includes(LIBRES)) {
    // Desde Agentes Libres o sin club: poner el vínculo en el auxiliar y traspasar desde ahí.
    let link = links().find(l => l.playerid === pid && l.teamid === LIBRES);
    if (link) { link.teamid = AUX; link.jerseynumber = 98; }
    else throw new Error(`${pid} no tiene club`);
    file.transferPlayer(pid, a, { fromTeamId: AUX });
    return 'libre';
  }
  file.transferPlayer(pid, a, { fromTeamId: cs[0] });
  return cs[0];
}

// --- 1. Qué jugador va a qué equipo
const objetivo = new Map(); // pid -> {team, d}
for (const [tid, ps] of Object.entries(planteles)) for (const d of ps) {
  if (objetivo.has(d.id)) { avisos.push(`${d.name} figura en dos equipos; queda en ${objetivo.get(d.id).team}`); continue; }
  objetivo.set(d.id, { team: +tid, d });
}
const P = new Map(T('players').records.map(p => [p.playerid, p]));
// soloDatos: planteles de otra tanda; los jugadores con ajustes que figuren ahí reciben datos FC 27 sin moverse de club.
const soloDatos = new Map();
for (const sd of [].concat(cfg.soloDatos ?? [])) for (const [tid, ps] of Object.entries(leer(sd))) for (const d of ps) if (ajustes[d.id] && !objetivo.has(d.id)) soloDatos.set(d.id, { team: +tid, d });

// --- 2. Tareas: salidas, llegadas y altas, con reintentos (planteles llenos o sin arquero de recambio)
let tareas = [];
for (const tid of Object.keys(planteles).map(Number))
  for (const l of links().filter(l => l.teamid === tid && !objetivo.has(l.playerid)))
    tareas.push({ tipo: 'sale', pid: l.playerid, desde: tid });
for (const [pid, o] of objetivo) tareas.push({ tipo: P.has(pid) ? 'llega' : 'nuevo', pid, a: o.team, d: o.d });
// Salidas primero, después llegadas y altas.
const nombreDe = pid => objetivo.get(pid)?.d.name ?? pid;

function salir(t) {
  const dst = destinos[t.pid]?.club;
  if (dst && esClub(dst) && dst !== t.desde && !planteles[dst] && tamano(dst) < 52) {
    try { file.transferPlayer(t.pid, dst, { fromTeamId: t.desde }); log.push(`SALE  ${t.pid} ${t.desde} → ${dst}`); return; }
    catch (e) { /* destino sin lugar o con problemas: queda libre */ }
  }
  aLibres(t.pid, t.desde); log.push(`SALE  ${t.pid} ${t.desde} → libre`);
}
function crear(t) {
  const d = t.d, f = fichas[t.pid] ?? {};
  const partes = d.name.trim().split(/\s+/);
  const first = partes.length > 1 ? partes[0] : '', last = partes.length > 1 ? partes.slice(1).join(' ') : partes[0];
  const edad = f.age || 22;
  const input = {
    playerId: t.pid, firstName: first || last, lastName: last, teamId: t.a, nationality: d.nat,
    position: d.pos[0] ?? 'CM', baseRating: d.ovr, potential: Math.max(d.pot, d.ovr),
    birthDate: `${2026 - edad}-06-15`, preferredFoot: 'right',
  };
  if (!first) input.commonName = last;
  if (f.h) input.height = f.h; if (f.w) input.weight = f.w;
  let r;
  try { r = file.createPlayer(input, { autoGenerateId: false }); }
  catch (e) {
    if (!/already used|referenced/i.test(e.message)) throw e;
    // El id de FC 27 está ocupado en FC 25: se crea con un id libre.
    const { playerId, ...sinId } = input; r = file.createPlayer(sinId);
    avisos.push(`${d.name}: id ${t.pid} ocupado en FC 25, creado como ${r.playerId}`);
    fichas[r.playerId] = fichas[t.pid]; objetivo.set(r.playerId, objetivo.get(t.pid)); objetivo.delete(t.pid); t.pid = r.playerId;
  }
  if (f.foot === 'Left') r.player.preferredfoot = 2;   // la librería guarda 'left' mal: FC 25 usa 1=der, 2=izq
  if (!first) r.player.firstnameid = 0;
  P.set(t.pid, r.player);
  log.push(`NUEVO ${d.name} (${t.pid}) ${d.pos.join('/')} ${d.ovr}/${d.pot} → ${t.a}`);
}

let ronda = 0;
while (tareas.length && ronda < 6) {
  ronda++;
  const pend = [];
  for (const t of [...tareas.filter(t => t.tipo === 'sale'), ...tareas.filter(t => t.tipo !== 'sale')]) {
    try {
      if (t.tipo === 'sale') salir(t);
      else if (t.tipo === 'llega') { const de = traer(t.pid, t.a); if (de !== 'ya') log.push(`LLEGA ${nombreDe(t.pid)} ${de} → ${t.a}`); }
      else crear(t);
    } catch (e) { t.err = e.message; pend.push(t); }
  }
  if (pend.length === tareas.length) break;
  tareas = pend;
}
for (const t of tareas) avisos.push(`NO SE PUDO ${t.tipo} ${nombreDe(t.pid)} (${t.pid}): ${t.err}`);

// --- 3. Los creados quedan como jugadores "descargados" (como los nuevos de EA): sin filas de jugador creado.
// Las tablas de creados tienen 80 lugares y no alcanzan; la cara queda genérica igual.
const creados = new Set(T('createplayer').records.map(r => r.create_playerid).filter(id => objetivo.has(id)));
if (creados.size) {
  const t = n => T(n);
  t('createplayer').records = t('createplayer').records.filter(r => !creados.has(r.create_playerid));
  t('editedplayernames').records = t('editedplayernames').records.filter(r => !creados.has(r.playerid));
  for (const n of ['cp_skeletal', 'cp_flesh', 'cp_fat']) {
    const tb = t(n); tb.records = tb.records.filter(r => !creados.has(r.assetid));
  }
  for (const id of creados) { const p = P.get(id); p.iscustomized = 0; p.headassetid = id; p.headclasscode = 1; }
}

// --- 4. Atributos, medias, posiciones, físico y dorsales de FC 27
const MAPA = {
  'Acceleration': 'acceleration', 'Sprint Speed': 'sprintspeed', 'Agility': 'agility', 'Balance': 'balance', 'Jumping': 'jumping',
  'Stamina': 'stamina', 'Strength': 'strength', 'Reactions': 'reactions', 'Aggression': 'aggression', 'Composure': 'composure',
  'Interceptions': 'interceptions', 'Att. Position': 'positioning', 'Vision': 'vision', 'Ball Control': 'ballcontrol',
  'Crossing': 'crossing', 'Curve': 'curve', 'Dribbling': 'dribbling', 'Finishing': 'finishing', 'FK Acc.': 'freekickaccuracy',
  'Heading Acc.': 'headingaccuracy', 'Long Pass': 'longpassing', 'Long Shots': 'longshots', 'Penalties': 'penalties',
  'Short Pass': 'shortpassing', 'Shot Power': 'shotpower', 'Slide Tackle': 'slidingtackle', 'Stand Tackle': 'standingtackle',
  'Volleys': 'volleys', 'Def. Awareness': 'defensiveawareness', 'GK Diving': 'gkdiving', 'GK Handling': 'gkhandling',
  'GK Kicking': 'gkkicking', 'GK Positioning': 'gkpositioning', 'GK Reflexes': 'gkreflexes',
};
const lim = v => Math.max(1, Math.min(99, Math.round(v)));
let conFicha = 0, sinFicha = [];
for (const [pid, o] of [...objetivo, ...soloDatos]) {
  const p = P.get(pid); if (!p) continue;
  const f = fichas[pid], aj = ajustes[pid] ?? {};
  // Los ajustes nunca bajan un valor oficial: se usa el mayor.
  const at = { ...(f?.at ?? {}) };
  for (const [k, v] of Object.entries(aj.at ?? {})) at[k] = Math.max(at[k] ?? 0, v);
  if (f?.at && Object.keys(f.at).length >= 29) {
    conFicha++;
    for (const [k, campo] of Object.entries(MAPA)) if (at[k] !== undefined && campo in p) p[campo] = lim(at[k]);
    if (f.h) p.height = f.h; if (f.w) p.weight = f.w;
    if (f.foot) p.preferredfoot = f.foot === 'Left' ? 2 : 1;
    if (f.sm) p.skillmoves = Math.max(0, Math.min(4, (aj.sm ?? f.sm) - 1));
    if (f.wf) p.weakfootabilitytypecode = Math.max(1, Math.min(5, f.wf));
    // Estadísticas de la carta (solo se muestran): promedios ponderados al estilo EA.
    const a = c => p[c];
    if (o.d.pos[0] === 'GK') {
      p.pacdiv = a('gkdiving'); p.shohan = a('gkhandling'); p.paskic = a('gkkicking'); p.driref = a('gkreflexes');
      p.defspe = lim((a('acceleration') + a('sprintspeed')) / 2); p.phypos = a('gkpositioning');
    } else {
      p.pacdiv = lim(.45 * a('acceleration') + .55 * a('sprintspeed'));
      p.shohan = lim(.45 * a('finishing') + .2 * a('shotpower') + .2 * a('longshots') + .05 * a('positioning') + .05 * a('penalties') + .05 * a('volleys'));
      p.paskic = lim(.35 * a('shortpassing') + .2 * a('vision') + .2 * a('crossing') + .15 * a('longpassing') + .05 * a('curve') + .05 * a('freekickaccuracy'));
      p.driref = lim(.5 * a('dribbling') + .35 * a('ballcontrol') + .1 * a('agility') + .05 * a('balance'));
      p.defspe = lim(.3 * a('defensiveawareness') + .3 * a('standingtackle') + .2 * a('interceptions') + .1 * a('headingaccuracy') + .1 * a('slidingtackle'));
      p.phypos = lim(.5 * a('strength') + .25 * a('stamina') + .2 * a('aggression') + .05 * a('jumping'));
    }
  } else sinFicha.push(o.d.name);
  p.overallrating = aj.ovr ?? o.d.ovr;
  p.potential = Math.max(aj.pot ?? o.d.pot, p.overallrating);
  const pos = o.d.pos.map(x => POS[x]).filter(x => x !== undefined);
  for (let i = 0; i < 4; i++) p['preferredposition' + (i + 1)] = pos[i] ?? -1;
  if (pos[0] === undefined) p.preferredposition1 = 14;
}

for (const [tid, ps] of Object.entries(planteles)) {
  const ls = links().filter(l => l.teamid === +tid);
  const quiere = new Map(ps.filter(d => d.num >= 1 && d.num <= 99).map(d => [d.id, d.num]));
  const usados = new Set(); let libre = 50;
  // Primero los que tienen dorsal propio sin repetir; después el resto desde el 50.
  for (const l of ls) { const n = quiere.get(l.playerid); if (n && !usados.has(n)) { l.jerseynumber = n; usados.add(n); l._ok = true; } }
  for (const l of ls) { if (l._ok) { delete l._ok; continue; } while (usados.has(libre)) libre++; l.jerseynumber = libre; usados.add(libre); }
}

if (cfg.nombreEnJuego) file.inGameName = cfg.nombreEnJuego;
await eaFcFileService.write(src, out, file, { saveIntegrity: 'preserve' });
fs.writeFileSync(out + '.log.txt', [...log, '', 'AVISOS:', ...avisos, '', `Sin ficha FC 27 (solo media): ${sinFicha.join(', ')}`].join('\n'));
const c = k => log.filter(x => x.startsWith(k)).length;
console.log(`Salidas ${c('SALE')}, llegadas ${c('LLEGA')}, nuevos ${c('NUEVO')}, con atributos FC 27 ${conFicha}, avisos ${avisos.length}`);
console.log(avisos.slice(0, 30).join('\n'));
console.log('Intermedio:', out, '→ pasar por reacomodar.mjs');
