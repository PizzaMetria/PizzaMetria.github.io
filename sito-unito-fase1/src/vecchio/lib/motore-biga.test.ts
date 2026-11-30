import { piano } from './__fixtures__/motore-biga-v011';
// Regressioni del riferimento storico: il sito v0.2 usa piano(), verificato in motore-unico.test.ts.
import { describe, expect, it } from 'vitest';
import {
  durataMaturazioneMista,
  FRIGO,
  OLTRE_MODELLO,
  correzioneFreddo,
  finestra,
  finestraPro,
  idrPerDurata,
  maturazione,
  oltreModello,
  oreDecimali,
  pesoFrigo,
  stimaBigaMista,
  stimaBigaMistaDaCampo,
  oreAmbienteSuggerite,

} from './motore-biga';

describe('motore della biga: le misure dell’app di riferimento', () => {
  // I quattro punti della versione in uso, con il margine dichiarato di 8 minuti.
  it.each([
    [16, 50, 18, 1],
    [16, 42, 21, 41],
    [20, 41, 17, 54],
    [12, 56, 22, 1],
  ])('a %s °C e %s %% la biga matura in %s h %s min', (T, idr, ore, minuti) => {
    const m = maturazione(T, idr);
    // Scarto dichiarato dal motore: entro 8 minuti su questi quattro punti.
    expect(Math.abs(m.ore * 60 + m.minuti - (ore * 60 + minuti))).toBeLessThanOrEqual(8);
  });

  it('sotto i 16 °C aggiunge la correzione empirica, sopra non la tocca', () => {
    expect(correzioneFreddo(12)).toBeGreaterThan(0);
    expect(correzioneFreddo(16)).toBe(0);
    expect(correzioneFreddo(22)).toBe(0);
  });

  it('più idratazione accorcia la maturazione, più freddo la allunga', () => {
    expect(oreDecimali(60, 20)).toBeLessThan(oreDecimali(40, 20));
    expect(oreDecimali(50, 16)).toBeGreaterThan(oreDecimali(50, 22));
  });

  it('l’idratazione inversa riporta alle stesse ore', () => {
    const idr = idrPerDurata(20, 18);
    expect(oreDecimali(idr, 20)).toBeCloseTo(18, 0);
  });

  it('la finestra PRO sta dentro la finestra dell’idratazione', () => {
    const pro = finestraPro(19);
    const base = finestra(19);
    expect(pro.min).toBeLessThan(pro.max);
    // La banda ±20 % stringe il minimo; il massimo resta quello del 40 %,
    // perché a 19 °C la finestra dell'idratazione è già più corta di 19,8 h.
    expect(pro.min).toBeCloseTo(13.2, 1);
    expect(pro.max).toBeCloseTo(Math.min(base.max, 19.8), 6);
    expect(pro.max).toBeLessThanOrEqual(base.max + 1e-9);
  });

  it('sopra i 27 °C il modello si ferma invece di estrapolare', () => {
    expect(oltreModello(OLTRE_MODELLO)).toBe(false);
    expect(oltreModello(OLTRE_MODELLO + 0.1)).toBe(true);
    expect(piano({ temperatura: 28, oreTotali: 20 }).stato).toBe('oltre-modello');
  });
});

