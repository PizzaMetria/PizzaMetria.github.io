/**
 * Laboratorio BIGA: modello di esposizione, NON collegato al calcolatore.
 * Non predice pH, proteolisi, crescita cellulare o maturità organolettica.
 * Tutti i parametri termici sono espliciti: nessuna massa/contenitore inventati.
 * La calibrazione di due protocolli non è una validazione sperimentale.
 */
import { denominatore, oreDecimali } from '../vecchio/lib/motore-biga.ts';
export interface FaseBiga {
  ore: number;
  temperatura: number;
  /** Costante di tempo termica in ore, da misurare o trattare come scenario. */
  tau: number;
}

export interface ProgrammaBiga {
  temperaturaIniziale: number;
  fasi: readonly FaseBiga[];
}

export interface RiferimentoBiga extends ProgrammaBiga {
  idratazione: number;
}

export interface ModelloBiga {
  stato: 'sperimentale';
  beta: number;
  scala: number;
  esponenteAcqua: number;
  lievitoFrescoPercento: 1;
}

export interface PuntoBiga {
  ora: number;
  temperatura: number;
  esposizione: number;
}

/** Indice empirico del candidato A; non è una misura della maturità. */
export function indiceBiga(programma: ProgrammaBiga, modello: ModelloBiga, h: number): number {
  if (!Number.isFinite(modello.scala) || modello.scala <= 0) throw new Error('Scala non valida.');
  return esposizioneBiga(programma, modello.beta).esposizione * modello.scala
    * fattoreAcquaBiga(h, modello.esponenteAcqua);
}

/** Indice empirico del candidato B, per valutare l'idratazione di una ricetta. */
export function indiceBigaRaccordata(programma: ProgrammaBiga, modello: ModelloBigaRaccordato,
  h: number): number {
  if (!Number.isFinite(modello.ritmo4Al55) || modello.ritmo4Al55 <= 0) throw new Error('Ritmo non valido.');
  return integraBiga(programma, (t) => ritmoBigaRaccordato(t, h, modello)).esposizione;
}

export type FinestraIdratazioneBiga = {
  stato: 'intervallo-sperimentale'; min: number; max: number;
  limitatoAl40: boolean; limitatoAl60: boolean;
} | { stato: 'nessuna-soluzione'; motivo: 'esposizione-eccessiva' | 'esposizione-insufficiente' };

/**
 * Trova gli H con indice dentro [da,a]. La banda è un'ipotesi esterna esplicita,
 * non una tolleranza biologica validata. Il centro I=1 non viene spostato.
 */
export function finestraIdratazioneBiga(indice: (h: number) => number,
  da: number, a: number): FinestraIdratazioneBiga {
  if (![da, a].every(Number.isFinite) || da <= 0 || a < da) throw new Error('Banda non valida.');
  const i40 = indice(MIN_H);
  let precedente = i40;
  if (!Number.isFinite(i40) || i40 < 0) throw new Error('Indice non valido.');
  // Il risolutore inverso richiede una curva strettamente crescente in H.
  for (let h = MIN_H + 1; h <= MAX_H; h += 1) {
    const corrente = indice(h);
    if (!Number.isFinite(corrente) || corrente <= precedente) throw new Error('Indice non crescente o non finito.');
    precedente = corrente;
  }
  const i60 = precedente;
  const tolleranza = 1e-9;
  if (i40 > a + tolleranza) return { stato: 'nessuna-soluzione', motivo: 'esposizione-eccessiva' };
  if (i60 < da - tolleranza) return { stato: 'nessuna-soluzione', motivo: 'esposizione-insufficiente' };
  const inversa = (obiettivo: number) => {
    if (obiettivo <= i40) return MIN_H;
    if (obiettivo >= i60) return MAX_H;
    let sinistra = MIN_H;
    let destra = MAX_H;
    for (let i = 0; i < 35; i += 1) {
      const centro = (sinistra + destra) / 2;
      if (indice(centro) < obiettivo) sinistra = centro;
      else destra = centro;
    }
    return (sinistra + destra) / 2;
  };
  return { stato: 'intervallo-sperimentale', min: inversa(da), max: inversa(a),
    limitatoAl40: da <= i40, limitatoAl60: a >= i60 };
}

