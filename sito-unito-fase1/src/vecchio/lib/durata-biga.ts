/** Curva storica della biga: estratta senza modificarne i coefficienti. */
export const COSTANTI = {
  /** Pendenza dell'idratazione nella formula delle ore. */
  lineare: 7.74,
  /** Termine noto della stessa formula. */
  noto: -83.5,
  /** Numeratore: stimato sulle misure reali. */
  numeratore: 270534,
  /** Esponente della formula delle ore (5/6). */
  esponente: 5 / 6,

  /** Da questa temperatura in su il riferimento di idratazione scende a 55 %. */
  sogliaRiferimento: 22,
  /** Fino a questa temperatura il modello è verificato. */
  sogliaVerificata: 27,
  /** Oltre la soglia l'idratazione consigliata è questa, fissa. */
  idrRiferimentoAlta: 44,

  /** Estremi dell'idratazione ammessa, in %. */
  idrMinimo: 40,
  idrMassimo: 60,

  /** Tolleranza attorno alle ore obiettivo: ±20 %. */
  tolleranzaPro: 0.2,
  /** Estremo superiore quando fa caldo. */
  idrMassimoCaldo: 55,
  /** Idratazione della biga che passa dal frigorifero: la regola delle 24 ore. */
  idrConFrigo: 55,

  /** Sotto questa temperatura serve una correzione empirica. */
  correzioneSoglia: 16,
  correzioneBase: 0.1382,
  correzioneEsponente: 4 / 3,
} as const;

/** Oltre i 27 °C il modello di riferimento cambia ramo e non è ricostruito. */
export const OLTRE_MODELLO = COSTANTI.sogliaVerificata;

export const FRIGO = {
  /** Temperatura proposta dal campo, in °C. */
  temperatura: 4,
  /** Oltre queste ore di frigo non si va: è il massimo delle ricette di casa. */
  massimoOre: 24,
} as const;

/** Margine sugli estremi della finestra: il modello arrotonda al minuto. */
export const MARGINE_ORE = 10 / 60;

export interface Finestra {
  min: number;
  max: number;
}

export type Ramo = 'sotto' | 'sopra';

export interface Maturazione {
  /** Ore intere. */
  ore: number;
  /** Minuti (0–59, arrotondati). */
  minuti: number;
  /** Ore decimali: è il valore su cui si fanno i conti. */
  decimale: number;
  ramo: Ramo;
}

/**
 * Ore fra due orari «HH:MM». Se l'ora di fine è più bassa di quella di inizio
 * si passa al giorno dopo: 20:00 → 08:00 sono 12 ore, non −12.
 *
 * Con il giorno scritto per intero («YYYY-MM-DDTHH:MM», l'input del modulo)
 * contano anche i giorni: il 4 novembre alle 8 → il 5 novembre alle 8 sono 24
 * ore, e una fine prima dell'inizio resta un errore invece di diventare
 * un'attesa negativa.
 */
export function oreAttesa(
  oraImpasto: string,
  oraPronta: string,
): number | null {
  if (oraImpasto.includes('T') || oraPronta.includes('T')) {
    const a = new Date(oraImpasto);
    const b = new Date(oraPronta);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
    const ore = (b.getTime() - a.getTime()) / 3_600_000;
    return ore >= 0 ? ore : null;
  }

  const leggi = (testo: string): number | null => {
    const parti = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(testo);
    if (!parti) return null;
    const ore = Number(parti[1]);
    const minuti = Number(parti[2]);
    return ore * 60 + minuti;
  };

  const inizio = leggi(oraImpasto);
  const fine = leggi(oraPronta);
  if (inizio === null || fine === null) return null;

  const minuti = fine > inizio ? fine - inizio : fine + 24 * 60 - inizio;
  return minuti / 60;
}

/** La temperatura si arrotonda a un decimale, come nei campi del calcolatore. */
export function arrotondaTemperatura(T: number): number {
  return Math.round(T * 10) / 10;
}

/** La temperatura richiesta è oltre il ramo verificato del modello. */
export function oltreModello(T: number): boolean {
  return arrotondaTemperatura(T) > OLTRE_MODELLO;
}

/** Denominatore della formula delle ore. */
export function denominatore(idr: number): number {
  return COSTANTI.lineare * idr + COSTANTI.noto;
}

