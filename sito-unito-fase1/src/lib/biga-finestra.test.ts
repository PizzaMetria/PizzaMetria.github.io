import { describe, expect, it } from 'vitest';
import { calibraBiga, calibraBigaRaccordata, finestraIdratazioneBiga,
  indiceBiga, indiceBigaRaccordata } from './biga-generale';

const p = (ore: number, temperatura: number) => ({ temperaturaIniziale: 20,
  fasi: [{ ore, temperatura, tau: 2 }] });
const f = { ...p(24, 4), idratazione: 55 };
const ma = calibraBiga(f, { ...p(20, 18), idratazione: 45 }, 5 / 6);
const mb = calibraBigaRaccordata(f, 5 / 6);

describe('finestra di utilizzo: proprietà numeriche, banda non validata', () => {
  it('la banda nulla recupera il centro e conserva il riferimento al 55%', () => {
    for (const indice of [(h: number) => indiceBiga(f, ma, h), (h: number) => indiceBigaRaccordata(f, mb, h)]) {
      const r = finestraIdratazioneBiga(indice, 1, 1);
      expect(r.stato).toBe('intervallo-sperimentale');
      if (r.stato === 'intervallo-sperimentale') {
        expect(r.min).toBeCloseTo(55, 7);
        expect(r.max).toBeCloseTo(55, 7);
      }
    }
  });
  it('allargare la banda può solo estendere l’intervallo', () => {
    const indice = (h: number) => indiceBiga(p(24, 18), ma, h);
    const a = finestraIdratazioneBiga(indice, 0.9, 1.1);
    const b = finestraIdratazioneBiga(indice, 0.8, 1.2);
    expect(a.stato).toBe('intervallo-sperimentale');
    expect(b.stato).toBe('intervallo-sperimentale');
    if (a.stato === 'intervallo-sperimentale' && b.stato === 'intervallo-sperimentale') {
      expect(b.min).toBeLessThanOrEqual(a.min);
      expect(b.max).toBeGreaterThanOrEqual(a.max);
    }
  });
  it('interseca i limiti 40–60 senza inventare idratazioni esterne', () => {
    expect(finestraIdratazioneBiga((h) => h / 50, 0.5, 1.5)).toEqual({
      stato: 'intervallo-sperimentale', min: 40, max: 60, limitatoAl40: true, limitatoAl60: true });
  });
  it('segnala i programmi che restano incompatibili anche con la finestra', () => {
    expect(finestraIdratazioneBiga((h) => h / 10, 0.8, 1.2)).toMatchObject({
      stato: 'nessuna-soluzione', motivo: 'esposizione-eccessiva' });
    expect(finestraIdratazioneBiga((h) => h / 100, 0.8, 1.2)).toMatchObject({
      stato: 'nessuna-soluzione', motivo: 'esposizione-insufficiente' });
  });
  it('verifica l’inversione con una curva non lineare indipendente dal modello biga', () => {
    const r = finestraIdratazioneBiga((h) => (h / 50) ** 2, 0.81, 1.21);
    if (r.stato !== 'intervallo-sperimentale') throw new Error('Intervallo mancante.');
    expect(r.min).toBeCloseTo(45, 7);
    expect(r.max).toBeCloseTo(55, 7);
  });
  it('rifiuta bande invalide e curve che non ammettono questa inversione', () => {
    expect(() => finestraIdratazioneBiga((h) => h, 1.2, 0.8)).toThrow();
    expect(() => finestraIdratazioneBiga((h) => h, NaN, 1.2)).toThrow();
    expect(() => finestraIdratazioneBiga(() => 1, 0.8, 1.2)).toThrow();
    expect(() => finestraIdratazioneBiga((h) => -h, 0.8, 1.2)).toThrow();
    expect(() => finestraIdratazioneBiga(() => Infinity, 0.8, 1.2)).toThrow();
  });
});
