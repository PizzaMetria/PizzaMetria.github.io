import { oreDecimali } from './durata-biga';

/** Versione congelata per il sito test. Nessun parametro ricavato da ricette riconosciute. */
export const MODELLO_BIGA = {
  versione: 'proporzionale-senza-inerzia-v1-2026-11-29',
  idratazioneMin: 40, idratazioneMax: 60,
  temperaturaMin: 2, temperaturaMax: 27, massimoOre: 96,
  kFreddo: 2.8663968502946555,
} as const;

/** Ritmo adimensionale per ora. Da 16 °C la curva storica resta invariata. */
export function ritmoBiga(H: number, T: number): number {
  if (T <= 4) return MODELLO_BIGA.kFreddo / oreDecimali(H, T);
  if (T >= 16) return 1 / oreDecimali(H, T);
  const u = (T - 4) / 12;
  return Math.exp((1-u)*Math.log(MODELLO_BIGA.kFreddo / oreDecimali(H,4)) + u*Math.log(1 / oreDecimali(H,16)));
}
export const durataProporzionale = (H: number, T: number) => 1 / ritmoBiga(H,T);
export interface FaseProporzionale { temperatura: number; ore: number }
export interface StimaProporzionale { H: number|null; motivo: string; indiceMinimo?: number; indiceMassimo?: number }
export function stimaProporzionale(fasi: readonly FaseProporzionale[]): StimaProporzionale {
  const invalido = (motivo: string): StimaProporzionale => ({H:null,motivo});
  if (!Array.isArray(fasi) || !fasi.length) return invalido('Inserisci almeno una fase.');
  if (fasi.some(f=>!f||!Number.isFinite(f.ore)||f.ore<0||!Number.isFinite(f.temperatura))) return invalido('Inserisci temperature e durate finite e non negative.');
  const ore = fasi.reduce((s,f)=>s+f.ore,0);
  if (!Number.isFinite(ore)||ore<=0||ore>MODELLO_BIGA.massimoOre) return invalido('Programma fuori dalla finestra di calcolo: durata totale maggiore di zero e fino a 96 ore.');
  if (fasi.some(f=>f.ore>0&&(f.temperatura<2||f.temperatura>27))) return invalido('Programma fuori dalla finestra di calcolo: temperature da 2 a 27 °C.');
  const positive = fasi.filter(f=>f.ore>0);
  const indice = (H:number) => positive.reduce((s,f)=>s+f.ore*ritmoBiga(H,f.temperatura),0);
  const min=indice(40), max=indice(60),base={indiceMinimo:min,indiceMassimo:max};
  if (Math.abs(min-1)<1e-10) return {...base,H:40,motivo:''};
  if (Math.abs(max-1)<1e-10) return {...base,H:60,motivo:''};
  if (min>1||max<1) return {...base,H:null,motivo:'Programma fuori dalla finestra di calcolo: nessuna idratazione fra 40 e 60% raggiunge il riferimento del modello. Modifica tempi o temperature; il programma resta modificabile.'};
  let a=40,b=60;
  for(let i=0;i<50;i++){const m=(a+b)/2;if(indice(m)<1)a=m;else b=m;}
  return {...base,H:(a+b)/2,motivo:''};
}
