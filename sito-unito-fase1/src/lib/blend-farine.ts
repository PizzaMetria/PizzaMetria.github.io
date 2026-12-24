import type { Farina } from '../types';
export interface RigaBlend { catalogoId?:string; nome?:string; quota:string; w:string }
export const BLEND_VUOTO: RigaBlend[]=[{nome:'',quota:'100',w:''}];
const numero=(s:string)=>/^\d+(?:[.,]\d+)?$/.test(s.trim())?Number(s.replace(',','.')):NaN;
/** L’ultima quota è sempre il complemento a 100. W e nome sono facoltativi. */
export function leggiBlend(righe:readonly RigaBlend[]) {
 const lista=righe.length?righe:BLEND_VUOTO;
 const quote=lista.slice(0,-1).map(r=>numero(r.quota));
 const somma=quote.reduce((a,b)=>a+b,0),resto=100-somma;
 const forze=lista.map(r=>r.w.trim()===''?null:numero(r.w));
 const errori={quote:quote.map(n=>!Number.isFinite(n)||n<0||n>100),forze:forze.map(n=>n!==null&&(!Number.isFinite(n)||n<100||n>500)),totale:Number.isFinite(somma)&&somma>100?somma:null};
 const valido=lista.length<=4&&!errori.quote.some(Boolean)&&!errori.forze.some(Boolean)&&errori.totale===null;
 const farine:Farina[]=lista.map((r,i)=>({nome:r.nome?.trim().slice(0,80)||undefined,quota:i===lista.length-1?Math.max(0,resto):(quote[i]??0),w:forze[i]}));
 const complete=valido&&farine.every(f=>f.quota<=0||f.w!==null);
 const w=complete?farine.reduce((s,f)=>s+f.quota*(f.w??0)/100,0):null;
 return {valido,farine,w,resto:Number.isFinite(resto)?resto:0,errori,wMancanti:farine.map(f=>valido&&farine.some(x=>x.quota>0&&x.w!==null)&&f.quota>0&&f.w===null)};
}
export function descriviBlend(righe:readonly RigaBlend[]|undefined,grammi:number):string|undefined {
 if(!righe)return undefined;
 const b=leggiBlend(righe);if(!b.valido)throw new Error('Controlla quote e W del mix di farine.');
 const f=b.farine.filter(f=>f.quota>0);
 const righeTesto=f.map((x,i)=>`${x.nome||`Farina ${i+1}`} · ${Number(x.quota.toFixed(2))}% · ${Number((grammi*x.quota/100).toFixed(1))} g${x.w===null?'':` · W ${x.w}`}`);
 return `${righeTesto.join('; ')}. W medio del mix: ${b.w===null?'non disponibile':Math.round(b.w)}.`;
}

/** Quote delle dosi per schermo ed export; la somma conserva il peso originale. */
export function dosiFarine(farine:readonly Farina[]|undefined,grammi:number) {
 if(!farine?.length||farine.length===1&&!farine[0].nome?.trim())return [{nome:'Farina',grammi,quota:100}];
 const usate=farine.filter(f=>f.quota>0);let assegnati=0;
 return usate.map((f,i)=>{const g=i===usate.length-1?grammi-assegnati:grammi*f.quota/100;assegnati+=g;return {nome:f.nome?.trim()||`Farina ${i+1}`,grammi:g,quota:f.quota};});
}
