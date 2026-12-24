// Dedicated private test edition: hosting controls access; no second app password.
import {readFile, writeFile, rm, copyFile} from 'node:fs/promises';
await writeFile(new URL('../dist/accesso.json',import.meta.url),JSON.stringify({impronta:''})+'\n');
await writeFile(new URL('../dist/versione-misto.json',import.meta.url),JSON.stringify({versione:'proporzionale-senza-inerzia-2026-12-01-catalogo',motore:'proporzionale-senza-inerzia-v1-2026-11-29',tipo:'prova-sperimentale'},null,2)+'\n');

const pagina = new URL('../dist/index.html', import.meta.url);
let html = (await readFile(pagina, 'utf8')).split('\n').filter(r => !r.includes('google-site-verification') && !r.includes('cloudflareinsights')).join('\n');
html=html.replace(/<title>[^<]*<\/title>/,'<title>PizzaMetria TEST — calcolatore di impasti</title>').replace('name="apple-mobile-web-app-title" content="PizzaMetria"','name="apple-mobile-web-app-title" content="PizzaMetria TEST"');
await writeFile(pagina, html);
const manifestURL=new URL('../dist/manifest.webmanifest',import.meta.url);
const manifest=JSON.parse(await readFile(manifestURL,'utf8'));
manifest.name='PizzaMetria TEST — calcolatore di impasti';manifest.short_name='PizzaMetria TEST';
await writeFile(manifestURL,JSON.stringify(manifest,null,2)+'\n');
for(const file of ['favicon.svg','icon-192.png','icon-512.png','icon-maskable-512.png'])await copyFile(new URL(`../test-assets/${file}`,import.meta.url),new URL(`../dist/${file}`,import.meta.url));
await writeFile(new URL('../dist/robots.txt', import.meta.url), 'User-agent: *\nDisallow: /\n');

// Nessuna sitemap pubblica nella distribuzione riservata di prova.
await rm(new URL('../dist/sitemap.xml', import.meta.url), {force:true});
