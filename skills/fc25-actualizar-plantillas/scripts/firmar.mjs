// Recalcula la firma de un squad file de FC 25: CRC32 (zlib) de los bytes 250..fin, guardado little-endian en el byte 218.
// Uso: node firmar.mjs <archivo> [--check]
import fs from 'node:fs';
import zlib from 'node:zlib';
const [,, f, flag] = process.argv;
const a = fs.readFileSync(f);
if (a.toString('latin1', 0, 8) !== 'FBCHUNKS') throw new Error('No es un archivo FBCHUNKS');
const crc = zlib.crc32(a.subarray(250)) >>> 0, actual = a.readUInt32LE(218);
console.log(`${f}: guardada ${actual.toString(16)} | calculada ${crc.toString(16)} | ${crc === actual ? 'OK' : 'NO COINCIDE'}`);
if (flag !== '--check' && crc !== actual) { a.writeUInt32LE(crc, 218); fs.writeFileSync(f, a); console.log('Firma corregida.'); }
