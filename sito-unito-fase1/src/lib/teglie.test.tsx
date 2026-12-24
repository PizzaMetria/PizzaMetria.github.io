import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {ElencoTeglie} from '../components/ElencoTeglie';
import {nuovaTeglia,leggiTeglie,MAX_TEGLIE,righeTeglieStoriche,ripristinaTeglie,vociTeglie,type RigaTeglia} from './teglie';
import {calcolaPerTeglieMultiple,calcolaPerTeglie} from '../vecchio/lib/calcolo';
import {RICETTA_TEGLIA_BIGA,RICETTA_TRANCIO,opzioniIniziali} from '../vecchio/config/ricette';
import {creaVistaRicetta} from '../vecchio/lib/vista';
import {datiFoglioRicetta} from '../vecchio/export/foglio-ricetta';
import {creaPdf} from '../export/pdf';
const righe:RigaTeglia[]=[nuovaTeglia(),{...nuovaTeglia(),latoA:'40',latoB:'35',quantita:'2'}];
describe('teglie di misure diverse',()=>{
 it.each([RICETTA_TEGLIA_BIGA,RICETTA_TRANCIO])('somma le superfici e ripartisce i pesi per $nome',ricetta=>{
  const lista=leggiTeglie(righe).valori!;
  const r=calcolaPerTeglieMultiple(ricetta,lista);
  const a=calcolaPerTeglie(ricetta,30,40,1),b=calcolaPerTeglie(ricetta,40,35,2);
  expect(r.pesoImpastoG).toBeCloseTo(a.pesoImpastoG+b.pesoImpastoG,8);
  expect(r.farinaTotaleG).toBeCloseTo(a.farinaTotaleG+b.farinaTotaleG,8);
  expect(r.teglieMultiple!.map(t=>t.pesoG)).toEqual([expect.closeTo(a.pesoImpastoG,8),expect.closeTo(b.pesoImpastoG/2,8)]);
  expect(r.teglieMultiple!.reduce((s,t)=>s+t.pesoG*t.quantita,0)).toBeCloseTo(r.pesoImpastoG,8);
  expect(r.teglie!.numeroTeglie).toBe(3);expect(r.pesoPerTegliaG).toBeNull();
  const vista=creaVistaRicetta(r,ricetta);expect(vista.ripartizione.map(v=>v.etichetta)).toEqual(['1 teglia da 30 × 40 cm','2 teglie da 40 × 35 cm']);
  const foglio=datiFoglioRicetta(r,ricetta);expect(foglio.formati?.titolo).toBe('Divisione per teglia');
  expect(foglio.formati?.voci).toEqual(vista.ripartizione);
  for(const mobile of [false,true])expect(creaPdf(foglio,mobile).length).toBeGreaterThan(1000);
 });
 it('con una sola misura conserva il calcolo e il piano originali',()=>{
  const r=calcolaPerTeglieMultiple(RICETTA_TEGLIA_BIGA,leggiTeglie([righe[1]]).valori!);
  expect(r).toEqual(calcolaPerTeglie(RICETTA_TEGLIA_BIGA,40,35,2));
 });
 it('il limite riguarda la somma, non ciascuna riga',()=>{
  expect(leggiTeglie([{...righe[0],quantita:'60'},{...righe[1],quantita:'41'}]).errore).toContain('100');
  expect(leggiTeglie([{...righe[0],quantita:'60'},{...righe[1],quantita:'40'}]).errore).toBeNull();
  expect(leggiTeglie([{...righe[0],quantita:'2000'}]).valori).toBeNull();
  expect(()=>calcolaPerTeglieMultiple(RICETTA_TRANCIO,[{...leggiTeglie([righe[0]]).valori![0],quantita:2000}])).toThrow('100');
 });
 it.each(['','0','-1','1,5','NaN','Infinity','1e3','1abc'])('rifiuta la quantità %s',quantita=>{
  expect(leggiTeglie([{...righe[0],quantita}]).valori).toBeNull();
 });
 it('non accetta liste vuote, troppo lunghe o lati mancanti',()=>{
  expect(leggiTeglie([]).valori).toBeNull();expect(leggiTeglie(Array.from({length:MAX_TEGLIE+1},nuovaTeglia)).valori).toBeNull();
  expect(leggiTeglie([{...righe[0],latoA:''}]).valori).toBeNull();
  expect(ripristinaTeglie([{...righe[0],quantita:'2000'}])).toBeUndefined();
 });
 it('migra il vecchio campo singolo e non mostra il limite finché non è superato',()=>{
  expect(righeTeglieStoriche({latoA:'40',latoB:'35',numeroTeglie:'2'})).toEqual([righe[1]]);
  const html=renderToStaticMarkup(<ElencoTeglie value={righe} onChange={()=>{}}/>);
  expect(html).toContain('Scelta rapida');expect(html).toContain('Aggiungi un’altra misura');
  expect(html).not.toContain('massimo 100');expect(html).not.toContain('Scorciatoie');
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);expect(new Set(ids).size).toBe(ids.length);
 });
 it('le farine indipendenti restano assegnate alle loro fasi',()=>{
  const opzioni=opzioniIniziali(RICETTA_TEGLIA_BIGA);
  const biga={...opzioni.biga!,mixFarine:[{nome:'Biga',quota:'100',w:'300'}],mixFarineRinfresco:[{nome:'Rinfresco',quota:'100',w:'250'}]};
  const r=calcolaPerTeglieMultiple(RICETTA_TEGLIA_BIGA,leggiTeglie(righe).valori!,{...opzioni,biga});
  expect(r.fasi.find(f=>f.id==='biga')!.farine![0].nome).toBe('Biga');
  expect(r.fasi.find(f=>f.id==='autolisi')!.farine![0].nome).toBe('Rinfresco');
 });
});

