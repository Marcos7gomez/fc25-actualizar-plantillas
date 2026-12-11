// Compara el squad original con el editado: filas por tabla, nombre interno, tamaño y
// que el archivo nuevo se pueda leer completo. Uso: node verificar.mjs <original> <editado>
import { eaFcFileService } from 'eafc-db-kit';
import fs from 'node:fs';

const [,, a, b] = process.argv;
const A = await eaFcFileService.read(a, { version: 'FC 25', kind: 'squad' });
const B = await eaFcFileService.read(b, { version: 'FC 25', kind: 'squad' });
console.log('Nombre interno:', JSON.stringify(A.inGameName), '→', JSON.stringify(B.inGameName));
console.log('Tamaño:', fs.statSync(a).size, '→', fs.statSync(b).size, '(en squads embebidos debe ser igual)');
for (const t of A.databases[0].tables) {
  const u = B.databases[0].tables.find(x => x.name === t.name);
  if (!u) console.log('FALTA TABLA', t.name);
  else if (t.records.length !== u.records.length) console.log(`filas ${t.name}: ${t.records.length} → ${u.records.length}`);
}
// Cada vínculo debe apuntar a un jugador y equipo existentes.
const T = n => B.databases[0].tables.find(t => t.name === n);
const pids = new Set(T('players').records.map(p => p.playerid)), tids = new Set(T('teams').records.map(t => t.teamid));
const rotos = T('teamplayerlinks').records.filter(l => !pids.has(l.playerid) || !tids.has(l.teamid));
console.log(rotos.length ? `VÍNCULOS ROTOS: ${rotos.length}` : 'Vínculos OK');
