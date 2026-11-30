import type { RichiestaBiga } from '../types';

/**
 * GIORNO E ORA DELLA BIGA
 * =======================
 * Nel modulo della biga si sceglie giorno e ora, non solo l'ora: un'attesa di
 * 24 ore cambia giorno, e con il solo «HH:MM» l'interfaccia non poteva dirlo.
 * Qui stanno i formati di `input type="datetime-local"` e le conversioni
 * condivise dal calcolatore della sola biga e dal pannello delle ricette.
 */

/** «YYYY-MM-DDTHH:MM» nel fuso locale, come lo vuole input datetime-local. */
export function testoDataLocale(data: Date): string {
  const due = (valore: number) => String(valore).padStart(2, '0');
  return `${data.getFullYear()}-${due(data.getMonth() + 1)}-${due(
    data.getDate(),
  )}T${due(data.getHours())}:${due(data.getMinutes())}`;
}

/** Sposta un orario locale del numero di ore effettive indicato. */
export function spostaOrarioBiga(inizio: string, ore: number): string {
  const data = new Date(inizio);
  return Number.isFinite(data.getTime())
    ? testoDataLocale(new Date(data.getTime() + Math.round(ore * 3_600_000)))
    : '';
}

/** Vero se la stringa porta anche il giorno: «2026-11-04T08:00». */
export function haGiorno(valore: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(valore);
}

/** L'orario predefinito: oggi alle 8, domani alle 8 e così via. */
export function orarioPredefinito(
  giorniDopo: number,
  ora = 8,
  adesso = new Date(),
): string {
  const data = new Date(adesso);
  data.setHours(ora, 0, 0, 0);
  data.setDate(data.getDate() + giorniDopo);
  return testoDataLocale(data);
}

/**
 * L'impasto predefinito: quindici minuti dopo l'apertura, arrotondati ai
 * cinque minuti più vicini. Chi apre alle 18:59 impasta alle 19:15; chi apre
 * alle 19:42 impasta alle 19:55. `oreDopo` serve alla biga pronta, che di
 * norma parte a ventiquattro ore di distanza.
 */
export function impastoPredefinito(oreDopo = 0, adesso = new Date()): string {
  const data = new Date(adesso.getTime() + (15 + oreDopo * 60) * 60_000);
  data.setSeconds(0, 0);
  data.setMinutes(Math.round(data.getMinutes() / 5) * 5);
  return testoDataLocale(data);
}

/**
 * Ore fra due istanti completi. Una fine che non viene dopo l'inizio è un
 * errore, non un'attesa: si restituisce `null`.
 */
export function oreTraIstanti(inizio: string, fine: string): number | null {
  const a = new Date(inizio);
  const b = new Date(fine);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;

  const ore = (b.getTime() - a.getTime()) / 3_600_000;
  return ore >= 0 ? ore : null;
}

/**
 * «martedì 5 novembre»: il giorno dell'istante, o `null` quando la data non
 * c'è (i vecchi stati salvati con il solo orario).
 */
export function giornoDi(valore: string): string | null {
  if (!haGiorno(valore)) return null;
  const data = new Date(valore);
  if (Number.isNaN(data.getTime())) return null;
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(data);
}

/** «08:00» dell'istante, o `null` se la stringa non ha l'ora. */
export function oraDi(valore: string): string | null {
  const ora = /T(\d{2}:\d{2})/.exec(valore);
  return ora ? ora[1] : /^\d{2}:\d{2}$/.test(valore) ? valore : null;
}

/**
 * Un vecchio «HH:MM» senza giorno prende oggi; la fine, se finirebbe prima
 * dell'inizio, prende il giorno dopo. È la lettura degli stati salvati prima
 * che il modulo mostrasse il giorno.
 */
