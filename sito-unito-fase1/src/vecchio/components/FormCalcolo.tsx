import { ERRORE_PESO_TEGLIE } from '../../lib/teglie';
import { FOCACCIA_TEGLIA, righeFocacciaAggiuntive } from '../lib/misure-focaccia';
import { MAX_TEGLIE } from '../../lib/teglie';
import type { MisuraFocaccia } from '../types';
import {ElencoTeglie} from '../../components/ElencoTeglie';
import {righeTeglieStoriche,type RigaTeglia} from '../../lib/teglie';
import { leggiBlend } from '../../lib/blend-farine';
import { BlendFarine } from '../../components/BlendFarine';
import { OrarioBiga } from './OrarioBiga';
import { testoDurata } from '../lib/durate';
import { formattaNumero } from '../lib/formato';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PulsantePasso } from '../../components/Passi';
import type {
  ErroriCampi,
  ModalitaCalcolo,
  OpzioniRicetta,
  ParametriRicetta,
  RichiestaBiga,
  RicettaConfig,
  TipoLievito,
  ValoriGrezzi,
} from '../types';
import { FRIGO, oreAmbienteSuggerite, oreAttesa, piano as pianoMotore, stimaBigaMistaDaCampo } from '../lib/motore-biga';
import { cambiaOrarioBiga, completaCoppia, giornoDi, oraDi, orarioPredefinito, spostaOrarioBiga } from '../lib/orari';
import { calcolaDaFarinaTotale } from '../lib/calcolo';
import { configPersonalizzata, type ChiaveParametro } from '../config/personalizzazione';
import { leggiIntero, leggiNumeroDecimale, LIMITI } from '../lib/validazione';
import { testoMaturazione } from '../lib/vista';
import { SceltaFrigoBiga } from './SceltaFrigoBiga';
import { TempoAmbienteBiga } from './TempoAmbienteBiga';
import { CampoNumero } from './CampoNumero';
import { SelettoreModalita } from './SelettoreModalita';
import { PannelloPersonalizzazione } from './PannelloPersonalizzazione';
import { PERDITA_IMPASTO_MAX } from '../../lib/perdita-impasto';

export type GruppoValori = keyof ValoriGrezzi;
export type CambiaCampo = (
  gruppo: GruppoValori,
  campo: string,
  valore: string,
) => void;

interface Props {
  ricetta: RicettaConfig;
  modalita: ModalitaCalcolo;
  opzioni: OpzioniRicetta;
  valori: ValoriGrezzi;
  parametri: ParametriRicetta;
  personalizzata: boolean;
  errori: ErroriCampi;
  erroreGenerale: string | null;
  onCambiaModalita: (modalita: ModalitaCalcolo) => void;
  onCambiaOpzione: <K extends keyof OpzioniRicetta>(
    campo: K,
    valore: OpzioniRicetta[K],
  ) => void;
  onCambiaCampo: CambiaCampo;
  onCambiaMisureFocaccia?: (righe: MisuraFocaccia[]) => void;
  onCambiaTeglie?: (righe:RigaTeglia[])=>void;
  onCambiaParametro: (chiave: ChiaveParametro, valore: number) => void;
  onRipristinaParametri: () => void;
  onCalcola: () => void;
  navigazioneRisultato?: (bloccata: boolean) => ReactNode;
  onAvantiDosi?: () => void;
  /**
   * Nel percorso guidato il modulo si spezza in due passi: prima le dosi, poi
   * lievito, biga e percentuali. Sul desktop resta un blocco solo.
   */
  sezione?: 'dosi' | 'personalizza' | 'tutto';
}

const ETICHETTE_LIEVITO: Record<TipoLievito, string> = {
  fresco: 'Lievito fresco',
  secco: 'Lievito secco',
};

const TESTI_MODALITA: Record<ModalitaCalcolo, string> = {
  panetti:
    'Inserisci quanti panetti ti servono e quanto deve pesare ciascuno: il peso comprende tutti gli ingredienti.',
  farina:
    'Parti dalla farina che hai. Se vuoi, indica anche una resa per ottenere panetti o una stima delle teglie.',
  teglie:
    'Aggiungi le misure e la quantità di teglie che vuoi preparare: le dosi mantengono la stessa quantità di impasto per superficie.',
  prodotti:
    'Combina i formati che ti servono: indica quanti pezzi e il peso di ciascuno. La quantità zero esclude il formato, e l’impasto resta uno solo.',
};

