// Banco di prova: riusa il motore biga storico e la costante termica degli impasti.
// Nessuna modifica al motore operativo o all'interfaccia del sito.
import {build} from 'esbuild';
const bundled=await build({stdin:{contents:"export {costanteTempo} from './src/lib/inerzia.ts'; export {oreDecimali} from './src/vecchio/lib/motore-biga.ts';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {costanteTempo,oreDecimali}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
function simula(H,massa,iniziale,fasi,passo=1/60){
 const tau=costanteTempo(massa,'massa'); let T=iniziale,I=0;
 for(const [ore,amb] of fasi){
  const n=Math.max(1,Math.ceil(ore/passo)),dt=ore/n;
  for(let i=0;i<n;i++){
   const mid=amb+(T-amb)*Math.exp(-dt/(2*tau));
   I+=dt/oreDecimali(H,mid);
   T=amb+(T-amb)*Math.exp(-dt/tau);
  }
 }
 return {indice:I,temperaturaFinale:T,tau};
}
function prova(nome,massa,H,T0,fasi){
 const s=simula(H,massa,T0,fasi),ref=simula(H,massa,T0,fasi,1/240);
 const lo=simula(40,massa,T0,fasi).indice,hi=simula(60,massa,T0,fasi).indice;
 let soluzione=null;
 if(lo<=1&&hi>=1){let a=40,b=60;for(let i=0;i<40;i++){const c=(a+b)/2;if(simula(c,massa,T0,fasi).indice<1)a=c;else b=c;}soluzione=(a+b)/2;}
 return {nome,massaG:massa,H,inizialeC:T0,...s,HperIndice1:soluzione,indiciH40H60:[lo,hi],scartoPasso:Math.abs(s.indice-ref.indice)};
}
const risultati=[
 prova('18h18 equilibrio',1500,45,18,[[18,18]]),
 prova('24h4 chiusura21',1500,55,21,[[24,4]]),
 prova('13h13 poi11h4',1500,55,21,[[13,13],[11,4]]),
 prova('11h4 poi13h13',1500,55,21,[[11,4],[13,13]]),
 ...[500,1500,3000].map(m=>prova('massa 13+11',m,55,25,[[13,13],[11,4]])),
];
console.log(JSON.stringify({regola:'I = integrale dt / D(H,T_impasto(t)); tau dal codice inerzia.ts; nessun correttivo freddo aggiunto',risultati},null,2));
