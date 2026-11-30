import { describe, expect, it } from 'vitest';
import { calibraBiga, calibraBigaRaccordata, esposizioneBiga,
  ritmoBigaRaccordato, risolviBiga, risolviBigaRaccordata } from './biga-generale';
import { oreDecimali } from '../vecchio/lib/motore-biga';
import type { ProgrammaBiga } from './biga-generale';

const programma = (fasi: [number, number][], tau = 2, temperaturaIniziale = 20): ProgrammaBiga => ({
  temperaturaIniziale, fasi: fasi.map(([ore, temperatura]) => ({ ore, temperatura, tau })),
});

describe('candidato raccordato: preserva il ramo ambiente e calibra il transitorio freddo', () => {
  const m = calibraBigaRaccordata(freddo, 5 / 6);
  it('conserva il 55% sul protocollo freddo e distingue gli ordini', () => {
    const f = risolviBigaRaccordata(freddo, m);
    expect(f.stato === 'stima-sperimentale' && f.idratazione).toBeCloseTo(55, 7);
    const a = risolviBigaRaccordata(programma([[13, 13], [11, 4]]), m);
    const b = risolviBigaRaccordata(programma([[11, 4], [13, 13]]), m);
    expect(a.stato).toBe('stima-sperimentale');
    expect(b.stato).toBe('stima-sperimentale');
    if (a.stato === 'stima-sperimentale' && b.stato === 'stima-sperimentale') {
      expect(Math.abs(a.idratazione - b.idratazione)).toBeGreaterThan(0.1);
    }
  });
  it('a T costante recupera la curva originale senza adattarla ai nuovi esempi', () => {
    for (const t of [12, 13, 16, 20, 24, 27]) for (const h of [40, 45, 50, 55, 60]) {
      const r = risolviBigaRaccordata(programma([[oreDecimali(h, t), t]], 2, t), m);
      expect(r.stato === 'stima-sperimentale' && r.idratazione).toBeCloseTo(h, 7);
    }
  });
  it('il ritmo cresce con T e acqua nella griglia dell’intero dominio numerico', () => {
    for (let h = 40; h <= 60; h += 1) {
      let precedente = 0;
      for (let t = 0; t <= 27; t += 0.5) {
        const r = ritmoBigaRaccordato(t, h, m);
        expect(r).toBeGreaterThanOrEqual(precedente - 1e-10);
        if (h > 40) expect(r).toBeGreaterThan(ritmoBigaRaccordato(t, h - 1, m));
        precedente = r;
      }
    }
  });
  it('una fase nulla e la divisione di una fase non cambiano il risultato', () => {
    const a = risolviBigaRaccordata(programma([[13, 13], [11, 4]]), m);
    const b = risolviBigaRaccordata(programma([[6, 13], [7, 13], [0, 25], [11, 4]]), m);
    expect(a).toEqual(b);
  });
  it('rifiuta altri lieviti, riferimenti alterati e programmi impossibili', () => {
    expect(() => risolviBigaRaccordata(freddo, m, 0.5)).toThrow(/lievito/);
    expect(() => calibraBigaRaccordata({ ...freddo, idratazione: 54 }, 5 / 6)).toThrow();
    expect(risolviBigaRaccordata(programma([[1, 4]]), m).stato).toBe('fuori-intervallo');
    expect(risolviBigaRaccordata(programma([[60, 24]]), m).stato).toBe('fuori-intervallo');
  });
});
const freddo = { ...programma([[24, 4]]), idratazione: 55 };
const ambiente = { ...programma([[18, 18]]), idratazione: 45 };
const modello = calibraBiga(freddo, ambiente, 5 / 6);
const idr = (p: ProgrammaBiga) => {
  const r = risolviBiga(p, modello);
  if (r.stato !== 'stima-sperimentale') throw new Error('Caso fuori intervallo.');
  return r.idratazione;
};

