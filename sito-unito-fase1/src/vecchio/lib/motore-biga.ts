import { FRIGO, MARGINE_ORE, finestraPro, arrotondaTemperatura } from './durata-biga';
import { stimaProporzionale, ritmoBiga, durataProporzionale } from './biga-proporzionale';
export * from './durata-biga';

export interface RichiestaPiano {
  /** Se non impostato, il motore sceglie in base alla finestra ambiente. */
  tuttaInFrigo?: boolean;
  /** Temperatura dell'ambiente, in °C. */
  temperatura: number;
  /** Temperatura del frigorifero, in °C. */
  temperaturaFrigo?: number;
  /** Tempo fra l'impasto e l'ora in cui la biga deve essere pronta. */
  oreTotali: number;
}

export type StatoPiano =
  | 'ok'
  | 'senza-tempo'
  | 'troppo-corto'
  | 'troppo-lungo'
  | 'oltre-modello';

export interface Piano {
  frigoPrima?: boolean;
  temperatura: number;
  temperaturaFrigo: number;
  oreTotali: number;
  /** Le ore in ambiente: zero quando l'attesa va tutta in frigorifero. */
  oreAmbiente: number;
  /** Le ore in frigorifero: zero quando l'attesa sta tutta nella finestra. */
  oreFrigo: number;
  /** Quanto vale un'ora di frigo in ore di ambiente. */
  peso: number;
  equivalenteFrigo: number;
  /** Ambiente + frigo convertito: la maturazione che la biga fa davvero. */
  equivalente: number;
  /** Idratazione per quella maturazione, o per l'estremo più vicino. */
  idratazione: number;
  /** Origine delle fasi effettivamente calcolate. */
  origineFasi?: 'utente' | 'automatico';
  stato: StatoPiano;
  /** Consiglio quando il piano non regge: accorcia, abbassa la temperatura. */
  consiglio?: string;
  /** Avviso sempre visibile quando è entrato il frigo. */
  avviso?: string;
  /** Proposta del modello, distinta dalla scelta effettiva usata nelle dosi. */
  propostaIdratazione?: number;
  origineIdratazione?: 'motore' | 'utente';
}

/** Ore e minuti: «8 h 56 min», con i minuti omessi quando sono zero. */
export function oreMinuti(ore: number, minuti: number): string {
  return minuti === 0 ? `${ore} h` : `${ore} h ${minuti} min`;
}

/** Pianificazione separata dalla stima: l'automatico sceglie prima le fasi.
 * Tutte le modalità passano poi allo stesso stimatore delle fasi esplicite. */
export function piano(richiesta: RichiestaPiano): Piano {
  const T = richiesta.temperatura;
  const frigo = richiesta.temperaturaFrigo ?? FRIGO.temperatura;
  const ore = richiesta.oreTotali;
  const inFrigo = richiesta.tuttaInFrigo ?? (ore > finestraPro(T).max + MARGINE_ORE);
  const stima = stimaBigaMista(T, frigo, inFrigo ? 0 : ore, inFrigo ? ore : 0);
  if (stima.piano) return richiesta.tuttaInFrigo === undefined
    ? { ...stima.piano, origineFasi: 'automatico', avviso: `Programma automatico: ${inFrigo ? 'tutta la maturazione in frigorifero' : 'tutta la maturazione a temperatura ambiente'}. ${stima.piano.avviso ?? ''}` }
    : stima.piano;
  return {
    temperatura: T, temperaturaFrigo: frigo, oreTotali: ore,
    oreAmbiente: inFrigo ? 0 : ore, oreFrigo: inFrigo ? ore : 0,
    peso: 0, equivalenteFrigo: 0, equivalente: 0,
    idratazione: Number.NaN,
    stato: Number.isFinite(ore) && ore > 0 ? 'oltre-modello' : 'senza-tempo',
    consiglio: stima.errore,
  };
}

