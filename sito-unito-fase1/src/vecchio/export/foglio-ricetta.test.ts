import { describe, expect, it } from 'vitest';
import { RICETTA_CANOTTO, RICETTA_TEGLIA_BIGA, RICETTA_TRANCIO, RICETTA_TUTTOFARE, PRODOTTI_TUTTOFARE, opzioniIniziali, tipsRicetta } from '../config/ricette';
import { calcolaPerFarina, calcolaPerPanetti, calcolaPerProdotti, calcolaPerTeglie } from '../lib/calcolo';
import { componiProcedimento } from '../lib/procedimento';
import { creaVistaRicetta } from '../lib/vista';
import { creaPdf } from '../../export/pdf';
import { datiFoglioRicetta } from './foglio-ricetta';

const risultato = calcolaPerPanetti(RICETTA_TEGLIA_BIGA, 3, 710);
const dati = datiFoglioRicetta(
  risultato,
  RICETTA_TEGLIA_BIGA,
  new Date(2026, 10, 4, 9, 30),
);

describe('foglio della ricetta', () => {
  it('stampa le due scelte del rinfresco della Contemporanea dopo la formatura', () => {
    const ricetta = RICETTA_CANOTTO;
    const risultato = calcolaPerPanetti(ricetta, 3, 280);
    const foglio = datiFoglioRicetta(risultato, ricetta);
    const indice = foglio.passi.findIndex((passo) => passo.titolo === 'Lievitazione dei panetti');
    expect(indice).toBeGreaterThan(0);
    expect(foglio.passi[indice - 1].titolo).toContain('formatura dei panetti');
    expect(foglio.passi[indice].paragrafi).toEqual([
      expect.stringContaining('Rinfresco con farina debole'),
      expect.stringContaining('altre 24 ore'),
    ]);
    const pdf = new TextDecoder('latin1').decode(creaPdf(foglio));
    expect(pdf).toContain('Lievitazione dei panetti');
    expect(pdf).toContain('Rinfresco con farina debole');
    expect(pdf).toContain('Rinfresco con farina forte');
  });

  it('conserva le fasi, con dosi, percentuali e totali', () => {
    expect(dati.fasi).toHaveLength(risultato.fasi.length);
    expect(dati.fasi?.[0].voci.map((voce) => voce.grammi)).toEqual(
      risultato.fasi[0].voci.map((voce) => voce.grammi),
    );
    expect(dati.fasi?.[0].totale?.grammi).toBe(risultato.fasi[0].totale?.grammi);

    // Le percentuali arrivano sul cento, come quelle del calcolatore libero.
    const vista = creaVistaRicetta(risultato, RICETTA_TEGLIA_BIGA);
    const indiceFase = vista.fasi.findIndex((fase) =>
      fase.voci.some((voce) => typeof voce.percentuale === 'number'),
    );
    expect(indiceFase).toBeGreaterThan(-1);
    const voce = vista.fasi[indiceFase].voci.find(
      (ingrediente) => typeof ingrediente.percentuale === 'number',
    );
    expect(voce).toBeDefined();
    const sulFoglio = dati.fasi?.[indiceFase].voci.find(
      (dose) => dose.nome === voce?.etichetta,
    );
    expect(sulFoglio?.percentuale).toBeCloseTo((voce?.percentuale ?? 0) * 100, 9);
    expect(sulFoglio?.base).toBe(voce?.basePercentuale);
  });

  it('porta il riepilogo tecnico e i passi del procedimento', () => {
    expect(dati.riepilogo?.map((gruppo) => gruppo.titolo)).toEqual([
      'Parametri della ricetta',
      'Quantità',
    ]);
    expect(dati.riepilogo?.[0].voci.length).toBeGreaterThan(0);

    const passi = componiProcedimento(RICETTA_TEGLIA_BIGA, risultato);
    expect(dati.passi).toHaveLength(passi.length);
    expect(dati.passi[0].titolo).toBe(passi[0].titolo);
    expect(dati.passi[0].paragrafi).toEqual(passi[0].paragrafi);
    expect(dati.passi[0].paragrafi?.length).toBeGreaterThan(0);
  });

  it('tiene i consigli, la farina e il lievito', () => {
    const tips = tipsRicetta(RICETTA_TEGLIA_BIGA, risultato);
    expect(dati.note).toEqual(expect.arrayContaining(tips));
    expect(dati.noteTitolo).toBe('CONSIGLI');
    expect(dati.farinaG).toBe(risultato.farinaTotaleG);
    expect(dati.lievitoG).toBeGreaterThan(0);
    expect(dati.etichettaLievito).toMatch(/lievito/i);
    expect(dati.generatoIl).toContain('2026');
    // Nessun grafico: le ricette non hanno curva né immagini da incapsulare.
    expect(dati.curva).toBeUndefined();
    expect(dati.forza).toBeUndefined();
  });

  it('il PDF della ricetta porta tutte le sezioni e va su più facciate', () => {
    const pdf = new TextDecoder('latin1').decode(creaPdf(dati));

    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('(Le mie ricette) Tj');
    expect(pdf).not.toContain('(PARAMETRI DELLA RICETTA) Tj');
    expect(pdf).toContain('W 300');
    expect(pdf).not.toContain('(Autolisi ·');
    expect(pdf).toContain('(AUTOLISI) Tj');
    expect(pdf).toContain('(PROCEDIMENTO) Tj');
    expect(pdf).toContain('(CONSIGLI) Tj');
    expect(pdf).toContain('(Peso impasto) Tj');
    // Il procedimento completo non sta in una facciata sola.
    expect(pdf).toMatch(/\/Count [2-9]/);
    expect(pdf).toContain('(Pagina 1 di ');
  });
});