it('impagina fino a 100 misure nel PDF completo senza scartare righe',()=>{
 const righe=Array.from({length:MAX_TEGLIE},(_,i)=>({...nuovaTeglia(),latoA:String(20+i),latoB:'20'}));
 const r=calcolaPerTeglieMultiple(RICETTA_TRANCIO,leggiTeglie(righe).valori!);
 const dati=datiFoglioRicetta(r,RICETTA_TRANCIO);
 expect(dati.formati!.voci).toHaveLength(100);
 expect(dati.formati!.voci[99].etichetta).toContain('119 × 20');
 const pdf=new TextDecoder('latin1').decode(creaPdf(dati,true));
 expect(pdf).toContain('119');
 expect(Number(pdf.match(/\/Count (\d+)/)?.[1])).toBeGreaterThan(1);
});

it('respinge diametri fuori scala e distingue le soglie dai lati rettangolari',()=>{
 const t={...nuovaTeglia(),forma:'tonda' as const};
 for(const diametro of ['1','81','200'])expect(leggiTeglie([{...t,diametro}]).valori).toBeNull();
 for(const diametro of ['12','80'])expect(leggiTeglie([{...t,diametro}]).valori).not.toBeNull();
 expect(leggiTeglie([{...nuovaTeglia(),latoA:'1'}]).valori).toBeNull();
});

it('raggruppa misure equivalenti e ferma impasti oltre 100 kg',()=>{
 const r=calcolaPerTeglieMultiple(RICETTA_TEGLIA_BIGA,leggiTeglie([nuovaTeglia(),{...nuovaTeglia(),latoA:'40',latoB:'30'}]).valori!);
 expect(vociTeglie(r.teglieMultiple!)).toMatchObject([{etichetta:'2 teglie da 30 × 40 cm',valore:'710 g ciascuna'}]);
 const troppe=leggiTeglie([{...nuovaTeglia(),latoA:'200',latoB:'200',quantita:'100'}]).valori!;
 expect(()=>calcolaPerTeglieMultiple(RICETTA_TEGLIA_BIGA,troppe)).toThrow('100 kg');
});

