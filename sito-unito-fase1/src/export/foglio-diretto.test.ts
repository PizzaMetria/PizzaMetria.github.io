/*
 * L'EXPORT DEL CALCOLATORE DIRETTO
 * -------------------------------
 * Due stati soli:
 *  - dati puliti: il risultato a schermo è quello del modulo, il foglio si
 *    compone e il PDF si genera;
 *  - dati cambiati e non ricalcolati: l'export si blocca, perché il foglio
 *    prenderebbe i grammi dal risultato vecchio e il nome del lievito dal modulo
 *    nuovo (un PDF «secco» con i grammi del fresco).
 *
 * Il JPG non si prova qui: passa dal canvas, che in Node non esiste. Il foglio
 * che riceve è lo stesso oggetto del PDF, quindi la parte che conta — coerenza e
 * blocco — è coperta.
 */
import { describe, expect, it } from 'vitest';
import { calcola } from '../lib/calcolo';
import { NOMI_LIEVITO } from '../lib/fermentazione';
import { MESSAGGIO_DATI_CAMBIATI, bloccoExport } from './blocco';
import { foglioDiretto, type IngressiFoglioDiretto } from './foglio-diretto';
import { creaPdf } from './pdf';
import type { InputCalcolo, RisultatoCalcolo, TipoLievito } from '../types';

function caso(tipoLievito: TipoLievito = 'fresco'): InputCalcolo {
  return {
    tipo: 'teglia',
    ramo: 'teglia',
    idratazione: 75,
    sale: 2.5,
    olio: 2,
    malto: 1,
    tipoLievito,
    farine: [
      { quota: 100, w: 300 },
      { quota: 0, w: null },
      { quota: 0, w: null },
    ],
    modalita: 'farina',
    numeroPanetti: null,
    pesoPanettoG: null,
    farinaG: null,
    formaTeglia: 'rettangolare',
    latoA: 30,
    latoB: 40,
    diametro: 32,
    numeroTeglie: 1,
    grammiPerCm2: 0.55,
    tempi: { oreTotali: 24, oreFrigo: 18, oreTaPrima: 2, oreTaDopo: 4, ta: 20, tc: 4 },
    staglio: 'prima',
    modello: 'termico',
    temperaturaImpasto: 20,
    temperaturaFarina: 20,
    riscaldamento: 0,
    correzioneLievito: 0,
  };
}

function foglioDi(risultato: RisultatoCalcolo, tipoLievito: TipoLievito = 'fresco') {
  const ingressi: IngressiFoglioDiretto = {
    risultato,
    nome: 'Teglia 30 × 40',
    tonda: false,
    misuraTeglia: '30 × 40 cm',
    idratazioneScritta: '75',
    idratazioneConfig: 75,
    tipoLievito,
  };
  return foglioDiretto(ingressi);
}

