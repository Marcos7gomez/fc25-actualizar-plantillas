// Consultas de solo lectura sobre un squad file de EA SPORTS FC 25.
// Uso:
//   node consultar.mjs <squad> plantel <teamId[,teamId...]>
//   node consultar.mjs <squad> buscar <apellido[+nombre]> [...]
//   node consultar.mjs <squad> equipos <regex>
//   node consultar.mjs <squad> ligas <regex>          (lista los equipos de cada liga que coincide)
//   node consultar.mjs <squad> naciones <regex>
//   node consultar.mjs <squad> info
import { eaFcFileService } from 'eafc-db-kit';
import { cargarNombres, normalizar } from './comun.mjs';

const [,, src, cmd, ...args] = process.argv;
if (!src || !cmd) { console.error('Uso: node consultar.mjs <squad> <plantel|buscar|equipos|ligas|naciones|info> ...'); process.exit(1); }
const file = await eaFcFileService.read(src, { version: 'FC 25', kind: 'squad' });
const T = n => file.databases[0].tables.find(t => t.name === n);
const { nombre, naciones } = await cargarNombres(T);
const equipos = new Map(T('teams').records.map(t => [t.teamid, t.teamname]));
const links = T('teamplayerlinks').records;
const jugadores = new Map(T('players').records.map(p => [p.playerid, p]));
const nombreJugador = p => {
  const e = T('editedplayernames').records.find(r => r.playerid === p.playerid);
  if (e) return (e.commonname || `${e.firstname} ${e.surname}`).trim();
  const c = nombre(p.commonnameid);
  return c ? c : `${nombre(p.firstnameid)} ${nombre(p.lastnameid)}`.trim();
};

if (cmd === 'info') {
  console.log('Nombre interno:', file.inGameName);
  for (const t of file.databases[0].tables) console.log(t.name, t.records.length);
} else if (cmd === 'plantel') {
  for (const tid of args[0].split(',').map(Number)) {
    const ls = links.filter(l => l.teamid === tid);
    console.log(`# ${tid} ${equipos.get(tid)} (${ls.length} jugadores)`);
    console.log('playerid | nombre | pos | media | potencial | dorsal | nacionalidad | pie(1=der,2=izq)');
    for (const l of ls) {
      const p = jugadores.get(l.playerid);
      console.log([l.playerid, nombreJugador(p), p.preferredposition1, p.overallrating, p.potential, l.jerseynumber, naciones.get(p.nationality), p.preferredfoot].join(' | '));
    }
  }
} else if (cmd === 'buscar') {
  for (const q of args) {
    const [ape, nom] = normalizar(q).split('+');
    const hits = T('players').records.filter(p => {
      const f = normalizar(nombre(p.firstnameid)), l = normalizar(nombre(p.lastnameid)), c = normalizar(nombre(p.commonnameid));
      return (l.includes(ape) || c.includes(ape)) && (!nom || f.includes(nom) || c.includes(nom));
    });
    console.log(`${q} => ${hits.length ? '' : 'NO ESTÁ EN EL ARCHIVO'}`);
    for (const p of hits.slice(0, 10))
      console.log(`  ${p.playerid} | ${nombreJugador(p)} | ${p.overallrating}/${p.potential} | ${links.filter(l => l.playerid === p.playerid).map(l => `${l.teamid}:${equipos.get(l.teamid)}`).join(' / ')}`);
  }
} else if (cmd === 'equipos') {
  const r = new RegExp(args[0], 'i');
  for (const [id, n] of equipos) if (r.test(n) || r.test(normalizar(n))) console.log(id, n, `(${links.filter(l => l.teamid === id).length} jugadores)`);
} else if (cmd === 'ligas') {
  const r = new RegExp(args[0], 'i'); const ltl = T('leagueteamlinks').records;
  for (const l of T('leagues').records.filter(l => r.test(l.leaguename))) {
    const ts = ltl.filter(x => x.leagueid === l.leagueid);
    console.log(`# ${l.leagueid} ${l.leaguename} (${ts.length} equipos)`);
    console.log(ts.map(x => `${x.teamid}:${equipos.get(x.teamid)}`).join(' | '));
  }
} else if (cmd === 'naciones') {
  const r = new RegExp(args[0], 'i');
  for (const [id, n] of naciones) if (r.test(n)) console.log(id, n);
} else { console.error('Comando desconocido:', cmd); process.exit(1); }
