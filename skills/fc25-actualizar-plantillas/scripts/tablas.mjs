// Diagnóstico: compara las cabeceras de tablas (offset, capacidad, filas) de dos squad files.
// Uso: node tablas.mjs <original> <editado>
import fs from 'node:fs';
function parse(f){const a=fs.readFileSync(f);const db=a.indexOf(Buffer.from([0x44,0x42,0,8]),18);const len=a.readUInt32LE(db+8),n=a.readUInt32LE(db+16);const base=db+28+8*n;const t=[];
for(let i=0;i<n;i++)t.push({i,code:a.toString('latin1',db+24+8*i,db+28+8*i),off:base+a.readUInt32LE(db+28+8*i)});
const s=[...t].sort((x,y)=>x.off-y.off);s.forEach((x,k)=>{x.end=k+1<s.length?s[k+1].off:db+len;const o=x.off;x.h={res0:a.readUInt32LE(o),rec:a.readUInt32LE(o+4),bits:a.readUInt32LE(o+8),strlen:a.readUInt32LE(o+12),cap:a.readUInt16LE(o+16),cnt:a.readUInt16LE(o+18),canc:a.readUInt16LE(o+20),res22:a.readUInt16LE(o+22),nf:a[o+24],res25:a.subarray(o+25,o+32).toString('hex')};x.body=a.subarray(o+36,x.end-4)});return t}
const A=parse(process.argv[2]),B=parse(process.argv[3]);
for(let i=0;i<A.length;i++){const x=A[i],y=B[i];const same=Buffer.compare(x.body,y.body)===0;if(!same||JSON.stringify(x.h)!==JSON.stringify(y.h)){console.log(x.code,'size',x.end-x.off,'->',y.end-y.off);console.log('  A',JSON.stringify(x.h));console.log('  B',JSON.stringify(y.h));}}
