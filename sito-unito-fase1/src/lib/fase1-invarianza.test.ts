import { describe, expect, it } from 'vitest';
import baselineRaw from '../../scripts/baseline-fase1.json?raw';
import { CASI, calcolaCaso, estraiValori } from './casi-fase1';

/*
 * Invarianza della Fase 1: sugli stessi input, ingredienti, dosi di lievito,
 * W consigliato, ore equivalenti e profili termici devono restare quelli
 * registrati prima delle modifiche (scripts/baseline-fase1.json).
 *
 * I cambiamenti attesi sono altri: finestra stampata, suggerimenti di miscela,
 * messaggi e avvisi. Qui non compaiono, di proposito.
 */

interface VoceBaseline {
  id: string;
  valori: ReturnType<typeof estraiValori>;
}

const baseline = JSON.parse(baselineRaw) as VoceBaseline[];

// Consente solo il rumore IEEE-754, non variazioni significative del motore.
function confronta(attuale: unknown, atteso: unknown, percorso: string): void {
  if (typeof atteso === 'number' && typeof attuale === 'number') {
    expect(Number.isFinite(attuale), percorso).toBe(true);
    expect(Math.abs(attuale - atteso), percorso).toBeLessThanOrEqual(1e-12 * Math.max(Math.abs(atteso), 1));
  } else if (Array.isArray(atteso)) {
    expect(Array.isArray(attuale), percorso).toBe(true);
    expect((attuale as unknown[]).length, percorso).toBe(atteso.length);
    atteso.forEach((v, i) => confronta((attuale as unknown[])[i], v, `${percorso}[${i}]`));
  } else if (atteso !== null && typeof atteso === 'object') {
    expect(attuale !== null && typeof attuale === 'object', percorso).toBe(true);
    expect(Object.keys(attuale as object).sort(), percorso).toEqual(Object.keys(atteso).sort());
    Object.entries(atteso).forEach(([k, v]) => confronta((attuale as Record<string, unknown>)[k], v, `${percorso}.${k}`));
  } else expect(attuale, percorso).toEqual(atteso);
}

describe('fase 1 · invarianza del motore', () => {
  it('la baseline copre tutti i casi fissi', () => {
    expect(baseline).toHaveLength(CASI.length);
    expect(baseline.map((voce) => voce.id)).toEqual(CASI.map((caso) => caso.id));
  });

  it('ingredienti, dosi, W, ore equivalenti e profili non cambiano', () => {
    for (const voce of baseline) {
      const caso = CASI.find((candidato) => candidato.id === voce.id);
      expect(caso, voce.id).toBeDefined();
      if (!caso) continue;
      confronta(estraiValori(calcolaCaso(caso)), voce.valori, voce.id);
    }
  });
});