describe('motore della biga: il piano con il frigo', () => {
  it('dentro la finestra non entra il frigo', () => {
    const p = piano({ temperatura: 20, oreTotali: 18 });
    expect(p.stato).toBe('ok');
    expect(p.oreFrigo).toBe(0);
    expect(p.dentroFinestra).toBe(true);
  });

  it('oltre la finestra la biga va tutta in frigo, al 55 %', () => {
    const p = piano({ temperatura: 21, oreTotali: 24 });
    expect(p.stato).toBe('ok');
    // Nessun ibrido: 24 ore sono 24 ore di frigorifero, non una parte in
    // ambiente e il resto al freddo.
    expect(p.oreAmbiente).toBe(0);
    expect(p.oreFrigo).toBeCloseTo(24, 6);
    expect(p.idratazione).toBe(55);
    // La finestra dell'ambiente non si stampa: la riga sopra dice già
    // «24 h a 4 °C», e il numero della finestra a quel punto confondeva.
    expect(p.avviso).toBeUndefined();
  });

  it('dentro la finestra l’attesa resta tutta in ambiente', () => {
    const p = piano({ temperatura: 21, oreTotali: 16 });
    expect(p.oreAmbiente).toBeCloseTo(16, 6);
    expect(p.oreFrigo).toBe(0);
  });

  it('un’attesa corta non si può inventare', () => {
    const p = piano({ temperatura: 20, oreTotali: 3 });
    expect(p.stato).toBe('troppo-corto');
    expect(p.consiglio).toContain('troppo breve');
  });

  it('oltre il tetto del frigo dice il massimo raggiungibile', () => {
    const p = piano({ temperatura: 20, oreTotali: 72 });
    expect(p.stato).toBe('troppo-lungo');
    expect(p.oreFrigo).toBeLessThanOrEqual(FRIGO.massimoOre);
    expect(p.consiglio).toContain('Nemmeno il frigo basta');
  });

  it('la biga che passa dal frigo resta al 55 % di idratazione', () => {
    const p = piano({ temperatura: 21, oreTotali: 24 });
    expect(p.oreFrigo).toBeGreaterThan(1);
    expect(p.idratazione).toBe(55);
  });

  it('senza frigo l’idratazione segue la durata, non il 55 %', () => {
    const p = piano({ temperatura: 21, oreTotali: 16 });
    expect(p.oreFrigo).toBe(0);
    expect(p.idratazione).toBeLessThan(55);
    expect(p.idratazione).toBeGreaterThanOrEqual(40);
  });

  it('un’ora di frigo vale meno di un’ora in ambiente', () => {
    const p = piano({ temperatura: 20, temperaturaFrigo: 4, oreTotali: 24 });
    expect(p.peso).toBeCloseTo(pesoFrigo(20, 4), 6);
    expect(p.peso).toBeLessThan(1);
  });
});

describe('scelta del frigorifero per la biga', () => {
  it('mantiene il comportamento automatico per i programmi già salvati', () => {
    expect(piano({ temperatura: 21, oreTotali: 24 })).toMatchObject({ oreFrigo: 24, stato: 'ok' });
  });

  it('rispetta la scelta esplicita di maturare in ambiente', () => {
    expect(piano({ temperatura: 21, oreTotali: 24, tuttaInFrigo: false }))
      .toMatchObject({ oreFrigo: 0, stato: 'troppo-lungo' });
  });

  it('applica il programma in frigo e segnala se gli orari vengono cambiati', () => {
    const richiesta = { temperatura: 12, tuttaInFrigo: true, temperaturaFrigo: 4 };
    expect(piano({ ...richiesta, oreTotali: 24 }))
      .toMatchObject({ oreAmbiente: 0, oreFrigo: 24, idratazione: 55, stato: 'ok' });
    expect(piano({ ...richiesta, oreTotali: 10 }).stato).toBe('troppo-corto');
    expect(piano({ ...richiesta, oreTotali: 36 }).stato).toBe('troppo-lungo');
  });
});

it('non confonde i limiti della vecchia curva con quelli del nuovo modello misto', () => {
  expect(stimaBigaMista(21, 4, 0, 30).piano?.oreFrigo).toBe(30);
});

it('stima l’idratazione soltanto per una maturazione mista compatibile', () => {
  expect(stimaBigaMista(21, 4, 9, 15).idratazione).toBeGreaterThanOrEqual(40);
  expect(stimaBigaMista(21, 4, 1, 1).errore).toContain('finestra');
  expect(stimaBigaMista(21, 4, 12, 25).errore).toContain('nessuna idratazione');
});

it('propone una durata centrale compatibile modificabile in entrambe le direzioni', () => {
  const centro = oreAmbienteSuggerite(21, 4, 24);
  expect(centro).not.toBeNull();
  for (const ore of [centro! - 0.5, centro!, centro! + 0.5]) {
    expect(stimaBigaMista(21, 4, ore, 24 - ore).piano).toBeDefined();
  }
  expect(oreAmbienteSuggerite(21, 4, 1)).toBeNull();
});

it('permette le 24 ore in frigo anche con 29 °C in ambiente', () => {
  expect(piano({ temperatura: 29, temperaturaFrigo: 4, oreTotali: 24, tuttaInFrigo: true }))
    .toMatchObject({ stato: 'ok', oreAmbiente: 0, oreFrigo: 24, idratazione: 55 });
});