const MIN_H = 40;
const MAX_H = 60;
const PASSO_ORE = 1 / 60;

function verificaProgramma(programma: ProgrammaBiga): void {
  const validaT = (t: number) => Number.isFinite(t) && t >= 0 && t <= 30;
  if (!validaT(programma.temperaturaIniziale) || programma.fasi.length === 0
    || programma.fasi.length > 20) throw new Error('Programma termico non valido.');
  let totale = 0;
  for (const fase of programma.fasi) {
    if (!validaT(fase.temperatura) || !Number.isFinite(fase.ore) || fase.ore < 0
      || !Number.isFinite(fase.tau) || fase.tau < 0.05 || fase.tau > 24) {
      throw new Error('Servono durate finite, temperature 0–30 °C e tau 0,05–24 h.');
    }
    totale += fase.ore;
  }
  if (totale < PASSO_ORE || totale > 72) throw new Error('Durata totale ammessa: 1 minuto–72 ore.');
}

/** Forma ereditata dal motore ambiente; la sua estensione è un'ipotesi. */
export function fattoreAcquaBiga(idratazione: number, esponente: number): number {
  if (!Number.isFinite(idratazione) || idratazione < MIN_H || idratazione > MAX_H
    || !Number.isFinite(esponente) || esponente < 0.1 || esponente > 3) {
    throw new Error('Idratazione 40–60% ed esponente 0,1–3 richiesti.');
  }
  return ((7.74 * idratazione - 83.5) / (7.74 * 45 - 83.5)) ** esponente;
}

/**
 * T segue Newton; il ritmo exp(beta*(T-18)) è SOLO una famiglia empirica.
 * Trapezi al minuto, soluzione termica esatta, nessun reset fra le fasi.
 */
export function esposizioneBiga(programma: ProgrammaBiga, beta: number,
  conservaCurva = false): { esposizione: number; temperaturaFinale: number; curva: PuntoBiga[] } {
  if (!Number.isFinite(beta) || beta < 0 || beta > 1) throw new Error('Beta non valido.');
  return integraBiga(programma, (t) => Math.exp(beta * (t - 18)), conservaCurva);
}

function integraBiga(programma: ProgrammaBiga, ritmo: (t: number) => number,
  conservaCurva = false): { esposizione: number; temperaturaFinale: number; curva: PuntoBiga[] } {
  verificaProgramma(programma);
  let t = programma.temperaturaIniziale;
  let ora = 0;
  let esposizione = 0;
  const curva: PuntoBiga[] = conservaCurva ? [{ ora, temperatura: t, esposizione }] : [];
  for (const fase of programma.fasi) {
    if (fase.ore === 0) continue;
    const passi = Math.max(1, Math.ceil(fase.ore / PASSO_ORE));
    const dt = fase.ore / passi;
    const decadimento = Math.exp(-dt / fase.tau);
    for (let i = 0; i < passi; i += 1) {
      const dopo = fase.temperatura + (t - fase.temperatura) * decadimento;
      esposizione += dt * (ritmo(t) + ritmo(dopo)) / 2;
      t = dopo;
      ora += dt;
      if (conservaCurva && (i % 5 === 4 || i === passi - 1)) {
        curva.push({ ora, temperatura: t, esposizione });
      }
    }
  }
  return { esposizione, temperaturaFinale: t, curva };
}

/**
 * Secondo candidato: mantiene la curva ambiente esistente a T costante e
 * identifica il ritmo a 4 °C sul protocollo completo, compreso il transitorio.
 * Il raccordo logaritmico 4–12 °C e la risposta all'acqua sono ipotesi.
 */
export interface ModelloBigaRaccordato {
  stato: 'sperimentale';
  famiglia: 'raccordo-ambiente-freddo';
  ritmo4Al55: number;
  esponenteAcqua: number;
  riferimento: RiferimentoBiga;
}