it.each([RICETTA_CANOTTO, RICETTA_TEGLIA_BIGA])('integra il piano misto nel PDF di $nome', (ricetta) => {
  const opzioni = opzioniIniziali(ricetta);
  const biga = {
    temperatura: 13, temperaturaFrigo: 4, ore: 24, oreAmbienteMisto: '13',
    oraImpasto: '2026-11-13T20:00', oraPronta: '2026-11-14T20:00',
  };
  const config = { ...ricetta, motoreBiga: biga };
  const risultato = calcolaPerPanetti(config, 3, 280, { ...opzioni, biga });
  expect(risultato.pianoBiga).toMatchObject({ oreAmbiente: 13, oreFrigo: 11, idratazione: 47 });
  expect(risultato.pesoImpastoG).toBeCloseTo(840);
  const foglio = datiFoglioRicetta(risultato, config);
  expect(foglio.fasi?.[0].avviso).not.toContain('prova');
  expect(foglio.fasi?.[0].avviso).toContain('13 h a 13 °C + 11 h a 4 °C');
  expect(foglio.marcia?.map((passo) => passo.orario?.ora)).toEqual(['20:00', '09:00']);
  expect(foglio.passi[0].titolo).toBe('Prepara la biga');
  const pdf = new TextDecoder('latin1').decode(creaPdf(foglio));
  expect(pdf).toContain('(PROCEDIMENTO) Tj');
  const marcia = '(TABELLA DI MARCIA DELLA BIGA) Tj';
  expect(pdf).toContain(marcia);
  expect(pdf.indexOf(marcia)).toBeGreaterThan(pdf.indexOf('(Peso impasto) Tj'));
  expect(pdf.indexOf(marcia)).toBeLessThan(pdf.indexOf('(PROCEDIMENTO) Tj'));
  expect(pdf).not.toContain('poi 24 ore in frigorifero');
  if (ricetta === RICETTA_TEGLIA_BIGA) {
    const mobile = new TextDecoder('latin1').decode(creaPdf(foglio, true));
    expect(mobile).toContain('(Farina · W 300–330) Tj');
  }
});