/** Applica una scelta esplicita senza cambiare la proposta del modello. */
export function scegliIdratazione(p: Piano, scelta?: string): Piano {
  if (scelta === undefined || scelta.trim() === '') return p;
  const testo = scelta.trim().replace(',', '.');
  const H = /^\d+(?:\.\d+)?$/.test(testo) ? Number(testo) : Number.NaN;
  if (!Number.isFinite(H) || H < 40 || H > 60) return { ...p, stato: 'oltre-modello', idratazione: Number.NaN,
    consiglio: 'Inserisci un’idratazione da 40 a 60%, oppure lascia vuoto per usare la proposta.' };
  if (p.stato !== 'ok') return p;
  return { ...p, idratazione: H, origineIdratazione: 'utente', avviso: `Idratazione scelta da te: ${String(H).replace('.', ',')}%. Proposta del motore: ${p.propostaIdratazione}%. ${p.avviso ?? ''}` };
}

/** Durata della curva proporzionale: nessuna inerzia, raccordo continuo 4–16 °C. */
export const durataMaturazioneMista = durataProporzionale;

/** Unico calcolo per ambiente, freddo e misto, senza riscrivere le fasi. */
export function stimaBigaMista(temperatura: number, frigo: number, oreAmbiente: number, oreFrigo: number) {
  if (![temperatura, frigo, oreAmbiente, oreFrigo].every(Number.isFinite) || oreAmbiente < 0 || oreFrigo < 0 || oreAmbiente + oreFrigo <= 0)
    return { errore: 'Inserisci temperature e durate valide per entrambe le fasi.' } as const;
  if (oreAmbiente > 0 && oreFrigo > 0 && frigo >= temperatura)
    return { errore: 'La temperatura del frigorifero deve essere inferiore a quella ambiente.' } as const;
  const ambiente = arrotondaTemperatura(temperatura), freddo = arrotondaTemperatura(frigo);
  const esito = stimaProporzionale([
    { temperatura: ambiente, ore: oreAmbiente }, { temperatura: freddo, ore: oreFrigo },
  ]);
  if (esito.H === null) return { errore: esito.motivo } as const;
  const peso = oreFrigo > 0 && ambiente >= 2 && ambiente <= 27 ? ritmoBiga(esito.H, freddo) / ritmoBiga(esito.H, ambiente) : 0;
  const piano: Piano = {
    temperatura: ambiente, temperaturaFrigo: freddo, oreTotali: oreAmbiente + oreFrigo,
    oreAmbiente, oreFrigo, peso, equivalenteFrigo: oreFrigo * peso,
    equivalente: oreAmbiente + oreFrigo * peso, idratazione: Math.round(esito.H),
    propostaIdratazione: Math.round(esito.H), origineIdratazione: 'motore', origineFasi: 'utente',
    stato: 'ok',

  };
  return { idratazione: piano.idratazione, piano } as const;
}

/** Centro dell’intervallo matematico disponibile, arrotondato al minuto. */
export function oreAmbienteSuggerite(temperatura: number, frigo: number, oreTotali: number): number | null {
  if (![temperatura, frigo, oreTotali].every(Number.isFinite) || oreTotali <= 0 || oreTotali > 96 || frigo >= temperatura) return null;
  const Ta = arrotondaTemperatura(temperatura), Tc = arrotondaTemperatura(frigo);
  if (Ta < 2 || Ta > 27 || Tc < 2 || Tc > 27) return null;
  const perH = (H: number) => (1 - oreTotali * ritmoBiga(H, Tc)) / (ritmoBiga(H, Ta) - ritmoBiga(H, Tc));
  const da = Math.max(0, perH(60)), a = Math.min(oreTotali, perH(40));
  const min = Math.ceil(da * 60 - 1e-8), max = Math.floor(a * 60 + 1e-8);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return null;
  const ore = Math.round((min + max) / 2) / 60;
  return stimaBigaMista(temperatura, frigo, ore, oreTotali - ore).piano ? ore : null;
}

/** Legge le ore del campo misto e applica la stessa verifica in anteprima e nel calcolo. */
export function stimaBigaMistaDaCampo(temperatura: number, frigo: number, totale: number, testo: string) {
  const valore = testo.trim().replace(',', '.');
  const ore = /^\d+(?:\.\d+)?$/.test(valore) ? Number(valore) : Number.NaN;
  return stimaBigaMista(temperatura, frigo, ore, totale - ore);
}
