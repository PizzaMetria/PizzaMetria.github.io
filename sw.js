/*
 * SERVICE WORKER DI PIZZAMETRIA
 * -----------------------------
 * Serve a due cose: rendere il sito installabile da Chrome e lasciarlo
 * funzionare quando la rete manca. La copia è prima di tutto locale — il
 * guscio (pagina, manifest, icone) resta in cache dall'installazione, i file
 * compilati hanno un nome diverso a ogni versione e quindi si possono tenere
 * in cache senza rischiare di mostrare una versione vecchia.
 *
 * Le pagine si chiedono sempre alla rete: quando esce una versione nuova la si
 * vede subito, e se la rete non c'è si apre l'ultima copia salvata.
 *
 */

// Il build sostituisce questa riga con la versione e gli asset effettivi.
const BUILD = {"versione":"ed05a583a18924a2","sito":["./assets/biga-D0wwBrnk.webp","./assets/canotto-con-biga-D-YEUV1v.webp","./assets/impasto-tuttofare-uJ6LRq0F.webp","./assets/index-B1cZpCI5.css","./assets/index-CJXG8Uy3.js","./assets/inter-variable-Dx4kXJAl.woff2","./assets/pizza-in-teglia-wpVFdV7m.webp","./assets/playfair-display-variable-BOwq7MWX.woff2","./assets/playfair-display-variable-italic-DmbndNpe.woff2","./assets/teglia-con-biga-wsnDlbdj.webp","./assets/tinos-bold-qGf2y18O.woff2","./assets/tinos-regular-rilFpyjL.woff2","./assets/tonda-contemporanea-KS8mAA2j.webp","./assets/tonda-verace-CfGTvX-W.webp","./assets/trancio-milanese-S95BSyMz.webp"],"pdf":["./assets/PaginePdf-DXH_lZsi.js","./assets/pdf-DA3xrzEk.js","./assets/pdf.worker.min-B5Yc7dP4.mjs"]};
const CACHE = `pizzametria-${BUILD?.versione ?? 'dev'}`;
const CACHE_PDF = `${CACHE}-pdf`;
const ASSET_PDF = new Set((BUILD?.pdf ?? []).map(
  (nome) => new URL(nome, self.registration.scope).href,
));
/** Tutte le cache del progetto cominciano così: le altre non si toccano. */
const PREFISSO = 'pizzametria-';

const GUSCIO = [
  './',
  './index.html',
  './privacy.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

async function accessoValido(risposta) {
  if (!risposta?.ok || risposta.type !== 'basic') return false;
  try {
    const { impronta } = await risposta.clone().json();
    if (typeof impronta !== 'string') return false;
    const valore = impronta.trim();
    return valore === '' || /^[0-9a-f]{64}$/.test(atob(valore).replace(/^pm1:/, ''));
  } catch {
    return false;
  }
}

async function copiaAccesso(richiesta) {
  // Cerca dalla versione corrente alla più recente precedente, saltando copie
  // malformate eventualmente salvate da un vecchio worker.
  const chiavi = (await caches.keys()).filter(nome => nome.startsWith(PREFISSO) && !nome.endsWith('-pdf'));
  for (const nome of [CACHE, ...chiavi.reverse().filter(nome => nome !== CACHE)]) {
    const risposta = await (await caches.open(nome)).match(richiesta);
    if (await accessoValido(risposta)) return risposta;
  }
}

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...GUSCIO, ...(BUILD?.sito ?? [])]);

    // L'impronta della password va salvata subito: al primo avvio il sito la
    // chiede prima che il worker controlli la pagina, quindi quella copia non
    // passerebbe di qui. Senza queste righe chi installa l'app e passa in
    // modalità aereo senza ricaricare resta fuori.
    // Se il file manca l'installazione non deve fallire: il sito è aperto e
    // l'impronta arriva alla prima apertura online.
    try {
      const url = new URL('accesso.json', self.registration.scope).href;
      const risposta = await fetch(url, { cache: 'no-store' });
      if (await accessoValido(risposta)) await cache.put(url, risposta);
    } catch {
      // Nessun file di accesso da salvare.
    }

    if (!BUILD?.pdf.length) return;
    // La mancata disponibilità del PDF non impedisce l'installazione del sito.
    try {
      const cachePdf = await caches.open(CACHE_PDF);
      await cachePdf.addAll(BUILD.pdf);
    } catch {
      // Gli asset restano recuperabili alla prima apertura online.
    }
  })());
});

