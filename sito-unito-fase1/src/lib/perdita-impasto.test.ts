import { describe, it, expect } from 'vitest';
import {
  resaImpasto,
  percentualePerdita,
  grammiPersi,
  pesoDaImpastare,
  PERDITA_IMPASTO_INIZIALE,
} from './perdita-impasto';

describe('perdita-impasto', () => {
  it('default attiva al 1%', () => {
    expect(PERDITA_IMPASTO_INIZIALE).toEqual({ attiva: true, percentuale: 1 });
  });

  it('resaImpasto con perdita 1% = 0.99', () => {
    expect(resaImpasto({ attiva: true, percentuale: 1 })).toBeCloseTo(0.99, 5);
  });

  it('resaImpasto disattivata = 1', () => {
    expect(resaImpasto({ attiva: false, percentuale: 1 })).toBe(1);
  });

  it('resaImpasto undefined = 1', () => {
    expect(resaImpasto(undefined)).toBe(1);
  });

  it('percentualePerdita', () => {
    expect(percentualePerdita({ attiva: true, percentuale: 2 })).toBe(2);
    expect(percentualePerdita({ attiva: false, percentuale: 2 })).toBe(0);
  });

  it('grammiPersi', () => {
    expect(grammiPersi(1000, { attiva: true, percentuale: 1 })).toBeCloseTo(10, 2);
  });

  it('pesoDaImpastareG compensa la perdita', () => {
    const p = pesoDaImpastare(1000, { attiva: true, percentuale: 1 });
    expect(p).toBeCloseTo(1010.101, 2);
  });
});