export function completaCoppia(
  inizio: string,
  fine: string,
  adesso = new Date(),
): { inizio: string; fine: string } {
  if (haGiorno(inizio) && haGiorno(fine)) return { inizio, fine };

  const base = new Date(adesso);
  base.setSeconds(0, 0);

  const conGiorno = (valore: string, giornoDopo: boolean): string => {
    if (haGiorno(valore)) return valore;
    const parti = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(valore);
    if (!parti) return valore;
    const data = new Date(base);
    data.setHours(Number(parti[1]), Number(parti[2]), 0, 0);
    if (giornoDopo) data.setDate(data.getDate() + 1);
    return testoDataLocale(data);
  };

  const partenza = conGiorno(inizio, false);
  let arrivo = conGiorno(fine, false);
  const ore = oreTraIstanti(partenza, arrivo);
  // Con il solo orario la fine uguale all'inizio valeva un'attesa intera (la
  // vecchia lettura a cavallo della mezzanotte): 08:00 → 08:00 sono 24 ore.
  if (ore === null || (ore === 0 && !haGiorno(fine))) {
    arrivo = conGiorno(fine, true);
  }

  return { inizio: partenza, fine: arrivo };
}

/** Nuovo percorso: rinnova gli istanti conservando il programma scelto. */
export function rinnovaOrariBiga(biga: RichiestaBiga, adesso = new Date()): RichiestaBiga {
  const inizio = orarioPredefinito(0, 8, adesso);
  const durata = biga.tuttaInFrigo && biga.oreAmbienteMisto === undefined ? 24 : biga.ore;
  return { ...biga, oraImpasto: inizio, oraPronta: spostaOrarioBiga(inizio, durata), ore: durata };
}

/** Cambiando la preparazione, la fine segue la durata del programma. */
export function cambiaOrarioBiga(
  biga: RichiestaBiga,
  campo: 'oraImpasto' | 'oraPronta',
  valore: string,
): RichiestaBiga {
  const precedente = completaCoppia(
    biga.oraImpasto ?? orarioPredefinito(0),
    biga.oraPronta ?? orarioPredefinito(1),
  );
  const durata = biga.tuttaInFrigo && biga.oreAmbienteMisto === undefined ? 24 : (oreTraIstanti(precedente.inizio, precedente.fine) ?? biga.ore);
  const coppia = campo === 'oraImpasto'
    ? { inizio: valore, fine: spostaOrarioBiga(valore, durata) }
    : { inizio: precedente.inizio, fine: valore };
  const ore = oreTraIstanti(coppia.inizio, coppia.fine);
  return { ...biga, oraImpasto: coppia.inizio, oraPronta: coppia.fine, ...(ore === null ? {} : { ore }) };
}


/** I selettori locali lavorano al minuto: entrambe le viste usano la stessa origine. */
function istanteAlMinuto(testo: string): number | null {
  if (!testo) return null;
  const ms = new Date(testo).getTime();
  return Number.isFinite(ms) ? Math.round(ms / 60_000) * 60_000 : null;
}

/** Istante di ingresso in frigo, espresso al minuto come il selettore di data. */
export function ingressoFrigoDaOre(inizio: string, testoOre: string): string {
  const scritto = testoOre.trim().replace(',', '.');
  if (!/^-?\d+(?:\.\d+)?$/.test(scritto)) return '';
  const ore = Number(scritto);
  const partenza = istanteAlMinuto(inizio);
  if (!Number.isFinite(ore) || partenza === null) return '';
  const arrivo = partenza + Math.round(ore * 60) * 60_000;
  return Number.isFinite(new Date(arrivo).getTime()) ? testoDataLocale(new Date(arrivo)) : '';
}

/** Mantiene anche durate fuori programma per farle segnalare dal motore. */
export function oreDaIngressoFrigo(inizio: string, ingresso: string): string {
  const a = istanteAlMinuto(inizio);
  const b = istanteAlMinuto(ingresso);
  if (a === null || b === null) return '';
  // Non arrotondare a centesimi: 721 minuti devono restare 721 minuti anche
  // dopo molti passaggi data→ore→data. I secondi non visibili non sottraggono 0,01 h.
  return String((b - a) / 3_600_000).replace('.', ',');
}
