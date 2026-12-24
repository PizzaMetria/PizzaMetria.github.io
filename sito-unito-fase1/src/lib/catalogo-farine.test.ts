import {describe,it,expect} from 'vitest';
import {CATALOGO_FARINE,campiDaCatalogo,cercaFarine} from './catalogo-farine';
import {leggiBlend} from './blend-farine';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {CatalogoFarine} from '../components/CatalogoFarine';
import {calcolaBigaSola} from '../vecchio/lib/biga-sola';
describe('catalogo farine documentato',()=>{
 it('ha ID univoci e fonti per ogni referenza, senza W ricavati dalle proteine',()=>{
  expect(new Set(CATALOGO_FARINE.map(f=>f.id)).size).toBe(CATALOGO_FARINE.length);
  for(const f of CATALOGO_FARINE){expect(f.fonte).toMatch(/^https:\/\//);expect(f.verificatoIl).toBe('2026-12-01');if(f.w!==null){expect(f.w).toBeGreaterThanOrEqual(f.wMin!);expect(f.w).toBeLessThanOrEqual(f.wMax!);expect(f.w).toBeGreaterThanOrEqual(100);expect(f.w).toBeLessThanOrEqual(500);}else{expect(f.wMin).toBeNull();expect(f.wMax).toBeNull();expect(campiDaCatalogo(f.id)?.w).toBe('');}}
 });
 it('usa il nominale dichiarato, e la media solo per intervalli senza nominale',()=>{
  expect(campiDaCatalogo('caputo-nuvola')?.w).toBe('280');
  expect(campiDaCatalogo('5stagioni-rinforzata')?.w).toBe('250');
  expect(campiDaCatalogo('5stagioni-superiore')?.w).toBe('330');
  expect(campiDaCatalogo('caputo-tipo1-domestica')?.w).toBe('260');
  expect(campiDaCatalogo('caputo-tipo1-professionale')?.w).toBe('280');
 });
 it('le due Lidl usano stime esplicitamente distinte',()=>{
  expect(campiDaCatalogo('lidl-belbake-lunga-12-48')?.w).toBe('280');
  expect(campiDaCatalogo('lidl-belbake-tipo00')?.w).toBe('165');
  expect(campiDaCatalogo('id-inesistente')).toBeUndefined();
 });
 it('il riempimento di nome e W conserva le quote e lascia invariata la maturazione',()=>{
  const righe=[{quota:'60',w:'',...campiDaCatalogo('caputo-nuvola')},{quota:'0',w:'',...campiDaCatalogo('5stagioni-classica')}];
  expect(leggiBlend(righe)).toMatchObject({valido:true,w:248});
  const req={farinaKg:1,temperatura:20,temperaturaFrigo:4,ore:24,tuttaInFrigo:true,lievito:'fresco' as const};
  const a=calcolaBigaSola(req),b=calcolaBigaSola({...req,mixFarine:righe});
  expect(a.piano).toEqual(b.piano);expect(a.risultato.ingredienti).toEqual(b.risultato.ingredienti);
 });
 it('raggruppa le marche e mantiene esplicito il ritorno al manuale',()=>{
  const html=renderToStaticMarkup(createElement(CatalogoFarine,{indice:0,catalogoId:'caputo-nuvola',onSelect:()=>{}}));
  expect(html).toContain('Inserimento manuale');expect(html).toContain('Caputo');expect(html).toContain('Le 5 Stagioni');expect(html).toContain('Lidl');expect(html).toContain('W dichiarato 270–290');
 });
});

it('ricerca marca e nome combinati',()=>{expect(cercaFarine('caputo nuvola')).toHaveLength(2);expect(cercaFarine('belbake tutti')[0]?.w).toBe(165);expect(cercaFarine('inesistente')).toHaveLength(0);});

it('non confonde tolleranza asimmetrica con valore nominale',()=>{
 for(const f of CATALOGO_FARINE.filter(f=>f.criterio==='nominale-produttore'))expect(f.w).toBe(Number(f.wDichiarato!.split(' ')[0]));
 expect(campiDaCatalogo('5stagioni-napoletana-verde')?.w).toBe('280');
 expect(campiDaCatalogo('5stagioni-oro')?.w).toBe('390');
});

it('esclude dalla ricerca le farine prive di W e recupera le fonti nuove',()=>{
 expect(CATALOGO_FARINE.every(f=>f.w!==null)).toBe(true);
 expect(cercaFarine('mia s')).toHaveLength(0);
 expect(campiDaCatalogo('5stagioni-semina')?.w).toBe('340');
 expect(campiDaCatalogo('5stagioni-mia-x')?.w).toBe('380');
 expect(campiDaCatalogo('5stagioni-mora')?.w).toBe('400');
 const html=renderToStaticMarkup(createElement(CatalogoFarine,{indice:0,catalogoId:'5stagioni-mia-x',onSelect:()=>{}}));
 expect(html).toContain('riportato dal rivenditore');expect(html).toContain('Marca:');
 expect(html).not.toContain('W non disponibile');
});
