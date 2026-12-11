// Lista los jugadores de los equipos objetivo que no están en ningún plantel FC 27 objetivo.
// Uso: node salientes.mjs <squad> <planteles_fc27.json> <salida.json>
import fs from 'node:fs';
import { eaFcFileService } from 'eafc-db-kit';
const [,, src, f27, out] = process.argv;
const file = await eaFcFileService.read(src, { version: 'FC 25', kind: 'squad', tables: ['teamplayerlinks'] });
const links = file.databases[0].tables.find(t => t.name === 'teamplayerlinks').records;
const lpf = JSON.parse(fs.readFileSync(f27));
const quiere = new Set(Object.values(lpf).flat().map(p => p.id));
const sal = links.filter(l => lpf[l.teamid] && !quiere.has(l.playerid)).map(l => [l.playerid, l.teamid]);
fs.writeFileSync(out, JSON.stringify(sal)); console.log(sal.length, 'salientes');
