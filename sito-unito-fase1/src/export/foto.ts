import { fotoScontornataRicetta } from '../config/foto-ricette';
import type { DatiFoglio } from './foglio';

/** La foto scontornata si compone sul bianco del foglio in entrambi i formati. */
export async function conFotoRicetta(dati: DatiFoglio, id: string): Promise<DatiFoglio> {
  const url = fotoScontornataRicetta(id);
  if (!url) return dati;
  try {
    const immagine = new Image();
    immagine.src = url;
    await immagine.decode();
    const tela = document.createElement('canvas');
    tela.width = tela.height = 256;
    const ctx = tela.getContext('2d');
    if (!ctx) return dati;
    ctx.drawImage(immagine, 0, 0, tela.width, tela.height);
    const { data } = ctx.getImageData(0, 0, tela.width, tela.height);
    let sinistra = tela.width, destra = -1, alto = tela.height, basso = -1;
    for (let y = 0; y < tela.height; y++) {
      for (let x = 0; x < tela.width; x++) {
        // Gli aloni quasi invisibili non devono spostare l'inquadratura.
        if (data[(y * tela.width + x) * 4 + 3] < 96) continue;
        sinistra = Math.min(sinistra, x);
        destra = Math.max(destra, x);
        alto = Math.min(alto, y);
        basso = Math.max(basso, y);
      }
    }
    if (destra < sinistra || basso < alto) return dati;
    const margine = 2;
    sinistra = Math.max(0, sinistra - margine);
    alto = Math.max(0, alto - margine);
    const larghezza = Math.min(tela.width, destra + 1 + margine) - sinistra;
    const altezza = Math.min(tela.height, basso + 1 + margine) - alto;
    const scala = (tela.width - 16) / Math.max(larghezza, altezza);
    const larghezzaDisegno = larghezza * scala;
    const altezzaDisegno = altezza * scala;
    const fattoreX = immagine.naturalWidth / tela.width;
    const fattoreY = immagine.naturalHeight / tela.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(
      immagine,
      sinistra * fattoreX, alto * fattoreY, larghezza * fattoreX, altezza * fattoreY,
      (tela.width - larghezzaDisegno) / 2, (tela.height - altezzaDisegno) / 2,
      larghezzaDisegno, altezzaDisegno,
    );
    return {
      ...dati,
      foto: { datiUrl: tela.toDataURL('image/jpeg', 0.88), larghezza: tela.width, altezza: tela.height, sorgente: tela },
    };
  } catch {
    // Il foglio rimane disponibile anche quando la foto non si carica.
    return dati;
  }
}
