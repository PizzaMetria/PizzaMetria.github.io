import {describe,it,expect} from 'vitest';
import {leggiBlend,descriviBlend,dosiFarine} from './blend-farine';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {BlendFarine} from '../components/BlendFarine';
import {calcolaBigaSola} from '../vecchio/lib/biga-sola';
import {creaVistaRicetta} from '../vecchio/lib/vista';
const mix=[{nome:'Molino A',quota:'60',w:'300'},{nome:'Molino B',quota:'0',w:'200'}];
describe('blend facoltativo',()=>{
 it('calcola il resto e il W medio sulle quote effettive',()=>{
  const b=leggiBlend(mix);expect(b.valido).toBe(true);expect(b.farine.map(f=>f.quota)).toEqual([60,40]);expect(b.w).toBe(260);
  expect(descriviBlend(mix,1000)).toContain('Molino A · 60% · 600 g');
  expect(descriviBlend(mix,1000)).toContain('Molino B · 40% · 400 g');
 });
 it('nome e W assenti non bloccano, ma una quota usata senza W rende ignoto il mix',()=>{
  expect(leggiBlend([{quota:'100',w:''}])).toMatchObject({valido:true,w:null});
  expect(leggiBlend([mix[0],{...mix[1],w:''}])).toMatchObject({valido:true,w:null});
  expect(leggiBlend([{...mix[0],quota:'100'},{...mix[1],w:''}]).w).toBe(300);
 });
 it('rifiuta quote oltre 100 e W numericamente invalidi',()=>{
  for(const rows of [[{quota:'101',w:'300'},mix[1]],[{quota:'abc',w:''},mix[1]],[{quota:'100',w:'30'}]]) {
   expect(leggiBlend(rows).valido).toBe(false);expect(()=>descriviBlend(rows,1000)).toThrow();
  }
 });
 it('la biga mantiene tutte le dosi e la maturazione, e mostra i nomi nel risultato',()=>{
  const req={farinaKg:1,temperatura:20,temperaturaFrigo:4,ore:24,tuttaInFrigo:true,lievito:'fresco' as const};
  const a=calcolaBigaSola(req),b=calcolaBigaSola({...req,mixFarine:mix});
  expect(b.risultato.ingredienti).toEqual(a.risultato.ingredienti);expect(b.piano).toEqual(a.piano);
  const fase=creaVistaRicetta(b.risultato,b.config).fasi[0];expect(fase.avviso??'').not.toContain('Molino A');expect(fase.voci.slice(0,2).map(v=>v.etichetta)).toEqual(['Molino A','Molino B']);expect(fase.voci.slice(0,2).map(v=>v.valore)).toEqual(['600 g','400 g']);
 });
 it('schermo ed export possono dividere le dosi senza perdere farina',()=>{
  const b=leggiBlend(mix),d=dosiFarine(b.farine,1234.56);
  expect(d.map(f=>f.nome)).toEqual(['Molino A','Molino B']);expect(d.reduce((s,f)=>s+f.grammi,0)).toBe(1234.56);
 });
 it('presenta un pannello richiudibile con nomi liberi e nessun catalogo obbligatorio',()=>{
  const html=renderToStaticMarkup(createElement(BlendFarine,{value:mix,onChange:()=>{}}));
  expect(html).toContain('<details');expect(html).toContain('value="Molino A"');expect(html).toContain('W medio');expect(html).not.toContain('richiesto');
 });
});

it('due editor di farine non duplicano gli identificativi accessibili',()=>{
 const html=renderToStaticMarkup(createElement('div',null,
   createElement(BlendFarine,{value:mix,onChange:()=>{},titolo:'Farine della biga'}),
   createElement(BlendFarine,{value:mix,onChange:()=>{},titolo:'Farine del rinfresco'})));
 const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
 expect(new Set(ids).size).toBe(ids.length);
 expect(html).not.toContain('si applica alla farina della biga e delle eventuali fasi successive');
});
