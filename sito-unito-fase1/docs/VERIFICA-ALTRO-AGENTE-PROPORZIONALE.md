# Verifica del pacchetto dell’altro agente — 29 novembre 2026

Pacchetto esaminato: `consegna-biga-proporzionale-2026-11-29.zip`, ricevuto prima dell’aggiornamento del sito test. Estratto in una cartella isolata; nessun suo sorgente è stato sovrapposto al sito.

## Risultati riprodotti

- Installazione delle dipendenze dal lock riuscita (`npm ci`).
- TypeScript senza errori.
- **52 test su 3 file superati.**
- Tutte le tabelle rigenerate: identiche byte per byte alle tabelle consegnate.
- I blob di `motore-biga.ts`, `inerzia.ts`, `fermentazione.ts` sono identici ai blob Git dichiarati del commit `7ce46389b6bb835e9a3c137712f8a3d5a2a3a78a`.

Il comando CLI `npm run tabelle` incontra una limitazione dell’ambiente sui socket IPC di tsx. Ho eseguito lo stesso generatore con `node --import tsx scripts/genera-tabelle.ts`, senza cambiare il codice: riproduzione completata. Non è un errore dei calcoli.

## Differenza rispetto alla variante approvata dal proprietario

La consegna propone `kappa-temperatura`, cioè un moltiplicatore smoothstep della velocità storica fra 4 e 16 °C. Non è il raccordo lineare nel logaritmo del ritmo discusso e scelto per il sito.

Sul programma 13 h a 13 °C + 11 h a 4 °C, con 1 kg di farina e chiusura 25 °C:

| Variante | H |
|---|---:|
| Altro agente, nessun raccordo, senza inerzia | nessuna radice 40–60 |
| Altro agente, kappa-temperatura, senza inerzia | 43,5264% |
| Altro agente, nessun raccordo, con inerzia | 51,0396% |
| Altro agente, kappa-temperatura, con inerzia | nessuna radice 40–60 |
| Variante approvata, raccordo logaritmico, senza inerzia | **46,6806% → 47%** |

La raccomandazione dell’altro agente di mantenere l’inerzia non costituisce una verifica empirica della costante termica su una biga grezza. È una preferenza fisica motivata, ma non sostituisce la decisione successiva del proprietario di usare una semplificazione senza inerzia su entrambe le modalità.

## Problemi trovati nella sonda

1. **Ritmo non monotono rispetto alla temperatura nel raccordo candidato dell’altro agente.** Con H55, `kappa-temperatura` fornisce circa 0,0705745 h⁻¹ a 9,4 °C e 0,0593059 h⁻¹ a 14,8 °C: calo di circa il 16%. Il moltiplicatore è continuo, ma ciò non assicura una velocità crescente con T. È lo stesso tipo di raccordo già scartato nel nostro banco di prova. Il raccordo logaritmico scelto evita questo difetto nei controlli sul dominio.
2. **Radice al bordo scartata.** Impostando la durata esatta `D(40,18)`, l’indice al bordo H40 è 1 ma l’inversione restituisce H=null con motivazione «sotto 40», perché usa `>=` prima di accettare l’uguaglianza. La nuova integrazione del sito contiene un test specifico per H40 e H60.
3. **Validazione parziale del contenitore della richiesta.** Fasi o massa mancanti possono generare TypeError anziché un esito di errore strutturato. Il caso a zero ore restituisce invece indice 0 con `ok:true`: scelta di API possibile, da distinguere dal permesso di generare dosi nel sito. Sono limiti secondari di un prototipo TypeScript, non una confutazione delle tabelle.

La sonda numerica è conservata in `docs/verifica-altro-agente/sonda.json`.

## Esito

Il pacchetto è riproducibile e utile come controllo della composizione grezza e dei limiti del raccordo freddo. **Non va importato integralmente come motore operativo del sito test**, perché il suo raccordo candidato è diverso da quello scelto, presenta il calo termico descritto e non restituisce il 47% concordato.

L’aggiornamento successivo usa quindi la variante approvata senza inerzia, conservando le verifiche utili e dichiarando che il risultato è una proposta operativa, non un’idratazione ottimale garantita. Nessuna ricetta dell’altro autore viene dichiarata fisicamente impossibile.
