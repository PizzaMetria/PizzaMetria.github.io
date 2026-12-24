/** Limiti tecnici condivisi: nessuna soglia occupa spazio nel modulo. */
export const MAX_TEGLIE = 100;
export const MAX_IMPASTO_TEGLIE_G = 100_000;
export const LATI_TEGLIA = { min: 10, max: 200 } as const;
export const DIAMETRO_TEGLIA = { min: 12, max: 80 } as const;
export const ERRORE_PESO_TEGLIE = 'L’impasto supera 100 kg. Dividi le teglie in più calcoli.';
export type CampoTeglia = 'quantita' | 'latoA' | 'latoB' | 'diametro';
export function erroriTeglia(t: Teglia): Partial<Record<CampoTeglia, string>> {
  const errori: Partial<Record<CampoTeglia, string>> = {};
  if (!Number.isInteger(t.quantita) || t.quantita < 1) errori.quantita = 'Inserisci una quantità intera maggiore di zero.';
  const campi = t.forma === 'tonda' ? ['diametro'] as const : ['latoA','latoB'] as const;
  for (const campo of campi) {
    const {min,max} = campo === 'diametro' ? DIAMETRO_TEGLIA : LATI_TEGLIA;
    if (!Number.isFinite(t[campo]) || t[campo] < min || t[campo] > max) {
      errori[campo] = `Inserisci una misura da ${min} a ${max} cm.`;
    }
  }
  return errori;
}
export interface Teglia { forma: 'rettangolare' | 'tonda'; latoA: number; latoB: number; diametro: number; quantita: number }
export interface RigaTeglia { forma: 'rettangolare' | 'tonda'; latoA: string; latoB: string; diametro: string; quantita: string }
export interface TegliaPesata extends Teglia { pesoG: number }
export const nuovaTeglia = (): RigaTeglia => ({ forma: 'rettangolare', latoA: '30', latoB: '40', diametro: '32', quantita: '1' });
const numero = (s: string) => /^\d+(?:[.,]\d+)?$/.test(s.trim()) ? Number(s.replace(',', '.')) : NaN;
export function areaTegliaScelta(t: Teglia): number { return t.forma === 'tonda' ? Math.PI * (t.diametro / 2) ** 2 : t.latoA * t.latoB; }
/** Valida anche gli ingressi numerici diretti del motore e gli stati ripristinati. */
export function controllaTeglie(righe: readonly Teglia[]): string | null {
  if (!righe.length) return 'Aggiungi almeno una teglia.';
  if (righe.length > MAX_TEGLIE) return `Puoi calcolare al massimo ${MAX_TEGLIE} teglie complessive.`;
  for (const [i,t] of righe.entries()) {
    if (t.forma !== 'rettangolare' && t.forma !== 'tonda') return `Misura ${i+1}: scegli una forma valida.`;
    const errore = Object.values(erroriTeglia(t))[0];
    if (errore) return `Misura ${i+1}: ${errore}`;
  }
  if (righe.reduce((s,t)=>s+t.quantita,0)>MAX_TEGLIE) return `Puoi calcolare al massimo ${MAX_TEGLIE} teglie complessive.`;
  return null;
}
export function leggiRigaTeglia(t: RigaTeglia): Teglia {
  return {...t,latoA:numero(t.latoA),latoB:numero(t.latoB),diametro:numero(t.diametro),quantita:numero(t.quantita)};
}
export function leggiTeglie(righe: readonly RigaTeglia[]) {
  const valori = righe.map(leggiRigaTeglia);
  const errore = controllaTeglie(valori);
  return {valori:errore?null:valori,errore};
}
export function righeTeglieStoriche(t:{latoA:string;latoB:string;numeroTeglie:string;righe?:RigaTeglia[]}):RigaTeglia[] {
  return t.righe ?? [{...nuovaTeglia(),latoA:t.latoA,latoB:t.latoB,quantita:t.numeroTeglie}];
}
/** Si conserva soltanto una lista completa e valida, senza accettarne una parte. */
export function ripristinaTeglie(value:unknown):RigaTeglia[]|undefined {
  if(!Array.isArray(value)||!value.length||value.length>MAX_TEGLIE)return undefined;
  const righe=value.map(v=>{const r=v&&typeof v==='object'?v as Record<string,unknown>:{};return {
    forma:r.forma==='tonda'?'tonda' as const:'rettangolare' as const,
    latoA:typeof r.latoA==='string'?r.latoA:'',latoB:typeof r.latoB==='string'?r.latoB:'',
    diametro:typeof r.diametro==='string'?r.diametro:'32',quantita:typeof r.quantita==='string'?r.quantita:''};});
  return leggiTeglie(righe).valori ? righe : undefined;
}
const fmt=(n:number)=>n.toLocaleString('it-IT',{maximumFractionDigits:1});
export function misuraTeglia(t:Teglia):string {return t.forma==='tonda'?`diametro ${fmt(t.diametro)} cm`:`${fmt(t.latoA)} × ${fmt(t.latoB)} cm`;}
export function vociTeglie(righe:readonly TegliaPesata[]) {
 const gruppi = new Map<string,TegliaPesata>();
 for (const t of righe) {
   const chiave = t.forma === 'tonda' ? `t:${t.diametro}` : `r:${Math.min(t.latoA,t.latoB)}:${Math.max(t.latoA,t.latoB)}`;
   const gruppo = gruppi.get(chiave);
   if (gruppo) gruppo.quantita += t.quantita;
   else gruppi.set(chiave,{...t});
 }
 return [...gruppi.values()].map((t,i)=>({etichetta:`${t.quantita} ${t.quantita===1?'teglia':'teglie'}${t.forma==='tonda' ? (t.quantita===1?' tonda · ':' tonde · ') : ' da '}${misuraTeglia(t)}`,valore:`${fmt(t.pesoG)} g${t.quantita>1?' ciascuna':''}`,chiave:`teglia-${i}`}));
}

export function testoNumeroMisure(righe: readonly TegliaPesata[]): string {
  const n = vociTeglie(righe).length;
  return n === 1 ? '1 misura' : `${n} misure`;
}