export function FormCalcolo({
  ricetta,
  modalita,
  opzioni,
  valori,
  parametri,
  personalizzata,
  errori,
  erroreGenerale,
  onCambiaModalita,
  onCambiaOpzione,
  onCambiaCampo,
  onCambiaTeglie,
  onCambiaMisureFocaccia,
  onCambiaParametro,
  onRipristinaParametri,
  onCalcola,
  navigazioneRisultato,
  onAvantiDosi,
  sezione = 'tutto',
}: Props) {
  // Le percentuali mostrate seguono la quota di biga scelta nel pannello.
  const quotaFarinaAutolisi = Math.round(100 - parametri.percentualeBiga);
  const idratazioneAutolisi = Math.round(parametri.idratazioneAutolisi);
  const senzaFarinaRinfresco = quotaFarinaAutolisi <= 0;
  const mostraDosi = sezione !== 'personalizza';
  const mostraPersonalizzazione = sezione !== 'dosi';
  // I formati sono un elenco a fisarmonica: se ne apre uno per volta, e tutti
  // partono a zero, così si sceglie soltanto quello che serve.
  const [apertoProdotto, setApertoProdotto] = useState<string | null>(null);

  const erroriPrecedenti = useRef<ErroriCampi>({});
  useEffect(() => {
    if (!mostraDosi) {
      erroriPrecedenti.current = {};
      return;
    }
    const precedenti = erroriPrecedenti.current;
    erroriPrecedenti.current = errori;
    const chiave = Object.keys(errori).find((nome) =>
      /^(?:farinaKg|teglieMultiple|prodotti|prodotto-focacce-teglia-extra-\d+|prodotto-.+)$/.test(nome) && !precedenti[nome as keyof ErroriCampi],
    );
    if (!chiave) return;
    const extra = /^prodotto-focacce-teglia-extra-\d+$/.test(chiave);
    const formato = extra ? FOCACCIA_TEGLIA : /^prodotto-(.+?)(?:-dim-[ab])?$/.exec(chiave)?.[1];
    if (formato) setApertoProdotto(formato);
    const campo = { farinaKg: 'farina-totale', prodotti: 'errore-formati' } as Record<string, string>;
    const frame = requestAnimationFrame(() => {
      if (chiave === 'teglieMultiple') {
        const area = document.getElementById('formato-teglie');
        (area?.querySelector<HTMLElement>('[aria-invalid="true"], [data-errore-teglie]') ?? area)?.focus();
      } else {
        document.getElementById(extra ? `${chiave}-dimA` : campo[chiave] ?? (formato && !/-dim-[ab]$/.test(chiave) ? `${chiave}-errore` : chiave))?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [errori, mostraDosi]);

  // Il motore della biga: l'idratazione della biga non è più una percentuale
  // fissa, la ricava dall'attesa e dalle due temperature.
  const richiestaBiga = ricetta.motoreBiga
    ? (opzioni.biga ?? ricetta.motoreBiga)
    : null;
  // L'attesa nascе dagli orari, come nel calcolatore della sola biga: le ore
  // restano solo come ripiego per gli stati salvati senza orari.
  // Giorno e ora dei due istanti: un vecchio stato salvato con il solo orario
  // prende il giorno da oggi, così datetime-local lo può mostrare.
  const { inizio: inizioBiga, fine: fineBiga } = completaCoppia(
    richiestaBiga?.oraImpasto ?? orarioPredefinito(0),
    richiestaBiga?.oraPronta ?? orarioPredefinito(1),
  );
  const oreDagliOrari = richiestaBiga ? oreAttesa(inizioBiga, fineBiga) : null;
  const oreBiga = richiestaBiga ? (oreDagliOrari ?? richiestaBiga.ore) : 0;

  // Il giorno in cui la biga è pronta: «martedì 5 novembre alle 08:00».
  const giornoPronta = giornoDi(fineBiga);
  const oraPronta = oraDi(fineBiga);

  const oreMiste = richiestaBiga?.oreAmbienteMisto;
  const misto = oreMiste !== undefined;
  const stimaMista = richiestaBiga && misto && oreDagliOrari !== null
    ? stimaBigaMistaDaCampo(richiestaBiga.temperatura, richiestaBiga.temperaturaFrigo, oreBiga, oreMiste)
    : null;
  const pianoBase = stimaMista?.piano ?? (richiestaBiga
    ? pianoMotore({
        temperatura: richiestaBiga.temperatura,
        temperaturaFrigo: richiestaBiga.temperaturaFrigo,
        oreTotali: oreBiga,
        tuttaInFrigo: richiestaBiga.tuttaInFrigo,
      })
    : null);
  const pianoBiga = pianoBase;

  const attivaFrigoBiga = () => {
    const oraPronta = spostaOrarioBiga(inizioBiga, FRIGO.massimoOre);
    if (oraPronta) cambiaBiga({ tuttaInFrigo: true, oreAmbienteMisto: undefined, oraPronta, ore: FRIGO.massimoOre });
  };

  const cambiaBiga = (modifica: Partial<RichiestaBiga>) => {
    if (!richiestaBiga) return;
    onCambiaOpzione('biga', { ...richiestaBiga, ...modifica });
  };

  /** Spostare un orario ricalcola subito l'attesa del motore. */
  const cambiaOrario = (
    campo: 'oraImpasto' | 'oraPronta',
    valore: string,
  ) => {
    if (!richiestaBiga) return;
    onCambiaOpzione('biga', cambiaOrarioBiga(richiestaBiga, campo, valore));
  };

  const leggìNumero = (testo: string, difetto: number) => {
    const numero = Number.parseFloat(testo.replace(',', '.'));
    return Number.isFinite(numero) ? numero : difetto;
  };
  const testoNumero = (valore: number) => String(valore).replace('.', ',');

  const formattatoreGrammi = new Intl.NumberFormat('it-IT', {
    useGrouping: true,
    maximumFractionDigits: 0,
  });

  /** Subtotale e totale del calcolatore misto, solo con numeri validi. */
  const extraFocacce = righeFocacciaAggiuntive(ricetta,valori.prodotti);
  const righeProdotti = (ricetta.prodotti ?? []).map((prodotto) => {
    const riga = valori.prodotti?.[prodotto.id];
    const quantita = leggiIntero(riga?.quantita ?? '') ?? 0;
    const peso = leggiNumeroDecimale(riga?.peso ?? String(prodotto.pesoBaseG)) ?? 0;
    const valida = Number.isFinite(quantita) && Number.isFinite(peso);
    const extra = prodotto.id === FOCACCIA_TEGLIA ? extraFocacce : [];
    const quantitaExtra = extra.reduce((s,r)=>s+Math.max(0,leggiIntero(r.quantita) ?? 0),0);
    const subtotaleExtra = extra.reduce((s,r)=>s+Math.max(0,leggiIntero(r.quantita) ?? 0)*(leggiNumeroDecimale(r.peso) ?? 0),0);
    const subtotale = (valida ? Math.max(0, quantita) * Math.max(0, peso) : 0) + subtotaleExtra;
    return { prodotto, riga, subtotale, peso, quantita, quantitaTotale:quantita+quantitaExtra };

  });
  const pesoComplessivo = righeProdotti.reduce(
    (totale, riga) => totale + riga.subtotale,
    0,
  );

  const bigaNonValida = pianoBiga !== null && (oreDagliOrari === null || (pianoBiga.stato !== 'ok' || (misto && !stimaMista?.piano)));

  /*
   * Quando la biga non si può pianificare il tasto si spegne. Senza una ragione
   * scritta sembra che il calcolatore sia rotto: qui il motivo, e cosa cambiare.
   */
  const motivoBiga = !bigaNonValida
    ? null
    : oreDagliOrari === null
      ? 'La biga non può essere pronta prima di essere preparata: sposta avanti il giorno o l’ora di fine.'
      : misto && (oreMiste ?? '').trim() === ''
        ? `Scegli quante ore lasciare a temperatura ambiente: con ${testoDurata(oreBiga)} in tutto il motore non propone una ripartizione da solo. Scrivi le ore, oppure scegli un altro programma.`
        : misto && !stimaMista?.piano
          ? stimaMista && 'errore' in stimaMista
            ? stimaMista.errore
            : 'Con questa temperatura e queste ore il motore non trova una maturazione valida: abbassa la temperatura ambiente o scegli «24 ore in frigo».'
          : pianoBiga?.stato === 'oltre-modello'
            ? pianoBiga.consiglio ?? 'Programma fuori dal campo di calcolo.'
            : pianoBiga?.stato === 'troppo-corto'
              ? 'Le ore a disposizione sono poche per una biga: parti prima oppure allunga l’attesa.'
              : pianoBiga?.stato === 'troppo-lungo'
                ? 'Le ore a disposizione sono troppe per una biga: accorcia l’attesa oppure mettila in frigo.'
                : 'La biga non si può pianificare con questi valori: controlla orari e temperature.';

  const configurazione = mostraPersonalizzazione ? (
    <div
      role="group"
      aria-labelledby="configurazione-titolo"
      className="mt-4 rounded-xl border border-bordo/70 bg-crema-scuro/40 p-2 sm:p-3.5"
    >
      <p
        id="configurazione-titolo"
        className="font-serif text-sm font-bold text-inchiostro"
      >
        Configurazione della ricetta
      </p>
      <p className="mt-1 text-xs leading-relaxed text-inchiostro-tenue">
        Il lievito fresco è l’impostazione predefinita; le dosi si adeguano
        al tipo di lievito scelto.
      </p>

      <div className="mt-3">
        <p
          id="tipo-lievito-titolo"
          className="text-xs font-semibold tracking-wide text-inchiostro-tenue uppercase"
        >
          Tipo di lievito
        </p>
        <div
          role="radiogroup"
          aria-labelledby="tipo-lievito-titolo"
          className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-bordo/80 bg-crema-scuro p-1.5"
        >
          {(['fresco', 'secco'] as const).map((tipo) => {
            const selezionato = opzioni.tipoLievito === tipo;

            return (
              <label key={tipo} className="min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name="tipo-lievito"
                  value={tipo}
                  checked={selezionato}
                  onChange={() => onCambiaOpzione('tipoLievito', tipo)}
                  className="peer sr-only"
                />
                <span className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 py-2 text-center text-xs font-semibold text-inchiostro-tenue transition-all peer-checked:border-terracotta/50 peer-checked:bg-terracotta/15 peer-checked:text-oro-chiaro peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-terracotta">
                  <span
                    aria-hidden="true"
                    className={selezionato ? 'visible' : 'invisible'}
                  >
                    ✓
                  </span>
                  <span className="min-w-0">{ETICHETTE_LIEVITO[tipo]}</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="mt-3">
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-bordo bg-crema-scuro/60 px-2.5 py-2.5">
          <input
            type="checkbox"
            checked={opzioni.perdita?.attiva ?? false}
            onChange={(evento) =>
              onCambiaOpzione('perdita', {
                attiva: evento.target.checked,
                percentuale: opzioni.perdita?.percentuale ?? 1,
              })
            }
            className="mt-0.5 h-4 w-4 shrink-0 accent-terracotta"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-inchiostro">
              Compensa la perdita di impasto
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-inchiostro-tenue">
              L’impasto che resta in ciotola si aggiunge, così panetti e
              teglie pesano quanto chiesto. Di solito 1%.
            </span>
          </span>
        </label>
        {opzioni.perdita?.attiva ? (
          <div className="mt-2">
            <CampoNumero
              id="perdita-impasto"
              label="Perdita"
              unit="%"
              value={String(opzioni.perdita?.percentuale ?? 1).replace('.', ',')}
              onChange={(valore) => {
                const numero = Number.parseFloat(valore.replace(',', '.'));
                onCambiaOpzione('perdita', {
                  attiva: true,
                  percentuale: Number.isFinite(numero)
                    ? Math.min(PERDITA_IMPASTO_MAX, Math.max(0, numero))
                    : (opzioni.perdita?.percentuale ?? 1),
                });
              }}
              inputMode="decimal"
              incremento={0.1}
              minimo={0}
              massimo={PERDITA_IMPASTO_MAX}
              decimali={1}
              hint={`Da 0 a ${PERDITA_IMPASTO_MAX}%, di solito 1%`}
            />
          </div>
        ) : null}
      </div>

      {ricetta.famiglia !== 'diretto' && senzaFarinaRinfresco ? (
        <div className="mt-3 rounded-xl border border-bordo bg-crema-scuro/60 px-2.5 py-2.5">
          <p className="text-sm font-semibold text-inchiostro">Autolisi</p>
          <p className="mt-0.5 text-xs leading-relaxed text-inchiostro-tenue">
            Tutta la farina è nella biga: non resta farina per l’autolisi.
          </p>
        </div>
      ) : ricetta.autolisiOpzionale ? (
        <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-bordo bg-crema-scuro/60 px-2.5 py-2.5 transition-colors hover:border-terracotta/40">
          <input
            type="checkbox"
            checked={opzioni.autolisi}
            onChange={(evento) =>
              onCambiaOpzione('autolisi', evento.target.checked)
            }
            className="mt-0.5 h-4 w-4 shrink-0 accent-terracotta"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-inchiostro">
              Autolisi
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-inchiostro-tenue">
              Facoltativa: la farina del rinfresco riposa con una parte
              dell’acqua prima dell’impastamento finale. Il calcolatore
              ripartisce l’acqua totale tra biga, autolisi e impasto finale.
            </span>
          </span>
        </label>
      ) : ricetta.famiglia === 'biga-autolisi' ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-bordo bg-crema-scuro/60 px-2.5 py-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[4px] bg-terracotta text-[10px] leading-none font-bold text-su-oro"
          >
            ✓
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-semibold text-inchiostro">
                Autolisi
              </span>
              <span className="rounded-full border border-terracotta/30 bg-oro-velo px-2 py-0.5 text-[10px] font-semibold tracking-wide text-oro-chiaro uppercase">
                Inclusa
              </span>
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-inchiostro-tenue">
              Fa parte della ricetta e non si disattiva: il{' '}
              {quotaFarinaAutolisi}% della farina riposa con il{' '}
              {idratazioneAutolisi}% della sua acqua la sera prima
              dell’impastamento finale. L’acqua è già compresa nel totale.
            </span>
          </span>
        </div>
      ) : null}

      {richiestaBiga && pianoBiga ? (
        <div className="mt-3 rounded-xl border border-bordo bg-crema-scuro/60 px-2.5 py-2.5">
          <p className="text-sm font-semibold text-inchiostro">
            Maturazione della biga
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-inchiostro-tenue">
            L’idratazione della biga dipende dall’attesa e dalle temperature impostate.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
            <label className="block">
              <span className="block text-xs font-semibold text-inchiostro-tenue">
                Quando la prepari?
              </span>
              <OrarioBiga label="Quando la prepari?" value={inizioBiga} onChange={valore=>cambiaOrario('oraImpasto',valore)}/>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-inchiostro-tenue">
                Quando ti serve la biga?
              </span>
              <OrarioBiga label="Quando ti serve la biga?" value={fineBiga} onChange={valore=>cambiaOrario('oraPronta',valore)}/>
            </label>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
            <CampoNumero
              id="biga-temperatura"
              label="Ambiente"
              unit="°C"
              value={testoNumero(richiestaBiga.temperatura)}
              onChange={(valore) =>
                cambiaBiga({
                  temperatura: leggìNumero(valore, richiestaBiga.temperatura),
                })
              }
              inputMode="decimal"
              incremento={1}
              minimo={LIMITI.temperaturaBiga.min}
              massimo={LIMITI.temperaturaBiga.max}
              hint={`Da ${LIMITI.temperaturaBiga.min} a ${LIMITI.temperaturaBiga.max} °C`}
              decimali={1}
            />
            <CampoNumero
              id="biga-frigo"
              label="Frigorifero"
              unit="°C"
              value={testoNumero(richiestaBiga.temperaturaFrigo)}
              onChange={(valore) =>
                cambiaBiga({
                  temperaturaFrigo: leggìNumero(
                    valore,
                    richiestaBiga.temperaturaFrigo,
                  ),
                })
              }
              inputMode="decimal"
              incremento={1}
              minimo={LIMITI.frigoBiga.min}
              massimo={LIMITI.frigoBiga.max}
              hint={`Da ${LIMITI.frigoBiga.min} a ${LIMITI.frigoBiga.max} °C`}
              decimali={0}
            />
          </div>

          <BlendFarine titolo="Farine della biga" value={richiestaBiga.mixFarine} onChange={mixFarine=>cambiaBiga({mixFarine})}
            descrizione="Scegli una farina sola oppure un mix per la biga. Nome e W sono facoltativi."/>
          {!senzaFarinaRinfresco ? <BlendFarine titolo="Farine del rinfresco" value={richiestaBiga.mixFarineRinfresco}
            onChange={mixFarineRinfresco=>cambiaBiga({mixFarineRinfresco})}
            descrizione="Parti da una sola farina, indipendente dalla biga. Puoi scegliere un mix diverso: queste farine si usano anche nell’autolisi, se attiva."/> : null}
          <SceltaFrigoBiga
            piano={pianoBiga}
            dateValide={oreDagliOrari !== null}
            inizioValido={Boolean(spostaOrarioBiga(inizioBiga, 0))}
            scelta={richiestaBiga.tuttaInFrigo}
            misto={{ attivo: misto, onSeleziona: () => {
              if (misto) return;
              const centro = oreDagliOrari === null ? null
                : oreAmbienteSuggerite(richiestaBiga.temperatura, richiestaBiga.temperaturaFrigo, oreDagliOrari);
              cambiaBiga({ oreAmbienteMisto: centro === null ? '' : formattaNumero(centro, 2) });
            } }}
            onAutomatico={() => cambiaBiga({ tuttaInFrigo: undefined, oreAmbienteMisto: undefined })}
            onAttiva={attivaFrigoBiga}
            onDisattiva={() => cambiaBiga({ tuttaInFrigo: false, oreAmbienteMisto: undefined })}
          />

          {misto ? (
            <div className="mt-3">
              <TempoAmbienteBiga
                id="ricetta-ore-ambiente-biga"
                inizio={inizioBiga}
                fine={fineBiga}
                ore={oreMiste ?? ''}
                onChange={(valore) => cambiaBiga({ oreAmbienteMisto: valore })}
                frigoPrima={richiestaBiga?.frigoPrima} onOrdineChange={(frigoPrima)=>cambiaBiga({frigoPrima})}
              />
              {stimaMista?.piano ? (
                <p className="mt-2 text-xs">
                  {richiestaBiga?.frigoPrima?'Togli dal frigorifero':'Metti in frigorifero'} {giornoDi(spostaOrarioBiga(inizioBiga, richiestaBiga?.frigoPrima?stimaMista.piano.oreFrigo:stimaMista.piano.oreAmbiente))}
                  {' alle '}{oraDi(spostaOrarioBiga(inizioBiga, richiestaBiga?.frigoPrima?stimaMista.piano.oreFrigo:stimaMista.piano.oreAmbiente))}.
                </p>
              ) : stimaMista ? <p role="status" className="mt-2 text-xs text-errore">{stimaMista.errore}</p> : null}
            </div>
          ) : null}
          {oreDagliOrari === null ? (
            <p
              role="alert"
              className="mt-2.5 rounded-lg border border-errore/40 bg-errore/10 px-2.5 py-2 text-xs leading-relaxed font-semibold text-errore"
            >
              La biga non può essere pronta prima di essere preparata: sposta
              avanti il giorno o l’ora di fine.
            </p>
          ) : !bigaNonValida ? (
            <p className="mt-2.5 text-xs leading-relaxed text-inchiostro">
              Attesa:{' '}
              <strong>{testoDurata(oreBiga)}</strong>
              {giornoPronta && oraPronta
                ? `, biga pronta ${giornoPronta} alle ${oraPronta}`
                : ''}
              . Biga al <strong>{pianoBiga.idratazione}%</strong> di
              idratazione, matura{' '}
              <strong>{testoMaturazione(pianoBiga)}</strong>.
            </p>
          ) : null}

          {pianoBiga.avviso && !bigaNonValida ? (
            <p className="mt-2 text-xs text-inchiostro-tenue">{pianoBiga.avviso}</p>
          ) : null}

          {pianoBiga.consiglio ? (
            <p className="mt-2 rounded-lg border border-terracotta/40 bg-terracotta/10 px-2.5 py-2 text-xs leading-relaxed text-inchiostro">
              {pianoBiga.consiglio}
            </p>
          ) : null}

        </div>
      ) : null}
    </div>
  ) : null;

  const mixNonValido = Boolean(richiestaBiga && (
    (richiestaBiga.mixFarine && !leggiBlend(richiestaBiga.mixFarine).valido) ||
    (!senzaFarinaRinfresco && richiestaBiga.mixFarineRinfresco && !leggiBlend(richiestaBiga.mixFarineRinfresco).valido)
  ));
  const farinaKg = leggiNumeroDecimale(valori.farina.farinaKg);
  const bilancio = mostraDosi && modalita === 'farina' && ricetta.prodotti &&
    farinaKg !== null && farinaKg > 0 && farinaKg <= LIMITI.maxFarinaKg
    ? calcolaDaFarinaTotale(configPersonalizzata(ricetta, parametri, opzioni), farinaKg * 1000, opzioni)
    : null;
  const differenzaG = (bilancio?.pesoImpastoG ?? 0) - pesoComplessivo;
  const sceltaProdotti = (
    <div className="mt-4 grid gap-3">
      {bilancio ? (
        <div role="status" className="rounded-xl border border-bordo/70 bg-crema-scuro/40 px-3 py-2.5 text-sm">
          {differenzaG < -1e-7
            ? `Farina mancante: ${formattatoreGrammi.format(Math.ceil(-differenzaG / bilancio.fattorePeso))} g`
            : `Farina ancora da assegnare: ${formattatoreGrammi.format(Math.floor(Math.max(0, differenzaG) / bilancio.fattorePeso + 1e-7))} g`}
          <span className="mt-1 block text-xs text-inchiostro-tenue">
            {formattatoreGrammi.format(pesoComplessivo)} g di impasto assegnati su {formattatoreGrammi.format(bilancio.pesoImpastoG)} g
          </span>
        </div>
      ) : null}

      {errori.prodotti ? (
        <p
          id="errore-formati"
          tabIndex={-1}
          role="alert"
          className="rounded-xl border border-errore/40 bg-errore/10 px-3 py-2 text-sm font-medium text-errore"
        >
          {errori.prodotti}
        </p>
      ) : null}

      {righeProdotti.map(({ prodotto, riga, subtotale, peso, quantita, quantitaTotale }) => {
        const dimensione = prodotto.dimensione;
        const aggiungibili = bilancio && peso > 0
          ? Math.max(0, Math.min((prodotto.id === FOCACCIA_TEGLIA ? MAX_TEGLIE : LIMITI.maxPezzi) - quantitaTotale, Math.floor((differenzaG + 1e-7) / peso)))
          : null;
        const dimensioneScelta = dimensione
          ? dimensione.tipo === 'stampo'
            ? `${riga?.dimA ?? dimensione.baseA} × ${riga?.dimB ?? dimensione.baseB ?? 1} ${dimensione.unita}`
            : `Ø ${riga?.dimA ?? dimensione.baseA} ${dimensione.unita}`
          : prodotto.nota;
        const riferimentoDimensione = dimensione
          ? dimensione.tipo === 'stampo'
            ? `${dimensione.baseA} × ${dimensione.baseB ?? 1} cm corrispondono a ${formattatoreGrammi.format(dimensione.pesoBaseG)} g`
            : `${dimensione.baseA} cm corrispondono a ${formattatoreGrammi.format(dimensione.pesoBaseG)} g`
          : '';

        return (
          <div
            key={prodotto.id}
            className="rounded-xl border border-bordo/70 bg-crema-scuro/40 p-3.5 sm:p-4"
          >
            <button
              type="button"
              aria-expanded={apertoProdotto === prodotto.id}
              aria-controls={`prodotto-${prodotto.id}-dettagli`}
              onClick={() =>
                setApertoProdotto(
                  apertoProdotto === prodotto.id ? null : prodotto.id,
                )
              }
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span className="min-w-0">
                <span className="block font-serif text-base leading-tight font-bold text-inchiostro">
                  {prodotto.id === 'bauletti' ? 'Pane in cassetta' : prodotto.nome}
                </span>
                <span className="mt-0.5 block text-[11px] text-inchiostro-tenue">
                  {dimensioneScelta}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-right text-[11px] leading-tight text-inchiostro-tenue tabular-nums">
                  <span className="block font-semibold text-inchiostro">
                    {quantitaTotale} pz.
                  </span>
                  {formattatoreGrammi.format(subtotale)} g
                  {aggiungibili !== null ? (
                    <span className="block">{aggiungibili > 0 ? `Puoi aggiungerne ${aggiungibili}` : "Non puoi aggiungerne altri"}</span>
                  ) : null}
                </span>
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`h-3.5 w-3.5 shrink-0 text-inchiostro-tenue transition-transform duration-200 motion-reduce:transition-none ${
                    apertoProdotto === prodotto.id ? 'rotate-90' : ''
                  }`}
                >
                  <path d="M4 2l4 4-4 4" />
                </svg>
              </span>
            </button>

            {apertoProdotto === prodotto.id ? (
              <div id={`prodotto-${prodotto.id}-dettagli`}>
            {/* Su smartphone i due campi stanno uno sotto l'altro: con i
                tasti − e + affiancati il valore resterebbe illeggibile. */}
            <div className="mt-3 grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
              <CampoNumero
                id={`prodotto-${prodotto.id}-quantita`}
                label="Pezzi"
                centrato
                value={riga?.quantita ?? '0'}
                onChange={(valore) =>
                  onCambiaCampo(
                    'prodotti',
                    `${prodotto.id}:quantita`,
                    valore,
                  )
                }
                inputMode="numeric"
                incremento={1}
                minimo={0}
                massimo={aggiungibili === null ? LIMITI.maxPezzi : Math.min(LIMITI.maxPezzi, quantita + aggiungibili)}
                decimali={0}
              />
              <CampoNumero
                id={`prodotto-${prodotto.id}-peso`}
                label="Peso per pezzo"
                unit="g"
                centrato
                value={riga?.peso ?? String(prodotto.pesoBaseG)}
                onChange={(valore) =>
                  onCambiaCampo('prodotti', `${prodotto.id}:peso`, valore)
                }
                inputMode="decimal"
                incremento={5}
                minimo={5}
                massimo={LIMITI.maxPesoPanettoG}
              />
            </div>

            {dimensione ? (
              <div className="mx-auto mt-3.5 w-full max-w-[320px] rounded-xl border border-bordo/60 bg-carta/60 px-3 py-3">
                {dimensione.tipo === 'stampo' ? (
                  <>
                    <p className="text-center text-[11px] font-semibold tracking-wide text-inchiostro-tenue uppercase">
                      {dimensione.etichetta}
                    </p>
                    {/* I due lati restano impilati: affiancati, i tasti
                        lascerebbero al campo una larghezza inutilizzabile. */}
                    <div className="mt-2 grid grid-cols-1 gap-3">
                      <CampoNumero
                        id={`prodotto-${prodotto.id}-dim-a`}
                        error={errori[`prodotto-${prodotto.id}-dim-a`]}
                        label="Lato A"
                        unit={dimensione.unita}
                        centrato
                        value={
                          riga?.dimA ?? String(dimensione.baseA)
                        }
                        onChange={(valore) =>
                          onCambiaCampo(
                            'prodotti',
                            `${prodotto.id}:dimA`,
                            valore,
                          )
                        }
                        inputMode="decimal"
                        incremento={dimensione.incremento}
                        minimo={dimensione.min}
                        massimo={dimensione.max}
                        decimali={1}
                      />
                      <CampoNumero
                        id={`prodotto-${prodotto.id}-dim-b`}
                        error={errori[`prodotto-${prodotto.id}-dim-b`]}
                        label="Lato B"
                        unit={dimensione.unita}
                        centrato
                        value={
                          riga?.dimB ?? String(dimensione.baseB ?? 1)
                        }
                        onChange={(valore) =>
                          onCambiaCampo(
                            'prodotti',
                            `${prodotto.id}:dimB`,
                            valore,
                          )
                        }
                        inputMode="decimal"
                        incremento={dimensione.incremento}
                        minimo={dimensione.min}
                        massimo={dimensione.max}
                        decimali={1}
                      />
                    </div>
                  </>
                ) : (
                  <CampoNumero
                    id={`prodotto-${prodotto.id}-dim-a`}
                    error={errori[`prodotto-${prodotto.id}-dim-a`]}
                    label={dimensione.etichetta}
                    unit={dimensione.unita}
                    centrato
                    value={riga?.dimA ?? String(dimensione.baseA)}
                    onChange={(valore) =>
                      onCambiaCampo(
                        'prodotti',
                        `${prodotto.id}:dimA`,
                        valore,
                      )
                    }
                    inputMode="decimal"
                    incremento={dimensione.incremento}
                    minimo={dimensione.min}
                    massimo={dimensione.max}
                    decimali={1}
                  />
                )}
                <p className="mt-2 text-center text-[11px] leading-relaxed text-inchiostro-tenue">
                  Il peso si ricalcola dalla superficie ({riferimentoDimensione}) e resta modificabile a mano.
                </p>
              </div>
            ) : null}

            {prodotto.id === FOCACCIA_TEGLIA && dimensione && onCambiaMisureFocaccia ? (
              <div className="mt-4 space-y-3">
                {extraFocacce.map((extra,i)=>{
                  const modifica=(campo:keyof MisuraFocaccia,valore:string)=>onCambiaMisureFocaccia(
                    (riga?.altreMisure ?? []).map((r,j)=>i===j?{...r,[campo]:valore}:r),
                  );
                  return <fieldset key={extra.id} className="space-y-3 rounded-xl border border-bordo/60 bg-carta/60 p-3">
                    <legend className="px-1 text-sm font-semibold">Misura {i+2}</legend>
                    {(['quantita','dimA','dimB'] as const).map((campo,j)=><CampoNumero
                      key={campo} id={`prodotto-${extra.id}-${campo}`}
                      label={['Pezzi','Lato A','Lato B'][j]} unit={j===0?undefined:'cm'}
                      value={extra[campo]} onChange={v=>modifica(campo,v)} inputMode={j===0?'numeric':'decimal'}
                      incremento={1} minimo={j===0?0:dimensione.min} massimo={j===0?MAX_TEGLIE:dimensione.max}
                      decimali={j===0?0:1}/>)}
                    {errori[`prodotto-${extra.id}`] ? <p role="alert" className="text-sm text-errore">{errori[`prodotto-${extra.id}`]}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm">{extra.peso ? `${extra.peso} g per focaccia` : 'Controlla le dimensioni della teglia.'}</span>
                      <button type="button" className="rounded-lg border border-bordo px-3 py-2 text-sm text-errore"
                        aria-label={`Elimina misura ${i+2}`} onClick={()=>onCambiaMisureFocaccia((riga?.altreMisure ?? []).filter((_,j)=>i!==j))}>Elimina</button>
                    </div>
                  </fieldset>;
                })}
                <button type="button" className="rounded-lg border border-bordo bg-carta px-3 py-2 text-sm font-semibold"
                  disabled={extraFocacce.length >= MAX_TEGLIE || quantitaTotale >= MAX_TEGLIE}
                  onClick={()=>onCambiaMisureFocaccia([...(riga?.altreMisure ?? []),{quantita:'1',dimA:'40',dimB:'35'}])}>
                  Aggiungi un’altra misura
                </button>
              </div>
            ) : null}

            {errori[`prodotto-${prodotto.id}`] ? (
              <p id={`prodotto-${prodotto.id}-errore`} tabIndex={-1} role="alert" className="mt-2 text-xs font-medium text-errore">
                {errori[`prodotto-${prodotto.id}`]}
              </p>
            ) : null}

            <p className="mt-2.5 text-right text-[11px] font-semibold text-inchiostro-tenue tabular-nums">
              Subtotale:{' '}
              {formattatoreGrammi.format(subtotale)} g
            </p>
              </div>
            ) : null}
          </div>
        );
      })}

      {!bilancio && modalita === 'prodotti' ? (
      <p className="flex items-baseline justify-between gap-2 rounded-xl border border-terracotta/25 bg-oro-velo px-3 py-2.5">
        <span className="text-xs font-semibold text-inchiostro">
          Peso complessivo
        </span>
        <span className="font-serif text-base font-bold tabular-nums text-oro-chiaro">
          {formattatoreGrammi.format(pesoComplessivo)} g
        </span>
      </p>
      ) : null}
    </div>
  );

  return (
    <>
    <form
      id="calcolatore"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (sezione === 'dosi') onAvantiDosi?.();
        else if (!bigaNonValida) onCalcola();
      }}
      className="rounded-2xl border border-bordo/80 bg-carta/70 p-3 shadow-xl shadow-ombra/20 sm:p-5"
    >
      <h2 className="font-serif text-xl font-bold tracking-tight text-inchiostro">
        {sezione === 'dosi'
          ? 'Scegli le dosi'
          : sezione === 'personalizza'
            ? 'Personalizza la ricetta'
            : 'Calcola il tuo impasto'}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-inchiostro-tenue">
        {sezione === 'personalizza'
          ? 'Qui puoi regolare lievito, tempi e percentuali della ricetta.'
          : modalita === 'farina' && ricetta.prodotti
            ? 'Indica la farina disponibile, poi scegli i formati da preparare.'
            : TESTI_MODALITA[modalita]}
      </p>

      {mostraDosi ? (
        <div className="mt-4">
          <SelettoreModalita
            modalita={modalita}
            modalitaDisponibili={ricetta.modalita}
            onCambia={onCambiaModalita}
          />
        </div>
      ) : null}

      {ricetta.famiglia === 'diretto' ? configurazione : null}

      {mostraDosi && modalita === 'panetti' ? (
        <div className="mt-4 grid gap-4">
          <CampoNumero
            id="numero-panetti"
            label="Numero di panetti"
            value={valori.panetti.numeroPanetti}
            onChange={(valore) =>
              onCambiaCampo('panetti', 'numeroPanetti', valore)
            }
            inputMode="numeric"
            hint="Un numero intero, ad esempio 6."
            error={errori.numeroPanetti}
            incremento={1}
            minimo={1}
            massimo={LIMITI.maxPanetti}
            decimali={0}
          />
          <CampoNumero
            id="peso-panetto"
            label="Peso di ciascun panetto"
            unit="g"
            value={valori.panetti.pesoPanetto}
            onChange={(valore) =>
              onCambiaCampo('panetti', 'pesoPanetto', valore)
            }
            inputMode="decimal"
            hint="Puoi usare la virgola o il punto per i decimali."
            error={errori.pesoPanetto}
            incremento={5}
            minimo={5}
            massimo={LIMITI.maxPesoPanettoG}
          />
        </div>
      ) : null}

      {mostraDosi && modalita === 'teglie' ? (
        <div id="formato-teglie" tabIndex={-1} className="mt-4"><ElencoTeglie value={righeTeglieStoriche(valori.teglie)} onChange={righe=>onCambiaTeglie?.(righe)} forme={ricetta.tegliaTonda}/>
          {errori.teglieMultiple === ERRORE_PESO_TEGLIE ? (
            <p role="alert" tabIndex={-1} data-errore-teglie className="mt-2 text-sm text-errore">{errori.teglieMultiple}</p>
          ) : null}
        </div>
      ) : null}

      {mostraDosi && modalita === 'prodotti' && ricetta.prodotti ? sceltaProdotti : null}

      {mostraDosi && modalita === 'farina' ? (
        <div className="mt-4 grid gap-4">
          <CampoNumero
            id="farina-totale"
            label="Farina totale"
            unit="kg"
            value={valori.farina.farinaKg}
            onChange={(valore) =>
              onCambiaCampo('farina', 'farinaKg', valore)
            }
            inputMode="decimal"
            hint="Ad esempio 1 oppure 1,25."
            error={errori.farinaKg}
            incremento={0.05}
            minimo={0.05}
            massimo={LIMITI.maxFarinaKg}
          />

          {ricetta.prodotti ? sceltaProdotti : ricetta.famiglia === 'diretto' ? (
            <div className="rounded-xl border border-bordo/80 bg-crema-scuro/50 p-3.5">
              <p className="text-xs font-semibold text-inchiostro">
                Stima delle teglie{' '}
                <span className="font-normal text-inchiostro-tenue">
                  (facoltativa)
                </span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-inchiostro-tenue">
                Indica la misura per sapere quante teglie ottieni e quanto impasto avanza.
                Lascia vuoti i campi se non ti serve la stima.
              </p>
              {ricetta.tegliaTonda ? (
                <fieldset className="mt-2">
                  <legend className="text-sm font-semibold">Forma della teglia</legend>
                  <div className="flex flex-wrap gap-3">
                    {(['rettangolare', 'tonda'] as const).map(forma => (
                      <label key={forma} className="flex items-center gap-1">
                        <input type="radio" name="forma-stima-teglia" checked={(valori.farina.formaStima ?? 'rettangolare') === forma}
                          onChange={() => onCambiaCampo('farina', 'formaStima', forma)} />
                        {forma === 'tonda' ? 'Tonda' : 'Rettangolare'}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              {ricetta.tegliaTonda && valori.farina.formaStima === 'tonda' ? (
                <div className="mt-2.5">
                  <CampoNumero id="stima-diametro" label="Diametro del fondo" unit="cm" optional
                    value={valori.farina.diametroStima ?? ''} error={errori.latoA}
                    onChange={valore => onCambiaCampo('farina', 'diametroStima', valore)}
                    inputMode="decimal" incremento={1} minimo={12} massimo={80} decimali={1} />
                  <div className="mt-2 flex gap-2">
                    {['21,5', '26'].map(d => (
                      <button key={d} type="button" className="rounded-lg border border-bordo px-3 py-1 text-sm"
                        onClick={() => onCambiaCampo('farina', 'diametroStima', d)}>Ø {d} cm</button>
                    ))}
                  </div>
                </div>
              ) : <div className="mt-2.5 grid gap-3 min-[380px]:grid-cols-2">
                <CampoNumero
                  id="stima-lato-a"
                  label="Lato A"
                  unit="cm"
                  optional
                  value={valori.farina.latoA}
                  onChange={(valore) =>
                    onCambiaCampo('farina', 'latoA', valore)
                  }
                  inputMode="decimal"
                  error={errori.latoA}
                  incremento={1}
                  minimo={1}
                  massimo={LIMITI.maxLatoTegliaCm}
                  decimali={1}
                />
                <CampoNumero
                  id="stima-lato-b"
                  label="Lato B"
                  unit="cm"
                  optional
                  value={valori.farina.latoB}
                  onChange={(valore) =>
                    onCambiaCampo('farina', 'latoB', valore)
                  }
                  inputMode="decimal"
                  error={errori.latoB}
                  incremento={1}
                  minimo={1}
                  massimo={LIMITI.maxLatoTegliaCm}
                  decimali={1}
                />
              </div>}
            </div>
          ) : (
            <CampoNumero
              id="peso-panetto-farina"
              label="Peso del panetto"
              unit="g"
              optional
              value={valori.farina.pesoPanetto}
              onChange={(valore) =>
                onCambiaCampo('farina', 'pesoPanetto', valore)
              }
              inputMode="decimal"
              hint="Se lo indichi, calcoliamo i panetti interi e l’impasto residuo."
              error={errori.pesoPanetto}
              incremento={5}
              minimo={5}
              massimo={LIMITI.maxPesoPanettoG}
            />
          )}
        </div>
      ) : null}

      {ricetta.famiglia !== 'diretto' ? configurazione : null}

      {ricetta.senzaPersonalizzazione === true || !mostraPersonalizzazione ? null : (
        <PannelloPersonalizzazione
          ricetta={ricetta}
          opzioni={opzioni}
          parametri={parametri}
          personalizzata={personalizzata}
          onCambia={onCambiaParametro}
          onRipristina={onRipristinaParametri}
        />
      )}

      {mostraPersonalizzazione && erroreGenerale ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-errore/40 bg-errore/10 px-3 py-2 text-sm font-medium text-errore"
        >
          {erroreGenerale}
        </p>
      ) : null}

      {motivoBiga ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-avviso/50 bg-avviso-tenue px-3 py-2 text-sm font-medium text-avviso"
        >
          {motivoBiga}
        </p>
      ) : null}

      {sezione === 'tutto' ? (
        <div className="mt-5 flex justify-end">
          <PulsantePasso etichetta="Risultato" form="calcolatore" disabilitato={bigaNonValida || mixNonValido} />
        </div>
      ) : null}
    </form>
    {navigazioneRisultato?.(bigaNonValida || mixNonValido)}
    </>
  );
}