export function ritmoBigaRaccordato(t: number, h: number,
  modello: Pick<ModelloBigaRaccordato, 'ritmo4Al55' | 'esponenteAcqua'>): number {
  // Anche il ramo ambiente viene valutato sulla T della massa, non del locale.
  fattoreAcquaBiga(h, modello.esponenteAcqua);
  if (!Number.isFinite(t) || t < 0 || t > 27) throw new Error('Raccordo numerico limitato a 0–27 °C.');
  if (t >= 12) return 1 / oreDecimali(h, t);
  const r4 = modello.ritmo4Al55 * (denominatore(h) / denominatore(55)) ** modello.esponenteAcqua;
  const r12 = 1 / oreDecimali(h, 12);
  return r4 * (r12 / r4) ** ((t - 4) / 8);
}

export function calibraBigaRaccordata(riferimento: RiferimentoBiga,
  esponenteAcqua: number): ModelloBigaRaccordato {
  // Il protocollo verificato non va modificato durante questa calibrazione.
  if (riferimento.idratazione !== 55 || riferimento.fasi.length !== 1
    || riferimento.fasi[0].temperatura !== 4 || riferimento.fasi[0].ore !== 24) {
    throw new Error('Riferimento richiesto: 24 h a 4 °C al 55%.');
  }
  fattoreAcquaBiga(55, esponenteAcqua);
  const indice = (ritmo4Al55: number) => integraBiga(riferimento,
    (t) => ritmoBigaRaccordato(t, 55, { ritmo4Al55, esponenteAcqua })).esposizione;
  let a = 1e-12;
  let b = 1 / oreDecimali(55, 12);
  if (indice(a) > 1 || indice(b) < 1) {
    throw new Error('Transitorio incompatibile con il raccordo monotono 4–12 °C.');
  }
  for (let i = 0; i < 45; i += 1) {
    const centro = (a + b) / 2;
    if (indice(centro) < 1) a = centro;
    else b = centro;
  }
  const modello: ModelloBigaRaccordato = { stato: 'sperimentale', famiglia: 'raccordo-ambiente-freddo',
    ritmo4Al55: (a + b) / 2, esponenteAcqua,
    riferimento: { ...riferimento, fasi: riferimento.fasi.map((fase) => ({ ...fase })) } };
  // Non ammettiamo un raccordo in cui 4 °C accelera rispetto a 12 °C.
  for (let h = MIN_H; h <= MAX_H; h += 1) {
    if (ritmoBigaRaccordato(4, h, modello) > ritmoBigaRaccordato(12, h, modello)) {
      throw new Error('Raccordo non monotono rispetto alla temperatura.');
    }
    if (h > MIN_H && ritmoBigaRaccordato(0, h, modello) <= ritmoBigaRaccordato(0, h - 1, modello)) {
      throw new Error('Raccordo non monotono rispetto all’idratazione sotto 4 °C.');
    }
  }
  return modello;
}

export function risolviBigaRaccordata(programma: ProgrammaBiga,
  modello: ModelloBigaRaccordato, lievitoFrescoPercento = 1): RisultatoBigaGenerale {
  if (lievitoFrescoPercento !== 1) throw new Error('La risposta al lievito non è calibrata: serve 1% fresco.');
  if (modello.stato !== 'sperimentale' || modello.famiglia !== 'raccordo-ambiente-freddo'
    || !Number.isFinite(modello.ritmo4Al55) || modello.ritmo4Al55 <= 0) throw new Error('Modello non valido.');
  const indice = (h: number) => integraBiga(programma, (t) => ritmoBigaRaccordato(t, h, modello));
  const minimo = indice(MIN_H);
  const massimo = indice(MAX_H);
  if (minimo.esposizione > 1 + 1e-9 || massimo.esposizione < 1 - 1e-9) {
    return { stato: 'fuori-intervallo',
      motivo: minimo.esposizione > 1 ? 'esposizione-eccessiva' : 'esposizione-insufficiente',
      indiceAl40: minimo.esposizione, indiceAl60: massimo.esposizione,
      temperaturaFinale: minimo.temperaturaFinale };
  }
  let a = MIN_H;
  let b = MAX_H;
  for (let i = 0; i < 35; i += 1) {
    const centro = (a + b) / 2;
    if (indice(centro).esposizione < 1) a = centro;
    else b = centro;
  }
  return { stato: 'stima-sperimentale', idratazione: (a + b) / 2,
    temperaturaFinale: minimo.temperaturaFinale };
}

