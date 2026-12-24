import { MAX_TEGLIE } from '../../lib/teglie';
import type { MisuraFocaccia, RicettaConfig, ValoriGrezzi, ErroriCampi } from '../types';
import { pesoDaDimensione, type RigaProdottoCalcolo } from './calcolo';
import { validaMisuraFormato, validaModalitaProdotti, leggiIntero } from './validazione';

export const FOCACCIA_TEGLIA = 'focacce-teglia';

export function chiaveMisuraFocaccia(indice: number): string {
  return `${FOCACCIA_TEGLIA}-extra-${indice}`;
}

export function ripristinaMisureFocaccia(value: unknown): MisuraFocaccia[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.slice(0, MAX_TEGLIE).flatMap(r => {
    if (!r || typeof r.quantita !== 'string' || typeof r.dimA !== 'string' || typeof r.dimB !== 'string') return [];
    return [{quantita:r.quantita.slice(0,20),dimA:r.dimA.slice(0,20),dimB:r.dimB.slice(0,20)}];
  });
}

/** Le righe aggiuntive usano la stessa densità e lo stesso arrotondamento della focaccia originale. */
export function righeFocacciaAggiuntive(ricetta: RicettaConfig, prodotti: ValoriGrezzi['prodotti']) {
  const dimensione = ricetta.prodotti?.find(p => p.id === FOCACCIA_TEGLIA)?.dimensione;
  if (!dimensione) return [];
  return (prodotti[FOCACCIA_TEGLIA]?.altreMisure ?? []).map((riga, indice) => {
    const a = validaMisuraFormato(riga.dimA, dimensione.min, dimensione.max);
    const b = validaMisuraFormato(riga.dimB, dimensione.min, dimensione.max);
    return {
      ...riga, id:chiaveMisuraFocaccia(indice), prodottoId:FOCACCIA_TEGLIA,
      peso:a === null || b === null ? '' : String(pesoDaDimensione(dimensione,a,b)),
    };
  });
}

export function validaProdottiRicetta(ricetta: RicettaConfig, valori: ValoriGrezzi): {valori:RigaProdottoCalcolo[] | null;errori:ErroriCampi} {
  const righe = (ricetta.prodotti ?? []).map((prodotto) => ({
    id: prodotto.id,
    quantita: valori.prodotti?.[prodotto.id]?.quantita ?? '0',
    peso:
      valori.prodotti?.[prodotto.id]?.peso ?? String(prodotto.pesoBaseG),
  }));
  const extra = righeFocacciaAggiuntive(ricetta, valori.prodotti);
  const perId = new Map(extra.map(riga => [riga.id,riga]));
  const totaleFocacce = [righe.find(r => r.id === FOCACCIA_TEGLIA), ...extra]
    .reduce((totale,riga) => totale + Math.max(0,leggiIntero(riga?.quantita ?? '') ?? 0),0);
  const esito = validaModalitaProdotti([...righe,...extra]);
  if (totaleFocacce > MAX_TEGLIE) {
    esito.valori = null;
    esito.errori.prodotti = `Puoi calcolare al massimo ${MAX_TEGLIE} focacce in teglia complessive.`;
  }
  if (!esito.valori) return { valori:null, errori:esito.errori };
  const erroriCalcolo = esito.errori;
  const scelte = esito.valori.map((riga) => {
    const aggiuntiva = perId.get(riga.id);
    const idProdotto = aggiuntiva?.prodottoId ?? riga.id;
    const dimensione = ricetta.prodotti?.find((prodotto) => prodotto.id === idProdotto)?.dimensione;
    if (!dimensione) return riga;
    const scelta = aggiuntiva ?? valori.prodotti?.[riga.id];
    const latoA = validaMisuraFormato(scelta?.dimA ?? String(dimensione.baseA), dimensione.min, dimensione.max);
    const latoB = dimensione.tipo === 'stampo'
      ? validaMisuraFormato(scelta?.dimB ?? String(dimensione.baseB ?? 1), dimensione.min, dimensione.max)
      : undefined;
    const messaggio = `Inserisci una misura tra ${dimensione.min} e ${dimensione.max} ${dimensione.unita}.`;
    if (latoA === null) erroriCalcolo[`prodotto-${riga.id}-dim-a`] = messaggio;
    if (latoB === null) erroriCalcolo[`prodotto-${riga.id}-dim-b`] = messaggio;
    if (latoA === null || latoB === null) return riga;
    const numero = (valore: number) => valore.toLocaleString('it-IT', { maximumFractionDigits: 2 });
    const misura = dimensione.tipo === 'stampo'
      ? `${numero(latoA)}×${numero(latoB!)} ${dimensione.unita}`
      : `Ø ${numero(latoA)} ${dimensione.unita}`;
    return { ...riga, id:idProdotto, misura };
  });
  return {valori:Object.keys(erroriCalcolo).length ? null : scelte,errori:erroriCalcolo};
}