/** Ore grezze: (1/T) · (numeratore / denominatore)^(5/6). */
export function oreGrezze(idr: number, T: number): number {
  const d = denominatore(idr);
  if (d === 0) return Number.POSITIVE_INFINITY;
  const base = COSTANTI.numeratore / d;
  if (base < 0) return Number.NaN;
  return Math.pow(base, COSTANTI.esponente) / T;
}

/** Divide le ore in ore intere e minuti: 17,7596 h → 17 h 46 min. */
export function spezzaOre(h: number): { ore: number; minuti: number } {
  if (!Number.isFinite(h)) {
    throw new Error('Valore non finito: da qui non si ricavano ore e minuti.');
  }
  const ore = Math.floor(h);
  const minuti = Math.round(((h * 3600) % 3600) / 60);
  return minuti === 60 ? { ore: ore + 1, minuti: 0 } : { ore, minuti };
}

/**
 * Correzione sotto i 16 °C: la formula base è verificata fra 16 e 22 °C, sotto
 * l'app misura ore più lunghe e la differenza segue 0,1382 · (16 − T)^(4/3).
 * È una correzione empirica, non una legge ricostruita.
 */
export function correzioneFreddo(T: number): number {
  const t = arrotondaTemperatura(T);
  if (t >= COSTANTI.correzioneSoglia) return 0;
  return (
    COSTANTI.correzioneBase *
    Math.pow(COSTANTI.correzioneSoglia - t, COSTANTI.correzioneEsponente)
  );
}

/** Ore decimali complete: formula più correzione sotto i 16 °C. */
export function oreDecimali(idr: number, T: number): number {
  return oreGrezze(idr, T) + correzioneFreddo(T);
}

/** Maturazione completa per temperatura e idratazione. */
export function maturazione(T: number, idr: number): Maturazione {
  const t = arrotondaTemperatura(T);
  const decimale = oreDecimali(idr, t);
  const { ore, minuti } = spezzaOre(decimale);
  return {
    ore,
    minuti,
    decimale,
    ramo: t < COSTANTI.sogliaVerificata ? 'sotto' : 'sopra',
  };
}

/** Idratazione di riferimento: 60 % fino a 22 °C, 55 % sopra. */
export function idratazioneRiferimento(T: number): number {
  return arrotondaTemperatura(T) <= COSTANTI.sogliaRiferimento
    ? COSTANTI.idrMassimo
    : COSTANTI.idrMassimoCaldo;
}

/** Finestra di durata ammessa: dal riferimento di idratazione fino al 40 %. */
export function finestra(T: number): Finestra {
  const t = arrotondaTemperatura(T);
  return {
    min: oreDecimali(idratazioneRiferimento(t), t),
    max: oreDecimali(COSTANTI.idrMinimo, t),
  };
}

/** Le ore obiettivo che guidano la scelta dell'idratazione. */
export function tempoObiettivo(T: number): number {
  const t = arrotondaTemperatura(T);
  if (t <= 16) return 20;
  if (t <= 17) return 19;
  if (t < 19) return 18;
  return 16.5;
}

/**
 * Finestra del programma PRO: la finestra dell'idratazione incrociata con la
 * banda ±20 % attorno alle ore obiettivo. A 19 °C stringe a 13,20–19,80 h.
 */
export function finestraPro(T: number): Finestra {
  const t = arrotondaTemperatura(T);
  const base = finestra(t);
  const obiettivo = tempoObiettivo(t);
  return {
    min: Math.max(base.min, obiettivo * (1 - COSTANTI.tolleranzaPro)),
    max: Math.min(base.max, obiettivo * (1 + COSTANTI.tolleranzaPro)),
  };
}

/** Idratazione che produce la durata richiesta, con lo scarto minore. */
export function idrPerDurata(T: number, durata: number): number {
  const t = arrotondaTemperatura(T);
  const massimo = idratazioneRiferimento(t);
  let scelta = COSTANTI.idrMinimo;
  let scarto = Number.POSITIVE_INFINITY;

  for (let idr = COSTANTI.idrMinimo; idr <= massimo; idr += 1) {
    const differenza = Math.abs(oreDecimali(idr, t) - durata);
    if (differenza < scarto) {
      scarto = differenza;
      scelta = idr;
    }
  }

  return scelta;
}

/** Quanto vale un'ora di frigo rispetto a un'ora in ambiente. */
export function pesoFrigo(temperatura: number, temperaturaFrigo: number): number {
  return Math.pow(2, (arrotondaTemperatura(temperaturaFrigo) - temperatura) / 10);
}