it('mantiene le misure accanto alle rispettive focacce nel PDF del Tuttofare', () => {
  const ricetta = RICETTA_TUTTOFARE;
  const risultato = calcolaPerProdotti(ricetta, [
    { id: 'pizzette', quantita: 4, pesoG: 50 },
    { id: 'focacce', quantita: 1, pesoG: 200, misura: 'diametro 24 cm' },
    { id: 'focacce-teglia', quantita: 1, pesoG: 665, misura: '30 × 50 cm' },
  ]);
  const pdf = new TextDecoder('latin1').decode(creaPdf(datiFoglioRicetta(risultato, ricetta)));
  expect(pdf).toContain('diametro 24 cm');
  expect(pdf).toContain('30 × 50 cm');
});


it('unisce numero e dimensioni delle teglie nello stesso riquadro del PDF', () => {
  for (const [numero, resa] of [[1, '1 teglia'], [2, '2 teglie']] as const) {
    const risultato = calcolaPerTeglie(RICETTA_TEGLIA_BIGA, 30, 40, numero);
    const pdf = new TextDecoder('latin1').decode(creaPdf(datiFoglioRicetta(risultato, RICETTA_TEGLIA_BIGA), true));
    expect(pdf).toContain(`(${resa} da 30 × 40 cm ·`);
    expect(pdf).toContain('(RESA) Tj');
    expect(pdf).not.toContain('(Numero di teglie) Tj');
    expect(pdf).not.toContain('(Dimensioni della teglia) Tj');
    expect(pdf).toContain('di impasto per teglia');
  }
});

it.each([false, true])('stampa tutti gli ingredienti e il totale in prima pagina (smartphone: %s)', (stretto) => {
  const misto = calcolaPerProdotti(RICETTA_TUTTOFARE, PRODOTTI_TUTTOFARE.map((prodotto) => ({
    id: prodotto.id,
    quantita: 3,
    pesoG: prodotto.pesoBaseG,
  })));
  for (const foglio of [
    datiFoglioRicetta(calcolaPerPanetti(RICETTA_CANOTTO, 3, 280), RICETTA_CANOTTO),
    datiFoglioRicetta(misto, RICETTA_TUTTOFARE),
  ]) {
    const pdf = new TextDecoder('latin1').decode(creaPdf(foglio, stretto));
    const prima = /\nstream\n([\s\S]*?)\nendstream/.exec(pdf)?.[1] ?? '';
    const titoloResa = foglio.formati ? '(Divisione per formato) Tj' : '(RESA) Tj';
    expect(prima).toContain(titoloResa);
    expect(prima).toContain('(INGREDIENTI) Tj');
    expect(prima).toContain('(Peso impasto) Tj');
    expect(prima.indexOf(titoloResa)).toBeLessThan(prima.indexOf('(INGREDIENTI) Tj'));
    expect(pdf.split(titoloResa)).toHaveLength(2);
    expect(pdf).not.toContain('(QUANTITÀ) Tj');
  }
});

it('usa tutta la riga per le misure della teglia nel PDF per smartphone', () => {
  const etichetta = 'Teglia rettangolare per focaccia (30 × 50 cm)';
  const valore = '2 × 665 g = 1.330 g';
  const pdf = new TextDecoder('latin1').decode(creaPdf({
    ...dati,
    formati: { titolo: 'Divisione per formato', voci: [{ etichetta, valore }] },
  }, true));

  expect(pdf).toContain('(Teglia rettangolare per focaccia \\(30 × 50 cm\\)) Tj');
  expect(pdf).toContain(`(${valore}) Tj`);
});