describe('revisione del programma ambiente + frigo', () => {
  it('si raccorda al riferimento verificato di 24 h a 4 °C al 55%', () => {
    for (const temperatura of [12, 13, 18, 22, 27]) {
      expect(stimaBigaMista(temperatura, 4, 0, 24).idratazione).toBe(55);
      expect(stimaBigaMista(temperatura, 4, 1 / 60, 24 - 1 / 60).idratazione).toBe(55);
    }
  });

  it('corregge il caso segnalato e mantiene dosi decrescenti aumentando la fase calda', () => {
    const prima = stimaBigaMista(13, 4, 13, 11);
    const dopo = stimaBigaMista(13, 4, 15.5, 8.5);
    expect(prima.idratazione).toBe(47);
    expect(dopo.idratazione).toBe(45);
    expect(prima.piano?.avviso).toBeUndefined();
    expect(stimaBigaMista(13, 4, 1, 23).piano).toBeDefined();
  });

  it('mantiene continuo lo stesso modello misto quando la fase fredda scompare', () => {
    for (const temperatura of [13, 16, 18]) {
      const senza = stimaBigaMista(temperatura, 4, 24, 0);
      const conMinuto = stimaBigaMista(temperatura, 4, 24 - 1 / 60, 1 / 60);
      if (senza.piano && conMinuto.piano) expect(Math.abs(senza.idratazione! - conMinuto.idratazione!)).toBeLessThanOrEqual(1);
      else expect(Boolean(senza.piano)).toBe(Boolean(conMinuto.piano));
    }
  });

  it('mantiene monotona la risposta alle temperature e all’idratazione', () => {
    for (const idratazione of [40, 45, 50, 55, 60]) {
      let precedente = Number.POSITIVE_INFINITY;
      for (let temperatura = 2; temperatura <= 27; temperatura += 0.5) {
        const durata = durataMaturazioneMista(idratazione, temperatura);
        expect(durata).toBeGreaterThan(0);
        expect(durata).toBeLessThanOrEqual(precedente);
        precedente = durata;
      }
    }
    for (let temperatura = 2; temperatura <= 27; temperatura += 0.5) {
      expect(durataMaturazioneMista(40, temperatura)).toBeGreaterThan(durataMaturazioneMista(60, temperatura));
    }
  });

  it('ogni suggerimento passa la stessa validazione usata dal calcolo', () => {
    for (const temperatura of [8, 12, 13, 18, 21, 24, 27]) {
      for (const frigo of [0, 4, 8, 12]) {
        for (const totale of [1, 12, 18, 24, 30, 48]) {
          const ore = oreAmbienteSuggerite(temperatura, frigo, totale);
          if (ore !== null) {
            expect(stimaBigaMista(temperatura, frigo, ore, totale - ore).piano).toBeDefined();
          }
        }
      }
    }
  });

  it('rifiuta i programmi fuori finestra e i numeri non finiti', () => {
    expect(stimaBigaMista(21, 4, 96, 12).errore).toContain('finestra');
    expect(stimaBigaMista(13, 4, 1, 1).errore).toContain('finestra');
    expect(stimaBigaMista(13, 4, 96, 24).errore).toContain('finestra');
    for (const valore of [NaN, Infinity, -Infinity]) {
      expect(stimaBigaMista(valore, 4, 13, 11).piano).toBeUndefined();
      expect(stimaBigaMista(13, valore, 13, 11).piano).toBeUndefined();
      expect(stimaBigaMista(13, 4, valore, 11).piano).toBeUndefined();
      expect(stimaBigaMista(13, 4, 13, valore).piano).toBeUndefined();
    }
  });
});


it('distingue una fase di zero ore da un campo vuoto o invalido', () => {
  expect(stimaBigaMistaDaCampo(13, 4, 24, '0').idratazione).toBe(55);
  for (const testo of ['', ' ', '13,', 'abc', 'Infinity']) {
    expect(stimaBigaMistaDaCampo(13, 4, 24, testo).piano).toBeUndefined();
  }
  expect(stimaBigaMistaDaCampo(13, 4, 24, '13,0').idratazione).toBe(47);
});


describe('regressioni del modello misto corretto 0.1.1', () => {
  it('non salta dal55 al48 vicino alle24ore', () => {
    for (const ore of [23.999999, 24, 24.000001, 24 + 1 / 60]) {
      expect(stimaBigaMista(13, 4, 0, ore).idratazione).toBe(55);
    }
  });
  it('usa la medesima idratazione nelle dosi di tutte le ricette miste', () => {
    expect(stimaBigaMistaDaCampo(13, 4, 24, '13').idratazione).toBe(47);
    expect(stimaBigaMistaDaCampo(13, 4, 24, '15,5').idratazione).toBe(45);
  });
});
