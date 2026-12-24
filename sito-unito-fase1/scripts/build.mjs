import { spawnSync } from 'node:child_process';

// La build ordinaria è pubblica. Sites usa esplicitamente il profilo di prova.
const target = process.argv.includes('--prova') ? 'prova' : (process.env.PIZZAMETRIA_BUILD_TARGET || 'pubblico');
if (!['prova', 'pubblico'].includes(target)) throw new Error('Profilo build non valido: usare prova o pubblico.');
function esegui(file, args) {
  const result = spawnSync(process.execPath, [file, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
// Fallisce prima di compilare se manca una configurazione password valida.
if (target === 'pubblico') esegui('scripts/accesso.mjs', ['--verifica']);
esegui('node_modules/typescript/bin/tsc', ['--noEmit']);
esegui('node_modules/vite/bin/vite.js', ['build', ...(target === 'prova' ? ['--mode', 'prova'] : [])]);
esegui(target === 'prova' ? 'scripts/prova-misto.mjs' : 'scripts/accesso.mjs', []);
esegui('scripts/verifica-edizione.mjs', target === 'prova' ? ['--prova'] : []);
esegui('scripts/precache.mjs', target === 'prova' ? ['--prova'] : []);
