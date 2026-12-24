import {useId,useState} from 'react';
import {CampoNumero} from './CampoNumero';
import {leggiTeglie,leggiRigaTeglia,erroriTeglia,LATI_TEGLIA,DIAMETRO_TEGLIA,MAX_TEGLIE,nuovaTeglia,type RigaTeglia} from '../lib/teglie';
export function ElencoTeglie({value,onChange,forme=false}:{value:readonly RigaTeglia[];onChange:(righe:RigaTeglia[])=>void;forme?:boolean}) {
 const prefisso=useId();const [avviso,setAvviso]=useState('');
 const esito=leggiTeglie(value);
 const cambia=(i:number,patch:Partial<RigaTeglia>)=>{setAvviso('');onChange(value.map((t,j)=>i===j?{...t,...patch}:t));};
 const totale=value.reduce((s,t)=>s+(Number(t.quantita)||0),0);
 const bottone='min-h-11 rounded-lg border border-bordo bg-crema-scuro px-3 py-2 text-sm font-semibold';
 return <div className="space-y-4">
  {value.map((t,i)=>{const errori=erroriTeglia(leggiRigaTeglia(t));return <fieldset key={i} className="min-w-0 rounded-xl border border-bordo bg-carta/60 p-3 sm:p-4">
   <legend className="px-2 text-sm font-semibold">Misura {i+1}</legend>
   <div className="space-y-3">
    <CampoNumero id={`${prefisso}-${i}-quantita`} label="Quantità" value={t.quantita} error={errori.quantita} onChange={quantita=>cambia(i,{quantita})} incremento={1} minimo={1} decimali={0} inputMode="numeric"/>
    {forme?<label className="block text-sm">Forma<select className="mt-1 block w-full rounded-lg border border-bordo bg-crema p-3" value={t.forma} onChange={e=>cambia(i,{forma:e.target.value as RigaTeglia['forma']})}><option value="rettangolare">Teglia rettangolare</option><option value="tonda">Teglia tonda</option></select></label>:null}
    <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
    {t.forma==='tonda'?<CampoNumero id={`${prefisso}-${i}-diametro`} label="Diametro del fondo" unit="cm" value={t.diametro} error={errori.diametro} onChange={diametro=>cambia(i,{diametro})} incremento={1} minimo={DIAMETRO_TEGLIA.min} massimo={DIAMETRO_TEGLIA.max} decimali={1} inputMode="decimal"/>:
    <><CampoNumero id={`${prefisso}-${i}-a`} label="Lato A" unit="cm" value={t.latoA} error={errori.latoA} onChange={latoA=>cambia(i,{latoA})} incremento={1} minimo={LATI_TEGLIA.min} massimo={LATI_TEGLIA.max} decimali={1} inputMode="decimal"/>
    <CampoNumero id={`${prefisso}-${i}-b`} label="Lato B" unit="cm" value={t.latoB} error={errori.latoB} onChange={latoB=>cambia(i,{latoB})} incremento={1} minimo={LATI_TEGLIA.min} massimo={LATI_TEGLIA.max} decimali={1} inputMode="decimal"/></>}
    </div>
    <p className="text-sm text-inchiostro-tenue">Scelta rapida</p><div className="flex flex-wrap gap-2">
     <button type="button" className={bottone} onClick={()=>cambia(i,{forma:'rettangolare',latoA:'30',latoB:'40'})}>30 × 40 cm</button>
     <button type="button" className={bottone} onClick={()=>cambia(i,{forma:'rettangolare',latoA:'40',latoB:'35'})}>40 × 35 cm</button>
     {forme && ['26','21,5'].map(fondo=>
       <button key={fondo} type="button" className={bottone} onClick={()=>cambia(i,{forma:'tonda',diametro:fondo})}>
         Ø {fondo} cm
       </button>)}
     {value.length>1?<button type="button" className={`${bottone} text-errore`} aria-label={`Elimina misura ${i+1}`} onClick={()=>{setAvviso('');onChange(value.filter((_,j)=>j!==i));}}>Elimina</button>:null}
    </div>
   </div>
  </fieldset>;})}
  <button type="button" className={bottone} onClick={()=>{
   if(value.length>=MAX_TEGLIE||totale>=MAX_TEGLIE){setAvviso(`Puoi calcolare al massimo ${MAX_TEGLIE} teglie complessive.`);return;}
   onChange([...value,nuovaTeglia()]);setAvviso('');
  }}>Aggiungi un’altra misura</button>
  {esito.errore||avviso?<p role="alert" tabIndex={-1} data-errore-teglie className="rounded-lg border border-errore/40 bg-errore/10 p-3 text-sm text-errore">{esito.errore||avviso}</p>:null}
 </div>;
}
