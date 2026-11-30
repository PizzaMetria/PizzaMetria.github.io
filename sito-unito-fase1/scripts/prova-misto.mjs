// Dedicated private test edition: hosting controls access; no second app password.
import {readFile, writeFile, rm} from 'node:fs/promises';
await writeFile(new URL('../dist/accesso.json',import.meta.url),JSON.stringify({impronta:''})+'\n');
await writeFile(new URL('../dist/versione-misto.json',import.meta.url),JSON.stringify({versione:'proporzionale-senza-inerzia-2026-11-30-ui3',motore:'proporzionale-senza-inerzia-v1-2026-11-29',tipo:'prova-sperimentale'},null,2)+'\n');

const pagina = new URL('../dist/index.html', import.meta.url);
const html = (await readFile(pagina, 'utf8')).split('\n').filter(r => !r.includes('google-site-verification') && !r.includes('cloudflareinsights')).join('\n');
await writeFile(pagina, html);
await writeFile(new URL('../dist/robots.txt', import.meta.url), 'User-agent: *\nDisallow: /\n');

// Nessuna sitemap pubblica nella distribuzione riservata di prova.
await rm(new URL('../dist/sitemap.xml', import.meta.url), {force:true});
