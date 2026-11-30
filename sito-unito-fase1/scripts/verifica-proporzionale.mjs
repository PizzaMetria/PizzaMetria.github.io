import {build} from 'esbuild';
import {writeFileSync,mkdirSync} from 'node:fs';
const b=await build({entryPoints:['src/vecchio/lib/biga-proporzionale.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {stimaProporzionale,ritmoBiga,MODELLO_BIGA}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const controls=[['frigo24',[{temperatura:4,ore:24}],55],['ambiente18',[{temperatura:18,ore:18}],45],['misto13+11',[{temperatura:13,ore:13},{temperatura:4,ore:11}],47]];
const rows=controls.map(([name,phases,expected])=>{const r=stimaProporzionale(phases);if(Math.round(r.H)!==expected)throw Error('Regressione '+name);return {name,...r,display:Math.round(r.H)};});
for(let H=40;H<=60;H++){let last=0;for(let n=20;n<=270;n++){const r=ritmoBiga(H,n/10);if(!Number.isFinite(r)||r<last-1e-12)throw Error('Ritmo non monotono');last=r;}}
mkdirSync('verifica-proporzionale',{recursive:true});writeFileSync('verifica-proporzionale/risultati.json',JSON.stringify({model:MODELLO_BIGA,rows,meaning:'Regressioni numeriche, non misura di accuratezza fisica. Nessuna ricalibrazione da ricette.'},null,2)+'\n');console.log(JSON.stringify(rows));