/** Due ancore, stessa farina/preparazione e 1% fresco assunto dal laboratorio. */
export function calibraBiga(freddo: RiferimentoBiga, ambiente: RiferimentoBiga,
  esponenteAcqua: number): ModelloBiga {
  const acquaFreddo = fattoreAcquaBiga(freddo.idratazione, esponenteAcqua);
  const acquaAmbiente = fattoreAcquaBiga(ambiente.idratazione, esponenteAcqua);
  const residuo = (beta: number) => Math.log(
    esposizioneBiga(freddo, beta).esposizione * acquaFreddo
    / (esposizioneBiga(ambiente, beta).esposizione * acquaAmbiente));
  // Ricerca limitata al ramo beta 0–0,2 /°C della famiglia candidata.
  // Questo limite è numerico/progettuale, non una misura della biga.
  // Controlliamo la monotonia su una griglia; non basta l'uguaglianza delle ancore.
  let precedente = residuo(0);
  const iniziale = precedente;
  for (let i = 1; i <= 20; i += 1) {
    const attuale = residuo(i / 100);
    if (attuale >= precedente - 1e-10) throw new Error('Ancore non identificabili sul ramo scelto.');
    precedente = attuale;
  }
  if (iniziale < -1e-10 || precedente > 1e-10) {
    throw new Error('Ancore incompatibili con questa famiglia a sensibilità termica positiva.');
  }
  let a = 0;
  let b = 0.2;
  for (let i = 0; i < 45; i += 1) {
    const centro = (a + b) / 2;
    if (residuo(centro) > 0) a = centro;
    else b = centro;
  }
  const beta = (a + b) / 2;
  const scala = 1 / (esposizioneBiga(freddo, beta).esposizione * acquaFreddo);
  return { stato: 'sperimentale', beta, scala, esponenteAcqua, lievitoFrescoPercento: 1 };
}

export type RisultatoBigaGenerale = {
  stato: 'stima-sperimentale'; idratazione: number; temperaturaFinale: number;
} | {
  stato: 'fuori-intervallo'; motivo: 'esposizione-eccessiva' | 'esposizione-insufficiente';
  indiceAl40: number; indiceAl60: number; temperaturaFinale: number;
};

/** Nessuna saturazione agli estremi, nessuna correzione occulta del lievito. */
export function risolviBiga(programma: ProgrammaBiga, modello: ModelloBiga,
  lievitoFrescoPercento = 1): RisultatoBigaGenerale {
  if (lievitoFrescoPercento !== 1) throw new Error('La risposta al lievito non è calibrata: serve 1% fresco.');
  if (modello.stato !== 'sperimentale' || modello.lievitoFrescoPercento !== 1
    || !Number.isFinite(modello.scala) || modello.scala <= 0) throw new Error('Modello non valido.');
  const termico = esposizioneBiga(programma, modello.beta);
  const indice = (h: number) => termico.esposizione * modello.scala
    * fattoreAcquaBiga(h, modello.esponenteAcqua);
  const indiceAl40 = indice(MIN_H);
  const indiceAl60 = indice(MAX_H);
  if (indiceAl40 > 1 + 1e-9 || indiceAl60 < 1 - 1e-9) {
    return { stato: 'fuori-intervallo',
      motivo: indiceAl40 > 1 ? 'esposizione-eccessiva' : 'esposizione-insufficiente',
      indiceAl40, indiceAl60, temperaturaFinale: termico.temperaturaFinale };
  }
  let a = MIN_H;
  let b = MAX_H;
  for (let i = 0; i < 40; i += 1) {
    const centro = (a + b) / 2;
    if (indice(centro) < 1) a = centro;
    else b = centro;
  }
  return { stato: 'stima-sperimentale', idratazione: (a + b) / 2,
    temperaturaFinale: termico.temperaturaFinale };
}
