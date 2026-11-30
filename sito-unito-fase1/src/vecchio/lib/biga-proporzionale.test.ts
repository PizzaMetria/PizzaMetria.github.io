import {describe,expect,it} from 'vitest';
import {ritmoBiga,stimaProporzionale,durataProporzionale} from './biga-proporzionale';
import {oreDecimali} from './durata-biga';
import {stimaBigaMista,piano} from './motore-biga';
import {calcolaBigaSola} from './biga-sola';

describe('motore proporzionale senza inerzia scelto per il test',()=>{
 it('riproduce 55% freddo, 44,74% ambiente e 46,68% misto',()=>{
  expect(stimaProporzionale([{temperatura:4,ore:24}]).H).toBeCloseTo(55,8);
  expect(stimaProporzionale([{temperatura:18,ore:18}]).H).toBeCloseTo(44.73710546,7);
  expect(stimaProporzionale([{temperatura:13,ore:13},{temperatura:4,ore:11}]).H).toBeCloseTo(46.68056558,7);
  expect(stimaBigaMista(13,4,13,11).idratazione).toBe(47);
 });
 it('curva ambiente da16 invariata e raccordo continuo',()=>{
  for(const H of [40,45,50,55,60])for(const T of [16,18,22,26])expect(durataProporzionale(H,T)).toBeCloseTo(oreDecimali(H,T),10);
  for(const T of [4,16])expect(ritmoBiga(55,T-1e-6)).toBeCloseTo(ritmoBiga(55,T+1e-6),7);
 });
 it('non introduce il calo di ritmo del raccordo smoothstep scartato',()=>{
  for(const H of [40,45,50,55,60]){let last=0;for(let n=20;n<=270;n++){const r=ritmoBiga(H,n/10);expect(r).toBeGreaterThanOrEqual(last);last=r;}}
 });
 it('ordine, massa e chiusura non influenzano la proposta senza inerzia',()=>{
  const a=[{temperatura:13,ore:13},{temperatura:4,ore:11}];
  expect(stimaProporzionale(a).H).toBe(stimaProporzionale([...a].reverse()).H);
  for(const farinaKg of [.5,1,3]){
   const p=stimaBigaMista(13,4,13,11).piano!;
   const r=calcolaBigaSola({farinaKg,temperatura:13,temperaturaFrigo:4,ore:24,lievito:'fresco'},p);
   expect(r.piano.idratazione).toBe(47);expect(r.risultato.acquaTotaleG).toBeCloseTo(farinaKg*470,8);
  }
 });
 it('fasi spezzate e nulle non cambiano il calcolo',()=>{
  const a=stimaProporzionale([{temperatura:4,ore:24}]);
  const b=stimaProporzionale([{temperatura:4,ore:12},{temperatura:4,ore:12},{temperatura:0,ore:0}]);
  expect(b).toEqual(a);
 });
 it('accetta radici esattamente al bordo anziché scartarle',()=>{
  for(const H of [40,60])expect(stimaProporzionale([{temperatura:18,ore:durataProporzionale(H,18)}]).H).toBe(H);
 });
 it('continuità dell’ancora per millisecondi e nessun clamp fuori dominio',()=>{
  for(const h of [23.999999,24,24.000001])expect(stimaProporzionale([{temperatura:4,ore:h}]).H).toBeCloseTo(55,4);
  for(const h of [1,12,48])expect(stimaProporzionale([{temperatura:4,ore:h}]).H).toBeNull();
 });
 it('l’automatico dichiara il programma realmente scelto',()=>{
  const p=piano({temperatura:18,temperaturaFrigo:4,oreTotali:24});
  expect(p.oreFrigo).toBe(24);expect(p.origineFasi).toBe('automatico');expect(p.avviso).toContain('Programma automatico');
  expect(p.avviso).toContain('frigorifero');
 });
 it('non genera NaN per temperature di fasi inattive',()=>{
  const p=stimaBigaMista(18,0,18,0).piano!;
  expect(p.idratazione).toBe(45);expect(Number.isFinite(p.equivalente)).toBe(true);
 });
 it('input invalidi restano errori espliciti',()=>{
  for(const h of [NaN,Infinity,-1,0])expect(stimaProporzionale([{temperatura:4,ore:h}]).H).toBeNull();
  for(const T of [NaN,Infinity,0,28])expect(stimaProporzionale([{temperatura:T,ore:24}]).H).toBeNull();
 });
});