it('mostra i cinque formati della Tuttofare nel riquadro in entrambe le modalità', () => {
  const ricetta = RICETTA_TUTTOFARE;
  const prodotti = PRODOTTI_TUTTOFARE.map(({ id, pesoBaseG }) => ({
    id,
    quantita: 1,
    pesoG: pesoBaseG,
  }));

  for (const risultato of [
    calcolaPerFarina(ricetta, 1, null, undefined, null, prodotti),
    calcolaPerProdotti(ricetta, prodotti),
  ]) {
    const foglio = datiFoglioRicetta(risultato, ricetta);
    expect(foglio.sottotitolo).toBe(ricetta.descrizione);
    expect(foglio.intestazionePdf?.resa).toBeUndefined();
    expect(foglio.formati?.voci.filter(({ etichetta }) => !['Peso complessivo', 'Avanzo totale'].includes(etichetta))).toHaveLength(5);

    const pdf = new TextDecoder('latin1').decode(creaPdf(foglio));
    expect(pdf).toContain('(Divisione per formato) Tj');
    expect(pdf).not.toMatch(/\b\d+ format[oi]\b/);
  }
});

it.each([false, true])('mostra farina e idratazione prima degli ingredienti del Trancio (smartphone: %s)', (stretto) => {
  const ricetta = RICETTA_TRANCIO;
  const calcolo = calcolaPerTeglie(ricetta, 30, 40, 1);
  const pdf = new TextDecoder('latin1').decode(creaPdf(datiFoglioRicetta(calcolo, ricetta), stretto));
  const ingredienti = pdf.indexOf('(INGREDIENTI) Tj');
  for (const testo of ['W 180', '(IDRATAZIONE) Tj', '(60%) Tj']) {
    expect(pdf.indexOf(testo)).toBeGreaterThan(-1);
    expect(pdf.indexOf(testo)).toBeLessThan(ingredienti);
  }
  expect(pdf).not.toContain('(PARAMETRI DELLA RICETTA) Tj');
});

it.each([RICETTA_CANOTTO,RICETTA_TEGLIA_BIGA])('ordine inverso coerente in dosi e foglio di $nome',ricetta=>{
 const base={temperatura:13,temperaturaFrigo:4,ore:24,oreAmbienteMisto:'13',oraImpasto:'2026-11-13T20:00',oraPronta:'2026-11-14T20:00'};
 const biga={...base,frigoPrima:true};const config={...ricetta,motoreBiga:biga};
 const r=calcolaPerPanetti(config,3,280,{...opzioniIniziali(config),biga});
 const originale=calcolaPerPanetti({...ricetta,motoreBiga:base},3,280,{...opzioniIniziali(ricetta),biga:base});
 expect(r.ingredienti).toEqual(originale.ingredienti);expect(r.pianoBiga?.frigoPrima).toBe(true);
 const foglio=datiFoglioRicetta(r,config);
 expect(foglio.marcia?.map(p=>p.titolo)).toEqual(['Biga in frigorifero','Biga a temperatura ambiente']);
 expect(foglio.marcia?.map(p=>p.orario?.ora)).toEqual(['20:00','07:00']);
 expect(foglio.fasi?.[0].avviso).toContain('11 h a 4 °C in frigorifero, poi 13 h a 13 °C a temperatura ambiente');
});

