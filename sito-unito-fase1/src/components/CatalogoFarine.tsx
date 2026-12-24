import {useId,useRef,useState} from 'react';
import {CATALOGO_FARINE,campiDaCatalogo,cercaFarine} from '../lib/catalogo-farine';
interface Props {indice:number;catalogoId?:string;onSelect:(v:{nome?:string;w?:string;catalogoId?:string})=>void}
const MARCHE=['Caputo','Le 5 Stagioni','Lidl · Belbake'];
export function CatalogoFarine({indice,catalogoId,onSelect}:Props){
 const pannello=useRef<HTMLDetailsElement>(null),id=useId();
 const [ricerca,setRicerca]=useState(''),[marca,setMarca]=useState('');
 const selezionata=CATALOGO_FARINE.find(f=>f.id===catalogoId);
 const risultati=cercaFarine(ricerca).filter(f=>!marca||f.marca===marca);
 const scegli=(id:string)=>{onSelect(campiDaCatalogo(id)??{catalogoId:undefined});setRicerca('');if(pannello.current)pannello.current.open=false;};
 return <div className="col-span-2 min-w-0">
 <details ref={pannello} className="rounded-xl border border-bordo bg-crema px-3 py-3">
 <summary className="cursor-pointer text-base font-medium text-oro-chiaro">{selezionata?'Cambia farina dal catalogo':'Scegli dal catalogo'}</summary>
 <div className="mt-4 space-y-4">
 <div><label htmlFor={`${id}-marca`} className="mb-1.5 block text-sm font-semibold">Marca</label>
 <select id={`${id}-marca`} value={marca} onChange={e=>setMarca(e.target.value)} className="min-h-12 w-full rounded-lg border border-bordo bg-carta px-3 text-base"><option value="">Tutte le marche</option>{MARCHE.map(m=><option key={m} value={m}>{m}</option>)}</select></div>
 <div><label htmlFor={`${id}-cerca`} className="mb-1.5 block text-sm font-semibold">Cerca la farina</label>
 <input id={`${id}-cerca`} type="search" placeholder="Nome o marca della farina" value={ricerca} onChange={e=>setRicerca(e.target.value)} className="min-h-12 w-full rounded-lg border border-bordo bg-carta px-3 text-base"/></div>
 <p role="status" className="text-sm text-inchiostro-tenue">{risultati.length} {risultati.length===1?'farina disponibile':'farine disponibili'}</p>
 <ul className="max-h-72 space-y-2 overflow-y-auto" aria-label={`Risultati per la farina ${indice+1}`}>
 {risultati.map(f=><li key={f.id}><button type="button" onClick={()=>scegli(f.id)} aria-pressed={catalogoId===f.id} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-lg border border-bordo bg-carta px-3 py-3 text-left hover:border-terracotta aria-pressed:border-terracotta">
 <span className="min-w-0"><span className="block text-sm text-inchiostro-tenue">Marca: {f.marca}</span><span className="mt-1 block text-base font-semibold">{f.nome}</span></span>
 <span className="shrink-0 rounded-lg bg-crema-scuro px-2 py-2 text-center"><span className="block text-base font-semibold">W {f.w}</span>{f.criterio==='stima-utente'?<span className="block text-sm">stimato</span>:f.criterio==='rivenditore'?<span className="block text-sm">rivenditore</span>:null}</span>
 </button></li>)}
 </ul>
 {!risultati.length?<p className="text-sm">Nessuna farina trovata. Puoi usare i campi manuali sotto.</p>:null}
 <div className="border-t border-bordo pt-3"><button type="button" onClick={()=>scegli('')} className="min-h-11 text-sm underline">Inserimento manuale</button></div>
 </div></details>
 {selezionata?<p className="mt-2 text-sm leading-relaxed text-inchiostro-tenue">
 {selezionata.criterio==='stima-utente'?`W stimato non ufficiale ${selezionata.wMin===selezionata.wMax?selezionata.w:`${selezionata.wMin}–${selezionata.wMax}`} · nel calcolo W ${selezionata.w}.`:selezionata.criterio==='rivenditore'?`W ${selezionata.w}, riportato dal rivenditore.`:`W dichiarato ${selezionata.wDichiarato} · ${selezionata.criterio==='nominale-produttore'?'nominale':'valore medio'} nel calcolo W ${selezionata.w}.`}{' '}
 <a href={selezionata.fonte} target="_blank" rel="noopener noreferrer" className="underline">Fonte</a>
 </p>:null}
 </div>;
}
