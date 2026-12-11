// Verifica los CRC internos (cabecera, directorio, tablas) de la base embebida.
// Uso: node crcdb.mjs <squad>  (debe decir "tablas con CRC malo: 0")
import fs from 'node:fs';
const a = fs.readFileSync(process.argv[2]);
const T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? ((c << 1) ^ 0x04C11DB7) >>> 0 : (c << 1) >>> 0; T[i] = c >>> 0; }
const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = (T[((c >>> 24) ^ b[i]) & 255] ^ (c << 8)) >>> 0; return c >>> 0; };
const db = a.indexOf(Buffer.from([0x44, 0x42, 0, 8]), 18);
const len = a.readUInt32LE(db + 8), n = a.readUInt32LE(db + 16);
console.log('db', db, 'len', len, 'fin', db + len, 'archivo', a.length, 'tablas', n, 'reservado', a.readUInt32LE(db + 12));
const ok = (x, y) => x === y ? 'ok' : `MAL (${x.toString(16)} vs ${y.toString(16)})`;
console.log('cab', ok(crc(a.subarray(db, db + 20)), a.readUInt32LE(db + 20)));
const dirEnd = db + 24 + 8 * n; console.log('dir', ok(crc(a.subarray(db + 24, dirEnd)), a.readUInt32LE(dirEnd)));
const base = dirEnd + 4; const tabs = [];
for (let i = 0; i < n; i++) tabs.push({ code: a.toString('latin1', db + 24 + 8 * i, db + 28 + 8 * i), off: base + a.readUInt32LE(db + 28 + 8 * i) });
const sorted = [...tabs].sort((x, y) => x.off - y.off);
let malos = 0;
for (let i = 0; i < sorted.length; i++) {
  const t = sorted[i], end = i + 1 < sorted.length ? sorted[i + 1].off : db + len;
  const h = ok(crc(a.subarray(t.off, t.off + 32)), a.readUInt32LE(t.off + 32));
  const b = ok(crc(a.subarray(t.off + 36, end - 4)), a.readUInt32LE(end - 4));
  if (h !== 'ok' || b !== 'ok') { malos++; if (malos < 15) console.log(t.code, t.off, end - t.off, 'cab', h, 'cuerpo', b); }
}
console.log('tablas con CRC malo:', malos, '| bytes tras la base:', a.length - (db + len));
