import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TempoAmbienteBiga } from './TempoAmbienteBiga';

const render = (ore: string) => renderToStaticMarkup(
  <TempoAmbienteBiga id="prova" inizio="2026-11-27T07:55" fine="2026-11-28T07:55" ore={ore} onChange={() => {}} />,
);

describe('campi della maturazione mista', () => {
  it('mostra il calendario coerente con le ore controllate dal genitore', () => {
    expect(render('13')).toContain('value="20:55"');
    expect(render('15,5')).toContain('value="23:25"');
  });
  it('non impone min/max al calendario: un valore esterno resta visibile con errore', () => {
    const html = render('30');
    expect(html).toContain('value="13:55"');
    expect(html).toContain('fuori dal programma');
    const calendario = html.match(/<input[^>]*type="date"[^>]*>/)?.[0];
    expect(calendario).toBeDefined();
    expect(calendario).not.toMatch(/\s(?:min|max)=/);
    expect(calendario).toContain('aria-invalid="true"');
  });
  it('consente fase ambiente nulla e segnala una durata negativa senza sostituirla', () => {
    expect(render('0')).toContain('value="07:55"');
    expect(render('0')).not.toContain('fuori dal programma');
    expect(render('-1')).toContain('value="06:55"');
    expect(render('-1')).toContain('fuori dal programma');
  });
});
