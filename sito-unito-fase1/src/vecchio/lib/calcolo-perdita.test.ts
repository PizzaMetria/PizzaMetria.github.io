import { describe, expect, it } from 'vitest';
import {
  RICETTA_TEGLIA_BIGA,
  RICETTA_TRANCIO,
  opzioniIniziali,
} from '../config/ricette';
import { calcolaPerPanetti } from './calcolo';

describe('perdita d’impasto nel calcolatore guidato', () => {
  it('compensa la perdita sull’impasto diretto', () => {
    const base = opzioniIniziali(RICETTA_TRANCIO);
    const senza = calcolaPerPanetti(RICETTA_TRANCIO, 6, 250, base);
    const conPerdita = calcolaPerPanetti(RICETTA_TRANCIO, 6, 250, {
      ...base,
      perdita: { attiva: true, percentuale: 1 },
    });
    expect(conPerdita.pesoImpastoG).toBeGreaterThan(senza.pesoImpastoG);
    expect(conPerdita.perditaG ?? 0).toBeGreaterThan(0);
    expect(conPerdita.perditaPercentuale).toBeCloseTo(1, 9);
  });

  it('non applica la perdita al prefermento (biga)', () => {
    const base = opzioniIniziali(RICETTA_TEGLIA_BIGA);
    const senza = calcolaPerPanetti(RICETTA_TEGLIA_BIGA, 6, 250, base);
    const conPerdita = calcolaPerPanetti(RICETTA_TEGLIA_BIGA, 6, 250, {
      ...base,
      perdita: { attiva: true, percentuale: 1 },
    });
    expect(conPerdita.pesoImpastoG).toBeCloseTo(senza.pesoImpastoG, 9);
    expect(conPerdita.perditaG ?? 0).toBe(0);
  });
});