describe('laboratorio biga generale: proprietà numeriche, non validazione delle ricette', () => {
  it('riproduce entrambe le ancore anche con raffreddamento lento', () => {
    for (const tau of [0.5, 2, 6]) {
      const f = { ...programma([[24, 4]], tau), idratazione: 55 };
      const a = { ...programma([[18, 18]], tau), idratazione: 45 };
      const m = calibraBiga(f, a, 5 / 6);
      const rf = risolviBiga(f, m);
      const ra = risolviBiga(a, m);
      expect(rf.stato === 'stima-sperimentale' && rf.idratazione).toBeCloseTo(55, 7);
      expect(ra.stato === 'stima-sperimentale' && ra.idratazione).toBeCloseTo(45, 7);
    }
  });

  it('segue la soluzione termica analitica e non azzera la temperatura al cambio fase', () => {
    const p = programma([[4, 4], [2, 18]]);
    const r = esposizioneBiga(p, modello.beta, true);
    const dopoFrigo = 4 + 16 * Math.exp(-4 / 2);
    expect(r.temperaturaFinale).toBeCloseTo(18 + (dopoFrigo - 18) * Math.exp(-2 / 2), 10);
    expect(r.curva.find((punto) => Math.abs(punto.ora - 4) < 1e-9)?.temperatura).toBeCloseTo(dopoFrigo, 10);
  });

  it('distingue i due ordini senza imporre una correzione fissa di idratazione', () => {
    expect(Math.abs(idr(programma([[13, 13], [11, 4]]))
      - idr(programma([[11, 4], [13, 13]])))).toBeGreaterThan(1);
  });

  it('dividere una fase o inserire una fase nulla non cambia il risultato', () => {
    const a = idr(programma([[13, 13], [11, 4]]));
    expect(idr(programma([[6, 13], [7, 13], [0, 25], [11, 4]]))).toBeCloseTo(a, 7);
  });

  it('è continuo quando una fase si avvicina a zero', () => {
    expect(idr(programma([[1 / 600, 13], [24 - 1 / 600, 4]]))).toBeCloseTo(55, 2);
  });

  it('rifiuta la soluzione oltre gli estremi invece di forzare 40 o 60%', () => {
    expect(risolviBiga(programma([[1, 4]]), modello)).toMatchObject({ stato: 'fuori-intervallo', motivo: 'esposizione-insufficiente' });
    expect(risolviBiga(programma([[60, 24]]), modello)).toMatchObject({ stato: 'fuori-intervallo', motivo: 'esposizione-eccessiva' });
  });

  it('sulla griglia una sostituzione freddo→caldo non aumenta l’acqua richiesta', () => {
    let confronti = 0;
    for (const ta of [13, 18, 24]) for (const tf of [2, 4, 6]) {
      for (const totale of [12, 24, 36, 48]) {
        let precedente = Infinity;
        for (const quota of [0, 0.25, 0.5, 0.75, 1]) {
          const p = programma([[totale * quota, ta], [totale * (1 - quota), tf]]);
          const r = risolviBiga(p, modello);
          const valore = r.stato === 'stima-sperimentale' ? r.idratazione
            : r.motivo === 'esposizione-insufficiente' ? Infinity : -Infinity;
          expect(valore).toBeLessThanOrEqual(precedente + 1e-7);
          precedente = valore;
          confronti += 1;
        }
      }
    }
    expect(confronti).toBe(180);
  });

  it('rifiuta ancore contraddittorie e non inventa coefficienti per il lievito', () => {
    expect(() => calibraBiga({ ...freddo, idratazione: 40 }, { ...ambiente, idratazione: 60 }, 5 / 6)).toThrow();
    expect(() => calibraBiga(freddo, freddo, 5 / 6)).toThrow();
    expect(() => risolviBiga(freddo, modello, 0.5)).toThrow(/lievito/);
  });

  it.each([NaN, Infinity, -1])('rifiuta durate invalide: %s', (ore) => {
    expect(() => esposizioneBiga(programma([[ore, 4]]), modello.beta)).toThrow();
  });

  it('controlla i limiti numerici e i modelli alterati', () => {
    expect(() => esposizioneBiga(programma([[0, 4]]), modello.beta)).toThrow();
    expect(() => esposizioneBiga(programma([[24, 4]], 0), modello.beta)).toThrow();
    expect(() => esposizioneBiga(programma([[24, -2]]), modello.beta)).toThrow();
    expect(() => risolviBiga(freddo, { ...modello, scala: NaN })).toThrow();
  });
});
