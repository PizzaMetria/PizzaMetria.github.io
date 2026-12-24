/*
 * PERDITA DI IMPASTO IN LAVORAZIONE
 * ---------------------------------
 * Un po' di impasto resta nella ciotola, sulla spirale e sulle mani: in una
 * prova di 1130 g sono rimasti 10 g in impastatrice, cioè lo 0,88%. La stessa
 * misura compare nei testi dei panificatori (1–1,5% con la ciotola, 1–3% in
 * piccoli lotti) e nelle tabelle di resa dei laboratori (impastamento e
 * trasferimento 0,5–1,5%).
 *
 * Qui la perdita si compensa: le dosi si calcolano sul peso utile diviso per la
 * resa, così panetti e teglie pesano davvero quanto chiesto. Il valore è un'
 * impostazione, non una costante: 1% di partenza, regolabile fino a 5%.
 */
export interface PerditaImpasto {
  /** Con il segno di spunta la perdita entra nelle dosi. */
  attiva: boolean;
  /** Punti percentuali sul peso dell'impasto impastato. */
  percentuale: number;
}

/** Valore di partenza: 10 g su 1130 g, arrotondati a un punto percentuale. */
export const PERDITA_IMPASTO_PERCENTUALE = 1;
export const PERDITA_IMPASTO_MIN = 0;
export const PERDITA_IMPASTO_MAX = 5;

export const PERDITA_IMPASTO_INIZIALE: PerditaImpasto = {
  attiva: true,
  percentuale: PERDITA_IMPASTO_PERCENTUALE,
};

/** Punti percentuali validi: spenta vale zero, accesa sta fra 0 e 5. */
export function percentualePerdita(perdita?: PerditaImpasto | null): number {
  if (!perdita?.attiva) return 0;
  if (!Number.isFinite(perdita.percentuale)) return PERDITA_IMPASTO_PERCENTUALE;
  return Math.min(PERDITA_IMPASTO_MAX, Math.max(PERDITA_IMPASTO_MIN, perdita.percentuale));
}

/** Quanta parte dell'impasto arriva davvero alle teglie: 1 senza perdita. */
export function resaImpasto(perdita?: PerditaImpasto | null): number {
  return 1 - percentualePerdita(perdita) / 100;
}

/** Impasto da impastare per ottenere il peso utile richiesto. */
export function pesoDaImpastare(pesoUtileG: number, perdita?: PerditaImpasto | null): number {
  const resa = resaImpasto(perdita);
  return resa > 0 ? pesoUtileG / resa : pesoUtileG;
}

/** Grammi che restano in ciotola su un impasto già impastato. */
export function grammiPersi(pesoImpastatoG: number, perdita?: PerditaImpasto | null): number {
  return pesoImpastatoG * (1 - resaImpasto(perdita));
}

/** Dato salvato o digitato: si riporta sempre a un valore valido. */
export function leggiPerdita(
  valore: unknown,
  difetto: PerditaImpasto = PERDITA_IMPASTO_INIZIALE,
): PerditaImpasto {
  if (typeof valore !== 'object' || valore === null) return { ...difetto };
  const dati = valore as Record<string, unknown>;
  const attiva = typeof dati.attiva === 'boolean' ? dati.attiva : difetto.attiva;
  const numero =
    typeof dati.percentuale === 'number'
      ? dati.percentuale
      : Number.parseFloat(String(dati.percentuale ?? '').replace(',', '.'));
  const percentuale = Number.isFinite(numero)
    ? Math.min(PERDITA_IMPASTO_MAX, Math.max(PERDITA_IMPASTO_MIN, numero))
    : difetto.percentuale;
  return { attiva, percentuale };
}