it.each([RICETTA_CANOTTO,RICETTA_TEGLIA_BIGA])('mix facoltativo conservato nelle dosi e nel foglio di $nome',ricetta=>{
 const opzioni=opzioniIniziali(ricetta);
 const mixFarine=[{nome:'Molino A',quota:'60',w:'300'},{nome:'Molino B',quota:'0',w:'200'}];
 const norm=calcolaPerPanetti(ricetta,3,280,opzioni);
 const biga={...opzioni.biga!,mixFarine};
 const config={...ricetta,motoreBiga:biga};
 const r=calcolaPerPanetti(config,3,280,{...opzioni,biga});
 expect(r.ingredienti).toEqual(norm.ingredienti);expect(r.pianoBiga).toEqual(norm.pianoBiga);
 const foglio=datiFoglioRicetta(r,config);
 expect(foglio.fasi?.[0].avviso??'').not.toContain('Molino A');
 for(const [i,fase] of r.fasi.entries()){
  const farine=foglio.fasi![i].voci.filter(v=>v.tipo==='farina');
  const totale=fase.voci.filter(v=>v.tipo==='farina').reduce((s,v)=>s+v.grammi,0);
  if(totale>0 && fase.id==='biga'){expect(farine.map(v=>v.nome)).toEqual(['Molino A','Molino B']);expect(farine[0].grammi).toBeCloseTo(totale*.6,10);expect(farine[1].grammi).toBeCloseTo(totale*.4,10);}
  else if(totale>0){expect(farine.map(v=>v.nome)).toEqual(['Farina']);expect(farine[0].grammi).toBeCloseTo(totale,10);}
  expect(foglio.fasi![i].voci.reduce((s,v)=>s+v.grammi,0)).toBeCloseTo(fase.voci.reduce((s,v)=>s+v.grammi,0),10);
 }
 const faseSenzaFarina=r.fasi.find(f=>f.voci.every(v=>v.tipo!=='farina'));
 if(faseSenzaFarina)expect(faseSenzaFarina.farine).toBeUndefined();
});

 it.each([RICETTA_CANOTTO,RICETTA_TEGLIA_BIGA])('mantiene mix distinti nelle fasi e negli export di $nome', ricetta => {
   const iniziali=opzioniIniziali(ricetta);
   const biga={...iniziali.biga!,mixFarine:[{nome:'Biga A',quota:'60',w:'330'},{nome:'Biga B',quota:'0',w:'300'}],
     mixFarineRinfresco:[{nome:'Rinfresco A',quota:'25',w:'220'},{nome:'Rinfresco B',quota:'0',w:'280'}]};
   const config={...ricetta,motoreBiga:biga};
   for(const autolisi of [true,false]) {
     const opzioni={...iniziali,biga,autolisi};
     const r=calcolaPerPanetti(config,3,280,opzioni);
     const base=calcolaPerPanetti(ricetta,3,280,{...iniziali,autolisi});
     expect(r.ingredienti).toEqual(base.ingredienti);
     expect(r.pianoBiga).toEqual(base.pianoBiga);
     const foglio=datiFoglioRicetta(r,config);
     for(const [i,fase] of r.fasi.entries()) {
       const totale=fase.voci.filter(v=>v.tipo==='farina').reduce((s,v)=>s+v.grammi,0);
       if(!totale)continue;
       const dosi=foglio.fasi![i].voci.filter(v=>v.tipo==='farina');
       expect(dosi.map(v=>v.nome)).toEqual(fase.id==='biga'?['Biga A','Biga B']:['Rinfresco A','Rinfresco B']);
       expect(dosi[0].grammi).toBeCloseTo(totale*(fase.id==='biga'?.6:.25),10);
       expect(dosi.reduce((s,v)=>s+v.grammi,0)).toBeCloseTo(totale,10);
     }
   }
 });
 it('rifiuta il mix non valido del rinfresco senza usare quello della biga',()=>{
   const opzioni=opzioniIniziali(RICETTA_CANOTTO);
   const biga={...opzioni.biga!,mixFarineRinfresco:[{quota:'120',w:'300'},{quota:'0',w:'200'}]};
   expect(()=>calcolaPerPanetti(RICETTA_CANOTTO,3,280,{...opzioni,biga})).toThrow('rinfresco');
 });

it('ignora il vecchio mix del rinfresco se tutta la farina è nella biga',()=>{
 const ricetta={...RICETTA_CANOTTO,quotaFarinaBiga:1};
 const opzioni=opzioniIniziali(ricetta);
 const biga={...opzioni.biga!,mixFarineRinfresco:[{quota:'120',w:'30'},{quota:'0',w:''}]};
 const r=calcolaPerPanetti(ricetta,3,280,{...opzioni,biga});
 expect(r.fasi.filter(f=>f.id!=='biga').every(f=>!f.farine)).toBe(true);
});