self.addEventListener('message', (evento) => {
  if (evento.data?.tipo === 'ATTIVA_AGGIORNAMENTO') evento.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    // Tieni la versione appena installata e una precedente per le schede
    // ancora aperte. Le generazioni più vecchie non si accumulano.
    const chiavi = await caches.keys();
    const precedenti = chiavi.filter(nome => nome.startsWith(PREFISSO) && !nome.endsWith('-pdf') && nome !== CACHE);
    const precedente = precedenti.at(-1);
    const conserva = new Set([CACHE, CACHE_PDF, precedente, precedente && `${precedente}-pdf`]);
    await Promise.all(chiavi.filter(nome => nome.startsWith(PREFISSO) && !conserva.has(nome))
      .map(nome => caches.delete(nome)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET') return;

  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return;
  // I pacchetti da scaricare non si mettono in cache.
  if (url.pathname.includes('/apk/') || url.pathname.includes('/files/')) return;

  // La password si cambia senza ricostruire il sito: il file di accesso si
  // chiede sempre alla rete, e la copia salvata serve quando la rete manca o
  // quando il server risponde con un errore (per esempio un 503 di troppo).
  // In quel caso vale l'ultima impronta buona: senza questa seconda chance un
  // errore del server chiuderebbe fuori anche chi ha già la copia in cache.
  if (url.pathname.endsWith('/accesso.json')) {
    evento.respondWith((async () => {
      let risposta;
      try {
        risposta = await fetch(richiesta, { cache: 'no-store' });
      } catch {
        // Rete assente: si prova la copia salvata.
      }
      if (await accessoValido(risposta)) {
        const copia = risposta.clone();
        evento.waitUntil(caches.open(CACHE).then((cache) => cache.put(richiesta, copia)));
        return risposta;
      }
      return (await copiaAccesso(richiesta)) ?? (risposta?.ok ? Response.error() : risposta ?? Response.error());
    })());
    return;
  }

  // Pagine: prima la rete, la copia salvata solo se la rete non risponde.
  if (richiesta.mode === 'navigate') {
    // La home e index.html sono lo stesso documento. Le altre pagine
    // conservano una chiave propria, anche quando sono aperte dal menu.
    const scope = new URL(self.registration.scope);
    const pagina = url.pathname === scope.pathname
      ? new URL('index.html', scope).href
      : url.origin + url.pathname;
    evento.respondWith(
      fetch(richiesta)
        .then(async (risposta) => {
          if (risposta.status >= 500) {
            const cache = await caches.open(CACHE);
            return (await cache.match(pagina)) ?? risposta;
          }
          // Una risposta di errore non sostituisce l’ultima copia valida.
          const html = (risposta.headers.get('content-type') ?? '').includes('text/html');
          if (risposta.ok && risposta.type === 'basic' && html) {
            const copia = risposta.clone();
            // Un host che reindirizza (per esempio /privacy.html → /privacy)
            // serve la pagina con un secondo indirizzo: si salva anche quello,
            // così il percorso finale si apre pure senza rete.
            const finale = risposta.redirected ? risposta.url : '';
            evento.waitUntil(caches.open(CACHE).then(async (cache) => {
              await cache.put(pagina, copia);
              if (finale && finale !== pagina) {
                await cache.put(finale, risposta.clone());
              }
            }));
          }
          return risposta;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (await cache.match(pagina)) ?? Response.error();
        }),
    );
    return;
  }

  // File: prima la copia locale (i nomi cambiano a ogni versione), poi la rete.
  evento.respondWith(
    caches.match(richiesta).then(
      (trovata) =>
        trovata ??
        fetch(richiesta).then((risposta) => {
          if (risposta.ok && risposta.type === 'basic') {
            const copia = risposta.clone();
            const nomeCache = ASSET_PDF.has(url.href) ? CACHE_PDF : CACHE;
            evento.waitUntil(caches.open(nomeCache).then((cache) => cache.put(richiesta, copia)));
          }
          return risposta;
        }),
    ),
  );
});
