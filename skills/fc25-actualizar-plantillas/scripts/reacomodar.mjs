// eafc-db-kit 1.1.0 compacta las tablas editadas (solo escribe las filas usadas) y corre las demás.
// FC 25 espera cada tabla con su tamaño original (capacidad completa). Este paso rearma la base:
// cada tabla vuelve a su posición y tamaño originales, con cabecera y filas del archivo editado,
// slots libres en cero, CRC de tabla recalculados y la firma externa (byte 218) recalculada.
// Uso: node reacomodar.mjs <original> <editado-por-la-librería> <salida>
import fs from 'node:fs';
import zlib from 'node:zlib';
const [,, fo, fe, fs_] = process.argv;
const A = fs.readFileSync(fo), B = fs.readFileSync(fe);
const TB = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? ((c << 1) ^ 0x04C11DB7) >>> 0 : (c << 1) >>> 0; TB[i] = c >>> 0; }
const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = (TB[((c >>> 24) ^ b[i]) & 255] ^ (c << 8)) >>> 0; return c >>> 0; };
function tablas(a) {
  const db = a.indexOf(Buffer.from([0x44, 0x42, 0, 8]), 18), len = a.readUInt32LE(db + 8), n = a.readUInt32LE(db + 16), base = db + 28 + 8 * n;
  const t = []; for (let i = 0; i < n; i++) t.push({ code: a.toString('latin1', db + 24 + 8 * i, db + 28 + 8 * i), off: base + a.readUInt32LE(db + 28 + 8 * i) });
  const s = [...t].sort((x, y) => x.off - y.off); s.forEach((x, k) => x.end = k + 1 < s.length ? s[k + 1].off : db + len);
  return { db, len, t };
}
const ta = tablas(A), tb = tablas(B);
if (ta.db !== tb.db || ta.len !== tb.len || ta.t.length !== tb.t.length) throw new Error('Las bases no tienen la misma estructura');
const out = Buffer.from(A);
B.copy(out, 0, 0, ta.db); // cabecera del contenedor (nombre) del editado
let cambiadas = 0;
for (let i = 0; i < ta.t.length; i++) {
  const x = ta.t[i], y = tb.t[i];
  if (x.code !== y.code) throw new Error('Orden de tablas distinto');
  const ra = A.subarray(x.off, x.end), rb = B.subarray(y.off, y.end);
  const nf = rb[24], rec = rb.readUInt32LE(4), cap = rb.readUInt16LE(16), cnt = rb.readUInt16LE(18), canc = rb.readUInt16LE(20);
  const datos = 36 + nf * 16, filas = datos + cnt * rec, capa = datos + cap * rec;
  // ¿cambió algo de la tabla (cabecera o filas)?
  const igual = Buffer.compare(ra.subarray(0, 32), rb.subarray(0, 32)) === 0 && Buffer.compare(ra.subarray(36, filas), rb.subarray(36, filas)) === 0
    && ra.readUInt16LE(18) === cnt;
  if (igual) continue;
  if (ra.readUInt32LE(12) !== 0 || rb.readUInt32LE(12) !== 0 && rb.readUInt32LE(12) !== 0xFFFFFFFF) throw new Error(`${x.code}: tiene strings comprimidos, no soportado`);
  if (capa + 4 > ra.length) throw new Error(`${x.code}: no entra en su tamaño original`);
  const t = out.subarray(x.off, x.end);
  rb.copy(t, 0, 0, filas);                 // cabecera + descriptores + filas válidas
  t.fill(0, filas, capa);                  // slots libres en cero
  if (canc === 0) t.writeUInt16LE(0xFFFF, 22); // sin cancelados: lista libre vacía
  t.writeUInt32LE(crc(t.subarray(0, 32)), 32);
  t.writeUInt32LE(crc(t.subarray(36, t.length - 4)), t.length - 4);
  cambiadas++;
  console.log(`${x.code}: ${ra.readUInt16LE(18)} → ${cnt} filas (cap ${cap})`);
}
out.writeUInt32LE(zlib.crc32(out.subarray(250)) >>> 0, 218);
fs.writeFileSync(fs_, out);
console.log(`Tablas rearmadas: ${cambiadas}. Escrito ${fs_} (${out.length} bytes, original ${A.length}).`);
