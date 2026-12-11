// Saca el JSON entre @@...@@ de un resultado guardado del navegador.
// Uso: node sacar_json.cjs <archivo_tool-results.txt> <salida.json>
const fs=require('fs');const a=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));let t=a[0].text;
t=t.slice(t.indexOf('"'),t.lastIndexOf('"')+1);t=JSON.parse(t);t=t.slice(t.indexOf('@@')+2,t.lastIndexOf('@@'));fs.writeFileSync(process.argv[3],t);console.log('ok',t.length);