it('il Trancio Milanese scala la teglia tonda per area e la riporta nel foglio',()=>{
  const tonda={...leggiTeglie([{...nuovaTeglia(),forma:'tonda',diametro:'32'}]).valori![0]};
  const base=calcolaPerTeglie(RICETTA_TRANCIO,30,40,1);
  const tondo=calcolaPerTeglieMultiple(RICETTA_TRANCIO,[tonda]);
  expect(tondo.farinaTotaleG).toBeCloseTo(base.farinaTotaleG*Math.PI*16**2/1200,8);
  expect(datiFoglioRicetta(tondo,RICETTA_TRANCIO).formati?.voci[0].etichetta).toContain('1 teglia tonda · diametro 32 cm');
  const combinato=calcolaPerTeglieMultiple(RICETTA_TRANCIO,[tonda,leggiTeglie([nuovaTeglia()]).valori![0]]);
  expect(combinato.pesoImpastoG).toBeCloseTo(tondo.pesoImpastoG+base.pesoImpastoG,8);
  expect(()=>calcolaPerTeglieMultiple({...RICETTA_TEGLIA_BIGA,tegliaTonda:false},[tonda])).toThrow('rettangolari');
});

it.each([RICETTA_TRANCIO,RICETTA_TEGLIA_BIGA])('calcola due rettangolari e due tonde per $nome',ricetta=>{
 const lista=leggiTeglie([
   {...nuovaTeglia(),quantita:'2'},
   {...nuovaTeglia(),forma:'tonda',diametro:'21,5',quantita:'2'},
 ]).valori!;
 const r=calcolaPerTeglieMultiple(ricetta,lista);
 const base=calcolaPerTeglie(ricetta,30,40,1);
 expect(r.pesoImpastoG).toBeCloseTo(base.pesoImpastoG*(2+2*Math.PI*10.75**2/1200),8);
 expect(datiFoglioRicetta(r,ricetta).formati?.voci.map(v=>v.etichetta)).toEqual([
   '2 teglie da 30 × 40 cm','2 teglie tonde · diametro 21,5 cm',
 ]);
});

it('stima le teglie tonde del Trancio partendo dalla farina e mostra il diametro', async () => {
  const { calcolaPerFarina } = await import('../vecchio/lib/calcolo');
  const opzioni = opzioniIniziali(RICETTA_TRANCIO);
  const diametro = 21.5;
  const r = calcolaPerFarina(RICETTA_TRANCIO, 1, null, opzioni, { diametro });
  const base = calcolaPerTeglie(RICETTA_TRANCIO, 30, 40, 1, opzioni);
  const peso = base.pesoImpastoG * Math.PI * (diametro / 2) ** 2 / 1200;
  expect(r.stimaTeglie?.pesoPerTegliaG).toBeCloseTo(peso, 8);
  expect(r.stimaTeglie?.intere).toBe(Math.floor(r.pesoImpastoG / peso));
  expect(JSON.stringify(creaVistaRicetta(r, RICETTA_TRANCIO))).toContain('Ø 21,5 cm');
});

it('riporta il W delle farine soltanto nella fase a cui appartiene nel foglio', () => {
  const ricetta = RICETTA_TEGLIA_BIGA;
  const opzioni = opzioniIniziali(ricetta);
  const biga = {
    ...opzioni.biga!,
    mixFarine: [{ nome: 'Prima', quota: '75', w: '320' }, { nome: 'Seconda', quota: '25', w: '292' }],
    mixFarineRinfresco: [{ nome: 'Rinfresco', quota: '100', w: '310' }],
  };
  const r = calcolaPerTeglie(ricetta, 30, 40, 1, { ...opzioni, biga });
  const foglio = datiFoglioRicetta(r, r.config);
  const [faseBiga, ...altre] = foglio.fasi!;
  expect(faseBiga.titoloMix).toBe('Mix di farine · W medio 313');
  expect(faseBiga.voci.find(v => v.nome === 'Seconda')?.nota).toBeUndefined();
  expect(altre.flatMap(fase => fase.voci).some(v => v.nome === 'Rinfresco · W 310')).toBe(true);
  expect(foglio.riepilogo?.[0].voci.some(v => v.etichetta === 'Farina')).toBe(false);
  expect(foglio.riepilogo?.[0].voci.some(v => v.etichetta === 'Autolisi')).toBe(false);
  for (const stretto of [false, true]) {
    const pdf = new TextDecoder('latin1').decode(creaPdf(foglio, stretto));
    expect(pdf).toContain('(Mix di farine · W medio 313) Tj');
    expect(pdf.indexOf('Mix di farine')).toBeLessThan(pdf.indexOf('(Seconda) Tj'));
    expect(pdf).toContain('W 310');
    expect(pdf).not.toContain('una farina');
  }
});
