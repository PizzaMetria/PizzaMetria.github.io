/** Ora sempre visibile per prima; la data può accorciarsi sui telefoni stretti.
 * Il selettore nativo conserva giorno, mese, anno e ora modificabili. */
export function OrarioBiga({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}) {
 const [giorno,ora]=value.split('T');
 const data=/^\d{4}-\d{2}-\d{2}$/.test(giorno??'')?giorno.split('-').reverse().join('/'):'—';
 return <span className="relative mt-1 flex min-h-11 w-full min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-bordo bg-carta px-3 text-base font-semibold text-inchiostro tabular-nums focus-within:ring-2 focus-within:ring-terracotta">
  <span aria-hidden="true" className="shrink-0">{ora||'--:--'}</span>
  <span aria-hidden="true" className="min-w-0 truncate font-normal">{data}</span>
  <input type="datetime-local" step={60} aria-label={label} value={value} onChange={e=>onChange(e.target.value)} className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"/>
 </span>;
}
