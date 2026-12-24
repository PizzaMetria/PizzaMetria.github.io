import { MixFarine, MAX_FARINE } from './MixFarine';
import { BLEND_VUOTO, leggiBlend, type RigaBlend } from '../lib/blend-farine';
/** Pannello facoltativo, uguale per biga sola e ricette con biga. */
export function BlendFarine({value,onChange,titolo='Farine e mix',descrizione='Scegli una farina sola oppure un mix. Nome e W sono facoltativi.'}:{value?:readonly RigaBlend[];onChange:(righe:RigaBlend[])=>void;titolo?:string;descrizione?:string}) {
 const righe=value?.length?value:BLEND_VUOTO,b=leggiBlend(righe);
 return <details className="my-3 min-w-0 rounded-xl border border-bordo bg-carta p-3">
 <summary className="cursor-pointer text-sm font-semibold">{titolo} · facoltativo{b.w===null?'':` · W ${Math.round(b.w)}`}</summary>
 <div className="mt-3"><p className="mb-3 text-sm text-inchiostro-tenue">{descrizione}</p>
 <MixFarine farine={righe} resto={b.resto} errori={b.errori} wMancanti={b.wMancanti} wEquivalente={b.w} efficace={null} giudizio={null} consigliato={null} finestra={null} soloMedia
 onChange={(i,c,v)=>onChange(righe.map((r,j)=>i===j?{...r,[c]:v,...(c==='nome'||c==='w'?{catalogoId:undefined}:{})}:r))}
 onCatalogo={(i,v)=>onChange(righe.map((r,j)=>i===j?{...r,...v}:r))}
 onRimuovi={i=>onChange(righe.filter((_,j)=>i!==j))}
 onAggiungi={()=>{if(righe.length>=MAX_FARINE)return;onChange([...righe.map((r,i)=>i===righe.length-1?{...r,quota:String(b.resto)}:r),{nome:'',quota:'0',w:''}]);}}/>
 </div></details>;
}
