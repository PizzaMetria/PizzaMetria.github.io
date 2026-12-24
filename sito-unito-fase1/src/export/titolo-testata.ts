/** Impaginazione condivisa: fino a due righe, con il suffisso «con biga» indiviso. */
export function impaginaTitolo(
  testo: string,
  massimo: number,
  dimensioneBase: number,
  misura: (testo: string, dimensione: number) => number,
): { righe: string[]; dimensione: number } {
  const titolo = testo.trim().replace(/\s+/g, ' ');
  if (misura(titolo, dimensioneBase) <= massimo) {
    return { righe: [titolo], dimensione: dimensioneBase };
  }

  const conBiga = /^(.*) (con biga)$/i.exec(titolo);
  if (conBiga) {
    const righe = [conBiga[1], conBiga[2]];
    const larghezza = Math.max(...righe.map(riga => misura(riga, dimensioneBase)));
    const rapporto = massimo / larghezza;
    if (rapporto >= 0.78) return { righe, dimensione: dimensioneBase * Math.min(1, rapporto) };
  }

  const parole = (conBiga ? [...conBiga[1].split(' '), conBiga[2]] : titolo.split(' '));
  const combinazioni = parole.slice(1).map((_, i) => [
    parole.slice(0, i + 1).join(' '), parole.slice(i + 1).join(' '),
  ]);
  const migliore = combinazioni.reduce<{ righe: string[]; costo: number; larghezza: number } | null>((scelta, righe) => {
    const [a, b] = righe.map(riga => misura(riga, dimensioneBase));
    const larghezza = Math.max(a, b);
    const costo = larghezza + Math.abs(a - b) * 0.1;
    return !scelta || costo < scelta.costo ? { righe, costo, larghezza } : scelta;
  }, null);
  const righe = migliore?.righe ?? [titolo];
  const larghezza = migliore?.larghezza ?? misura(titolo, dimensioneBase);
  return { righe, dimensione: dimensioneBase * Math.min(1, massimo / larghezza) };
}
