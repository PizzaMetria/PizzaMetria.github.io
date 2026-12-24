import { expect, it } from 'vitest';
import { IMPASTI } from '../config/impasti';
import { RICETTE } from '../vecchio/config/ricette';
import { misura } from './pdf';
import { impaginaTitolo } from './titolo-testata';

// Quattro larghezze disponibili nelle intestazioni con la foto.
const layout = [
  ['PDF Computer', 365, 21],
  ['PDF Smartphone', 217, 21],
  ['JPEG Computer', 774, 52],
  ['JPEG Smartphone', 519, 44],
] as const;
const titoli = [...IMPASTI.map(r => r.nome), ...RICETTE.map(r => r.nome), 'Biga'];
const misuraTitolo = (testo: string, dimensione: number) => misura(testo, 'F2', dimensione);

it.each(layout)('fa entrare gli otto titoli in %s senza spezzare «con biga»', (_, larghezza, dimensione) => {
  expect(titoli).toHaveLength(8);
  for (const titolo of titoli) {
    const esito = impaginaTitolo(titolo, larghezza, dimensione, misuraTitolo);
    expect(esito.righe.join(' ')).toBe(titolo);
    expect(esito.righe.length).toBeLessThanOrEqual(2);
    expect(esito.dimensione).toBeGreaterThanOrEqual(dimensione * 0.78);
    for (const riga of esito.righe) expect(misuraTitolo(riga, esito.dimensione)).toBeLessThanOrEqual(larghezza + 0.001);
    if (titolo.endsWith('con biga')) expect(esito.righe.at(-1)).toMatch(/con biga$/);
  }
});

it('tiene Pizza Contemporanea sulla prima riga del PDF Smartphone', () => {
  expect(impaginaTitolo('Pizza Contemporanea con biga', 217, 21, misuraTitolo).righe)
    .toEqual(['Pizza Contemporanea', 'con biga']);
});
