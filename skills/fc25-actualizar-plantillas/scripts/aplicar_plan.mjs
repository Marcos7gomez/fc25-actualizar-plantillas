// Aplica un plan JSON de traspasos, altas, medias y dorsales a una COPIA de un squad file de FC 25.
// Uso: node aplicar_plan.mjs <squad_origen> <plan.json> <squad_salida>
// La salida de este script es INTERMEDIA: pasarla después por reacomodar.mjs (la librería compacta tablas y FC 25 la da por dañada).
// Nunca escribe sobre el origen. Ver ejemplos/plan-boca-2026.json para el formato.
import { eaFcFileService, PLAYER_ATTRIBUTES } from 'eafc-db-kit';
import fs from 'node:fs';
import { POS } from './comun.mjs';

const [,, src, planPath, out] = process.argv;
if (!src || !planPath || !out) { console.error('Uso: node aplicar_plan.mjs <origen> <plan.json> <salida>'); process.exit(1); }
if (fs.existsSync(out)) { console.error('La salida ya existe; elegí otro nombre o borrala primero:', out); process.exit(1); }
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const file = await eaFcFileService.read(src, { version: 'FC 25', kind: 'squad' });
const T = n => file.databases[0].tables.find(t => t.name === n);
const LIBRES = plan.agentesLibresId ?? 111592;   // "Agentes Libres"
const AUX = plan.equipoAuxiliarId ?? 131680;      // "DT agentes libres": equipo casi vacío usado de paso
const log = [];

// Agentes Libres tiene más vínculos (85+) que lugares en su hoja (52), y la librería lo considera "lleno".
// Truco: traspasar al equipo auxiliar (así la librería limpia bien la hoja, roles y titulares del club de origen)
// y después mover el vínculo a Agentes Libres a mano, con dorsal 99 y posición 29 como los demás libres.
function aLibres(pid, desde) {
  file.transferPlayer(pid, AUX, { fromTeamId: desde });
  const link = T('teamplayerlinks').records.find(l => l.playerid === pid && l.teamid === AUX);
  link.teamid = LIBRES; link.jerseynumber = 99; link.position = 29;
  for (const s of T('default_teamsheets').records.filter(s => s.teamid === AUX))
    for (let i = 0; i < 52; i++) if (s['playerid' + i] === pid) s['playerid' + i] = -1;
}

const ids = {}; // claves de jugadores creados -> playerid
const resolver = k => (typeof k === 'string' && ids[k] !== undefined) ? ids[k] : Number(k);

for (const eq of plan.equipos) {
  const TEAM = eq.teamId;
  log.push(`# ${eq.nombre ?? TEAM}`);

  for (const s of eq.salidas ?? []) {
    if (s.a === 'libre' || s.a === LIBRES) aLibres(s.playerId, TEAM);
    else file.transferPlayer(s.playerId, s.a, { fromTeamId: TEAM });
    log.push(`SALE  ${s.nota ?? s.playerId}`);
  }
  for (const l of eq.llegadas ?? []) {
    if (l.desde === LIBRES) {
      // Desde Agentes Libres: mover el vínculo directamente (la librería no puede tocar esa hoja).
      const link = T('teamplayerlinks').records.find(x => x.playerid === l.playerId && x.teamid === LIBRES);
      if (!link) throw new Error(`${l.playerId} no está en Agentes Libres`);
      link.teamid = AUX; link.jerseynumber = 98;
      file.transferPlayer(l.playerId, TEAM, { fromTeamId: AUX });
    } else file.transferPlayer(l.playerId, TEAM, { fromTeamId: l.desde });
    log.push(`LLEGA ${l.nota ?? l.playerId}`);
  }
  for (const [i, n] of (eq.nuevos ?? []).entries()) {
    const { clave, posicionPrincipal, preferredFoot, ...input } = n;
    // BUG de eafc-db-kit 1.1.0: codifica "left" como 0, pero FC 25 usa 1 = derecho, 2 = zurdo.
    const r = file.createPlayer({ ...input, preferredFoot: 'right', teamId: TEAM }, { randomize: { seed: (plan.semilla ?? 2026) + i, variation: 3 } });
    if (preferredFoot === 'left') r.player.preferredfoot = 2;
    if (posicionPrincipal) r.player.preferredposition1 = POS[posicionPrincipal] ?? posicionPrincipal;
    ids[clave ?? `${n.firstName} ${n.lastName}`] = r.playerId;
    log.push(`NUEVO ${n.firstName} ${n.lastName} (id ${r.playerId}) ${n.position} ${n.baseRating ?? 70}/${n.potential ?? ''}`);
  }
}

// Medias/potenciales: se suma la diferencia a todos los atributos (>25, para no tocar los de arquero en
// jugadores de campo ni viceversa) para que la media guardada sea coherente con los atributos.
const P = new Map(T('players').records.map(p => [p.playerid, p]));
for (const eq of plan.equipos) {
  for (const [k, [ovr, pot]] of Object.entries(eq.medias ?? {})) {
    const p = P.get(resolver(k)); if (!p) throw new Error('Jugador no encontrado para medias: ' + k);
    const d = ovr - p.overallrating;
    for (const a of PLAYER_ATTRIBUTES) if (typeof p[a] === 'number' && p[a] > 25) p[a] = Math.max(1, Math.min(99, p[a] + d));
    log.push(`MEDIA ${k}: ${p.overallrating}/${p.potential} → ${ovr}/${pot}`);
    p.overallrating = ovr; p.potential = Math.max(pot, ovr);
  }
  for (const [k, pos] of Object.entries(eq.posiciones ?? {})) P.get(resolver(k)).preferredposition1 = POS[pos] ?? pos;

  if (eq.dorsales) {
    const ls = T('teamplayerlinks').records.filter(l => l.teamid === eq.teamId);
    const quiere = new Map(Object.entries(eq.dorsales).map(([k, n]) => [resolver(k), n]));
    const usados = new Set(quiere.values()); let libre = eq.primerDorsalLibre ?? 50;
    for (const l of ls) {
      if (quiere.has(l.playerid)) l.jerseynumber = quiere.get(l.playerid);
      else { while (usados.has(libre)) libre++; l.jerseynumber = libre; usados.add(libre); }
    }
    const nums = ls.map(l => l.jerseynumber); const dup = nums.filter((n, i) => nums.indexOf(n) !== i);
    if (dup.length) throw new Error(`Dorsales duplicados en ${eq.teamId}: ${dup}`);
    if (nums.some(n => n < 1 || n > 99)) throw new Error('Dorsal fuera de 1..99');
  }
}

// Nombre que aparece en Perfil → Cargar plantillas (Latin-1, debe caber en el espacio original).
if (plan.nombreEnJuego) file.inGameName = plan.nombreEnJuego;
// 'preserve' es obligatorio en squad files: con el valor por defecto la librería falla con
// "Save integrity areas overlap a database".
await eaFcFileService.write(src, out, file, { saveIntegrity: 'preserve' });
// 'preserve' deja la firma vieja y el juego dice "archivo dañado": FC 25 guarda en el byte 218
// el CRC32 (zlib) de los bytes 250..fin. Se recalcula acá.
{ const zlib = await import('node:zlib'); const b = fs.readFileSync(out); b.writeUInt32LE(zlib.crc32(b.subarray(250)) >>> 0, 218); fs.writeFileSync(out, b); }
console.log(log.join('\n'));
console.log('Escrito:', out);
