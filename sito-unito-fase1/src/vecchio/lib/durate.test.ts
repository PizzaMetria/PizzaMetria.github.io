import { oreAttesa } from './durata-biga';
import {describe,it,expect} from 'vitest';
import {durataHHMM,minutiDaHHMM,minutiDaOre,testoDurata} from './durate';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {TempoAmbienteBiga} from '../components/TempoAmbienteBiga';
describe('durate al minuto',()=>{
 it('mostra frazioni di ora come ore e minuti senza deriva',()=>{
  expect(durataHHMM(minutiDaOre('6,9898888888'))).toBe('06:59');
  expect(durataHHMM(minutiDaOre(String(421/60)))).toBe('07:01');
  for(const n of [0,1,59,60,421,1440,1501])expect(minutiDaHHMM(durataHHMM(n))).toBe(n);
 });
 it('valida hh:mm e conserva anche durate oltre 24 ore',()=>{
  expect(minutiDaHHMM('30:45')).toBe(1845);
  for(const s of ['','7:','7:60','6.989888888','abc'])expect(minutiDaHHMM(s)).toBeNull();
 });
 it('riepilogo al minuto per schermata e foglio',()=>{
  expect(testoDurata(421/60)).toBe('7 h 1 min');
  expect(testoDurata(23.999999)).toBe('24 h');
  expect(testoDurata(.5)).toBe('30 min');
 });
 it('ore e minuti separati e calendario compatto',()=>{
  const html=renderToStaticMarkup(createElement(TempoAmbienteBiga,{id:'durata',inizio:'2026-11-29T08:00',fine:'2026-11-30T08:00',ore:String(421/60),onChange:()=>{}}));
  expect(html).toContain('value="7"');expect(html).toContain('value="1"');expect(html).not.toContain('id="durata-frigo"');expect(html).toContain('Tempo a temperatura ambiente');expect(html).not.toContain('(ore:minuti)');expect(html).not.toContain('ad esempio');expect(html).toContain('Diminuisci minuti');expect(html).toContain('Aumenta minuti');
  expect(html).toContain('value="2026-11-29"');expect(html).toContain('value="15:01"');expect(html).not.toContain('7.016666');
 });
});

it('mostra la durata della prima fase fredda mantenendo il confine coerente',()=>{
 const html=renderToStaticMarkup(createElement(TempoAmbienteBiga,{id:'durata',inizio:'2026-11-29T08:00',fine:'2026-11-30T08:00',ore:'13',frigoPrima:true,onChange:()=>{},onOrdineChange:()=>{}}));
 expect(html).toContain('Togli dal frigorifero');expect(html).toContain('value="19:00"');expect(html).toContain('value="11"');expect(html).toContain('Tempo in frigorifero');expect(html).not.toContain('Tempo a temperatura ambiente');expect(html).toContain('Diminuisci ore');
});

it('rifiuta orari corrotti nei vecchi dati invece di convertirli in attese',()=>{
 for(const input of ['25:00','08:75','08:00x','8:00','08:00:00']) {
  expect(oreAttesa(input,'08:00')).toBeNull();
  expect(oreAttesa('08:00',input)).toBeNull();
 }
 expect(oreAttesa('08:00','08:00')).toBe(24);
 expect(oreAttesa('20:30','08:00')).toBe(11.5);
});
