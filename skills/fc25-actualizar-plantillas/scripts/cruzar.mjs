// Cruza los planteles FC 27 (por id) con el squad file FC 25. Solo lectura.
// Uso: node cruzar.mjs <squad> <planteles_fc27.json>  -> {mismo, otro, nuevo, choque}
import fs from 'node:fs';
import { eaFcFileService } from 'eafc-db-kit';
import { cargarNombres, normalizar } from './comun.mjs';
const [,, src, f27] = process.argv;
const file = await eaFcFileService.read(src, { version: 'FC 25', kind: 'squad' });
const T = n => file.databases[0].tables.find(t => t.name === n);
const { nombre } = await cargarNombres(T);
const P = new Map(T('players').records.map(p => [p.playerid, p]));
const eq = new Map(T('teams').records.map(t => [t.teamid, t.teamname]));
const links = T('teamplayerlinks').records;
const lpf = JSON.parse(fs.readFileSync(f27));
const nom = p => `${nombre(p.firstnameid)} ${nombre(p.lastnameid)} ${nombre(p.commonnameid)}`;
let est = { mismo: 0, otro: 0, nuevo: 0, choque: 0 };
const choques = [];
for (const [tid, ps] of Object.entries(lpf)) for (const p of ps) {
  if (p.loan === 'out') continue;
  const q = P.get(p.id);
  if (!q) { est.nuevo++; continue; }
  const ape = normalizar(p.name.split(' ').slice(-1)[0]);
  if (!normalizar(nom(q)).includes(ape)) { est.choque++; choques.push(`${p.id} FC27 "${p.name}" vs FC25 "${nom(q).trim()}"`); continue; }
  const club = links.filter(l => l.playerid === p.id).map(l => l.teamid);
  if (club.includes(+tid)) est.mismo++; else est.otro++;
}
console.log(est); console.log(choques.slice(0, 40).join('\n'));
