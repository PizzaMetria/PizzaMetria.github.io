import dati from '../data/catalogo-farine.json';
export const ARCHIVIO_FARINE=dati;
/** Nel selettore entrano solo referenze con un W disponibile. */
export const CATALOGO_FARINE=dati.filter(f=>f.w!==null);
export type FarinaCatalogo=(typeof CATALOGO_FARINE)[number];
export function campiDaCatalogo(id:string){
 const f=CATALOGO_FARINE.find(f=>f.id===id);
 return f?{nome:`${f.marca} · ${f.nome}`,w:f.w===null?'':String(f.w),catalogoId:f.id}:undefined;
}
/** Ricerca locale: tutti i termini, senza distinzione di accenti o maiuscole. */
export function cercaFarine(query:string){
 const normalizza=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const termini=normalizza(query).trim().split(/\s+/).filter(Boolean);
 return CATALOGO_FARINE.filter(f=>{const testo=normalizza(`${f.marca} ${f.nome} ${f.id} ${f.w??''}`);return termini.every(t=>t.length===1?testo.split(/[^a-z0-9]+/).includes(t):testo.includes(t));}).sort((a,b)=>a.nome.localeCompare(b.nome,'it'));
}
