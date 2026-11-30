import { useState } from 'react';
import { ingressoFrigoDaOre, oreDaIngressoFrigo, oreTraIstanti } from '../lib/orari';
import { minutiDaOre } from '../lib/durate';
interface Props { id:string; inizio:string; fine:string; ore:string; onChange:(ore:string)=>void; frigoPrima?:boolean; onOrdineChange?:(prima:boolean)=>void }
function UnitaDurata({id,label,value,step,onChange,puoDiminuire}:{id:string;label:string;value:number|null;step:number;puoDiminuire?:boolean;onChange:(n:number|null)=>void}) {
 return <div className="min-w-0"><label htmlFor={id} className="mb-1 block text-center text-sm font-medium">{label}</label>
 <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-1">
 <button type="button" aria-label={`Diminuisci ${label.toLowerCase()}`} disabled={value===null||!(puoDiminuire??value>0)} onClick={()=>onChange((value??0)-step)} className="min-h-11 rounded-xl border border-bordo bg-carta text-xl font-semibold disabled:opacity-40">−</button>
 <input id={id} type="number" min={0} value={value??''} inputMode="numeric" onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))} className="min-h-11 w-full min-w-0 rounded-xl border border-bordo bg-carta px-1 py-2 text-center text-base tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
 <button type="button" aria-label={`Aumenta ${label.toLowerCase()}`} disabled={value===null} onClick={()=>onChange((value??0)+step)} className="min-h-11 rounded-xl border border-bordo bg-carta text-xl font-semibold disabled:opacity-40">+</button>
 </div></div>;
}
/** Durata ambiente e confine delle fasi sono sempre sincronizzati al minuto. */
export function TempoAmbienteBiga({id,inizio,fine,ore,onChange,frigoPrima=false,onOrdineChange}:Props) {
 const [bozza,setBozza]=useState<{valore:string;origine:string}|null>(null);
 const ambiente=minutiDaOre(ore),totaleOre=oreTraIstanti(inizio,fine);
 const totale=totaleOre===null?null:Math.round(totaleOre*60);
 const prima=frigoPrima?(ambiente===null||totale===null?null:totale-ambiente):ambiente;
 const confine=frigoPrima?ingressoFrigoDaOre(fine,String(-(ambiente??NaN)/60)):ingressoFrigoDaOre(inizio,ore);
 const origine=`${inizio}|${fine}|${ore}|${frigoPrima}`;
 const valore=bozza?.origine===origine?bozza.valore:confine;
 const fuori=ambiente!==null&&(ambiente<0||(totale!==null&&ambiente>totale));
 function cambia(n:number|null){setBozza(null);const minutiAmbiente=n===null?null:frigoPrima?(totale===null?null:totale-n):n;onChange(minutiAmbiente===null?'':String(minutiAmbiente/60).replace('.',','));}
 function cambiaConfine(value:string){const nuove=frigoPrima?oreDaIngressoFrigo(value,fine):oreDaIngressoFrigo(inizio,value);setBozza({valore:value,origine:`${inizio}|${fine}|${nuove}|${frigoPrima}`});onChange(nuove);}
 const giorno=valore.split('T')[0]??'',ora=valore.split('T')[1]??'';
 return <div className="min-w-0 space-y-3">
 {onOrdineChange?<fieldset><legend className="mb-1 text-sm font-medium">Ordine di maturazione</legend><div className="grid grid-cols-2 gap-2">{[false,true].map(prima=><button key={String(prima)} type="button" aria-pressed={frigoPrima===prima} onClick={()=>{setBozza(null);onOrdineChange(prima);}} className={`min-h-11 rounded-xl border px-2 py-2 text-sm font-medium ${frigoPrima===prima?'border-sabbia bg-crema-scuro':'border-bordo bg-carta'}`}>{prima?'Prima frigo, poi ambiente':'Prima ambiente, poi frigo'}</button>)}</div></fieldset>:null}
 <fieldset><legend className="mb-1 text-sm font-medium">{frigoPrima?'Tempo in frigorifero':'Tempo a temperatura ambiente'}</legend><div className="grid grid-cols-2 gap-3">
 <UnitaDurata id={id} label="Ore" value={prima===null?null:Math.floor(prima/60)} step={1} onChange={n=>cambia(n===null?null:n*60+(prima??0)%60)}/>
 <UnitaDurata id={`${id}-minuti`} label="Minuti" puoDiminuire={prima!==null&&prima>0} value={prima===null?null:prima%60} step={1} onChange={n=>cambia(n===null?null:Math.floor((prima??0)/60)*60+n)}/>
 </div></fieldset>
 <fieldset className="min-w-0"><legend className="mb-1 text-sm font-medium">{frigoPrima?'Togli dal frigorifero':'Metti in frigorifero'}</legend>
 <div className="mx-auto grid w-full max-w-sm grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)] gap-2">
 <input aria-label={frigoPrima?'Ora di uscita dal frigorifero':'Ora di ingresso in frigorifero'} type="time" aria-invalid={fuori||undefined} step={60} value={ora} onChange={e=>cambiaConfine(giorno&&e.target.value?`${giorno}T${e.target.value}`:'')} className="min-h-11 w-full min-w-0 rounded-xl border border-bordo bg-carta px-2 py-2 text-center text-base"/>
 <input aria-label={frigoPrima?'Giorno di uscita dal frigorifero':'Giorno di ingresso in frigorifero'} type="date" aria-invalid={fuori||undefined} value={giorno} onChange={e=>cambiaConfine(e.target.value&&ora?`${e.target.value}T${ora}`:'')} className="min-h-11 w-full min-w-0 rounded-xl border border-bordo bg-carta px-2 py-2 text-center text-base"/>
 </div></fieldset>
 {fuori?<p role="alert" className="text-sm text-errore">Il cambio di fase è fuori dal programma: modifica la durata o gli orari.</p>:null}
 </div>;
}
