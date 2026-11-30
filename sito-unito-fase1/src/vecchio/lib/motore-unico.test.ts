import {describe, it, expect} from 'vitest';
import {piano, stimaBigaMista, scegliIdratazione} from './motore-biga';
import {calcolaBigaSola} from './biga-sola';
import {calcolaPerFarina} from './calcolo';
import {RICETTA_CANOTTO, RICETTA_TEGLIA_BIGA} from '../config/ricette';
import {datiFoglioRicetta} from '../export/foglio-ricetta';

describe('v0.2: uno stimatore operativo per tutte le schermate', () => {
  it.each([[18,16,false], [18,18,false], [13,24,true]] as const)(
    'classico ed esplicito coincidono a %s °C, %s h, frigo %s', (T,h,frigo) => {
      const a = piano({temperatura:T,temperaturaFrigo:4,oreTotali:h,tuttaInFrigo:frigo});
      const b = stimaBigaMista(T,4,frigo ? 0:h,frigo ? h:0).piano;
      expect(a).toEqual(b);
    });
  it('non tronca a 24 le ore impostate in frigo', () => {
    const p = piano({temperatura:18,oreTotali:48,tuttaInFrigo:true});
    expect(p.oreFrigo).toBe(48);
    expect(p.stato).not.toBe('ok');
    expect(Number.isNaN(p.idratazione)).toBe(true);
    expect(p.consiglio).toContain('nessuna idratazione');
  });
  it('ancora continua, incluse perturbazioni di 0,0036 secondi', () => {
    for(const h of [23.999999,24,24.000001])
      expect(piano({temperatura:18,oreTotali:h,tuttaInFrigo:true}).idratazione).toBe(55);
  });
  it('ignora precedenti scelte manuali e usa il motore in acqua ed export', () => {
    const misto = stimaBigaMista(13,4,13,11).piano!;
    const r = calcolaBigaSola({farinaKg:1,temperatura:13,temperaturaFrigo:4,ore:24,
      lievito:'fresco',idratazioneScelta:'52,5'}, misto);
    expect(r.piano.propostaIdratazione).toBe(47);
    expect(r.piano.idratazione).toBe(47);
    expect(r.piano.origineIdratazione).toBe('motore');
    expect(r.risultato.acquaTotaleG).toBe(470);
    expect(r.config.idratazioneBiga).toBe(.47);
    const foglio = JSON.stringify(datiFoglioRicetta(r.risultato,r.config));
    expect(foglio).toContain('47');
  });
  it.each([RICETTA_CANOTTO,RICETTA_TEGLIA_BIGA])('vecchie scelte manuali non alterano le dosi di $nome', ricetta => {
    const r = calcolaPerFarina(ricetta,1,null,{tipoLievito:'fresco',autolisi:false,
      biga:{temperatura:13,temperaturaFrigo:4,ore:24,oreAmbienteMisto:'13',idratazioneScelta:'52'}});
    const farina=r.ingredienti.find(x=>x.chiave==='farina-biga')!.grammi;
    const acqua=r.ingredienti.find(x=>x.chiave==='acqua-biga')!.grammi;
    expect(acqua/farina).toBeCloseTo(.47,10);
    expect(r.pianoBiga?.idratazione).toBe(47);
  });
  it('invalidi e fuori supporto non diventano percentuali di ripiego', () => {
    for(const h of [-1,NaN,Infinity,0]) expect(piano({temperatura:18,oreTotali:h}).stato).not.toBe('ok');
    const p=stimaBigaMista(13,4,13,11).piano!;
    for(const H of ['70','1abc','NaN','-1']) expect(scegliIdratazione(p,H).stato).not.toBe('ok');
    expect(scegliIdratazione(p,'').idratazione).toBe(p.idratazione);
  });
});