describe('export del calcolatore diretto', () => {
  it('segnala nel foglio e nel PDF una temperatura dell’acqua sotto zero', () => {
    const base = caso();
    const risultato = calcola({
      ...base,
      temperaturaImpasto: 24,
      temperaturaFarina: 30,
      riscaldamento: 15,
      tempi: { ...base.tempi, ta: 30 },
    });
    expect(risultato.temperaturaAcqua).toBe(-3);
    const foglio = foglioDi(risultato);
    expect(foglio.dosi?.find(({ tipo }) => tipo === 'acqua')?.nota)
      .toBe('Con questi parametri servirebbe acqua sotto 0 °C.');
    for (const smartphone of [false, true]) {
      const pdf = new TextDecoder('latin1').decode(creaPdf(foglio, smartphone));
      expect(pdf).toContain('servirebbe acqua sotto 0');
      expect(pdf).not.toContain('Temperatura consigliata -3');
    }
  });

  it('con i dati puliti il foglio torna i numeri del risultato e il PDF si genera', () => {
    const risultato = calcola(caso('fresco'));

    // Stesso oggetto: nessun blocco.
    expect(bloccoExport(risultato, risultato)).toBeNull();

    const foglio = foglioDi(risultato);
    expect(foglio.sottotitolo).toContain('1 teglia 30 × 40 cm');
    const lievito = foglio.dosi!.find((dose) => dose.tipo === 'lievito');

    expect(lievito).toBeDefined();
    expect(lievito!.grammi).toBeCloseTo(risultato.lievitoG, 6);
    expect(lievito!.percentuale).toBeCloseTo(risultato.percentualeLievito, 6);
    expect(foglio.tipoLievito).toBe(NOMI_LIEVITO.fresco);
    expect(foglio.lievitoG).toBeCloseTo(risultato.lievitoG, 6);
    expect(foglio.totaleG).toBeCloseTo(risultato.pesoImpastoG, 6);
    expect(foglio.passi.length).toBe(risultato.passi.length);
    expect(foglio.passi.map((passo) => passo.titolo)).toEqual([
      'Prepara l’impasto',
      'Metti l’impasto in frigorifero',
      'Tira fuori l’impasto dal frigorifero',
      'Stendi e inforna',
    ]);
    expect(foglio.passi[0].istruzione).toBe('Chiudi l’impasto a 20 °C.');
    expect(foglio.passi[1].orario?.ora).toMatch(/^\d{2}:\d{2}$/);
    expect(foglio.passi[1].nota).toContain('18 ore a 4 °C');

    // Il PDF vero, non solo il foglio: intestazione %PDF.
    const pdf = creaPdf(foglio);
    expect(String.fromCharCode(...pdf.slice(0, 4))).toBe('%PDF');
    expect(pdf.byteLength).toBeGreaterThan(1000);
  });

  it('con i dati cambiati l’export si blocca e il foglio resta del risultato vecchio', () => {
    const vecchio = calcola(caso('fresco'));
    const nuovo = calcola(caso('secco'));

    // Due oggetti diversi: il modulo non è più quello del risultato a schermo.
    expect(vecchio).not.toBe(nuovo);
    expect(bloccoExport(vecchio, nuovo)).toBe(MESSAGGIO_DATI_CAMBIATI);

    // Ed è il motivo per cui si blocca: il foglio del vecchio risultato dice
    // «fresco» con i grammi del fresco, non con quelli del secco.
    const foglio = foglioDi(vecchio, 'fresco');
    expect(foglio.tipoLievito).toBe(NOMI_LIEVITO.fresco);
    expect(foglio.lievitoG).toBeCloseTo(vecchio.lievitoG, 6);
    expect(foglio.lievitoG).not.toBeCloseTo(nuovo.lievitoG, 6);

    // Dopo il ricalcolo si torna a esportare: il risultato nuovo è quello del modulo.
    expect(bloccoExport(nuovo, nuovo)).toBeNull();
    expect(foglioDi(nuovo, 'secco').tipoLievito).toBe(NOMI_LIEVITO.secco);
  });

  it('senza nessun calcolo non c’è niente da bloccare', () => {
    expect(bloccoExport(null, calcola(caso()))).toBeNull();
    expect(bloccoExport(undefined, null)).toBeNull();
  });
});

it('nomi facoltativi delle farine e quote nei dati PDF/JPG dei tre rami liberi',()=>{
 for(const ramo of ['verace','contemporanea','teglia'] as const){
  const input={...caso(),ramo,farine:[{nome:'Molino A',quota:60,w:300},{nome:'Molino B',quota:40,w:200}]};
  const risultato=calcola(input);
  const foglio=foglioDiretto({risultato,nome:ramo,tonda:ramo!=='teglia',idratazioneScritta:'75',idratazioneConfig:75,tipoLievito:'fresco'});
  const farine=foglio.dosi?.filter(d=>d.tipo==='farina')??[];
  expect(farine.map(f=>f.nome)).toEqual(['Molino A','Molino B']);
  expect(farine.reduce((s,f)=>s+f.grammi,0)).toBeCloseTo(risultato.farinaG,10);
 }
});

it('calcola teglie rettangolari e tonde insieme, con riepilogo identico nel PDF/JPG',()=>{
 const teglieMultiple=[{forma:'rettangolare' as const,latoA:30,latoB:40,diametro:32,quantita:1},{forma:'tonda' as const,latoA:30,latoB:40,diametro:32,quantita:2}];
 const input={...caso(),teglieMultiple};
 const r=calcola(input);
 const area=1200+2*Math.PI*16**2;
 expect(r.numeroPezzi).toBe(3);
 expect(r.pesoImpastoG).toBeCloseTo(area*input.grammiPerCm2,8);
 expect(r.ripartizioneTeglie!.reduce((s,t)=>s+t.pesoG*t.quantita,0)).toBeCloseTo(r.pesoImpastoG,8);
 const foglio=foglioDi(r);
 expect(foglio.formati?.voci.map(v=>v.etichetta)).toEqual(['1 teglia da 30 × 40 cm','2 teglie tonde · diametro 32 cm']);
 expect(foglio.intestazionePdf?.resa).toBe('3 teglie · 2 misure');
 for(const mobile of [false,true])expect(creaPdf(foglio,mobile).length).toBeGreaterThan(1000);
 expect(()=>calcola({...input,teglieMultiple:[{...teglieMultiple[0],quantita:2000}]})).toThrow('100');
});
