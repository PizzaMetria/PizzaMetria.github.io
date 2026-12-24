import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const prova=process.argv.includes('--prova');
const root=new URL('../dist/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.webmanifest',root),'utf8'));
const html=await readFile(new URL('index.html',root),'utf8');
const js=(await Promise.all((await readdir(new URL('assets/',root))).filter(f=>f.endsWith('.js')).map(f=>readFile(new URL(`assets/${f}`,root),'utf8')))).join('\n');
assert.equal(js.includes('Scegli dal catalogo'),prova,'Catalogo farine abilitato solo sulla prova');
assert.equal(js.includes('VERSIONE TEST'),prova,'Visibilità della fascia TEST incoerente con il profilo');
assert.equal(manifest.short_name,prova?'PizzaMetria TEST':'PizzaMetria');
assert.equal(html.includes('<title>PizzaMetria TEST'),prova);
assert.equal(html.includes('name="apple-mobile-web-app-title" content="PizzaMetria TEST"'),prova);
for(const file of ['favicon.svg','icon-192.png','icon-512.png','icon-maskable-512.png']){
 const generata=await readFile(new URL(file,root));
 const originale=await readFile(new URL(`../public/${file}`,import.meta.url));
 assert.equal(generata.equals(originale),!prova,`Icona ${file} non coerente con il profilo`);
}
console.log(`Identità ${prova?'TEST':'ufficiale'} verificata: fascia, nome, titolo e icone.`);

assert.ok(!(await readdir(root, {recursive:true})).some(nome=>/\.apk$/i.test(nome)), 'La build non deve distribuire APK');
