import {writeFileSync} from 'node:fs';
import {DATASET,calibrate,estimate,programFromRecord} from '../src/vecchio/lib/ricerca-biga/motore-biga-mista.mjs';
const eligible=r=>r.eligibleMain&&!['output-di-calcolatore','schema-didattico'].includes(r.outcome);
const rows=DATASET.filter(eligible), families=[...new Set(rows.map(r=>r.family))];
const results=[];
for(const family of families){
 const train=DATASET.filter(r=>r.family!==family);
 const cal=calibrate(train);
 for(const r of rows.filter(r=>r.family===family)){
   const p=estimate({freshYeastPct:1,phases:programFromRecord(r)},{records:train});
   results.push({id:r.id,family,H:r.H,prediction:p.suggestedHydrationPct,status:p.status,
     absoluteError:p.suggestedHydrationPct===null?null:Math.abs(p.suggestedHydrationPct-r.H),
     baseline:cal.median,baselineError:Math.abs(cal.median-r.H),mixed:r.phases.length>1});
 }
}
const valid=results.filter(r=>r.absoluteError!==null);
const avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const report={version:'v0.2',policy:{exclude:['S02 output-di-calcolatore','S03/S04 schema-didattico'],
 D01:'Incluso come approssimazione dichiarata: 1,0667% fresco, non convertito a 1%.',
 scope:'Differenza rispetto a idratazioni di ricette, non errore biologico o garanzia di maturazione.',
 folds:'Esclusione famiglia prima di calibrazione, dispersione e supporto; parametri/soglie fissati, nessuna selezione su questi risultati.'},
 calibration:{rows:rows.length,families:families.length,model:calibrate().ma},
 metrics:{coverage:`${valid.length}/${rows.length}`,MAE_accepted:avg(valid.map(r=>r.absoluteError)),
 baselineMAE_all:avg(results.map(r=>r.baselineError)),baselineMAE_same_accepted:avg(valid.map(r=>r.baselineError)),
 maxAcceptedError:Math.max(...valid.map(r=>r.absoluteError)),
 mixedCoverage:`${valid.filter(r=>r.mixed).length}/${results.filter(r=>r.mixed).length}`},results};
writeFileSync(new URL('../verifica-v02/valutazione-api.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({calibration:report.calibration,metrics:report.metrics},null,2));
