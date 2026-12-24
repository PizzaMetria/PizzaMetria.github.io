import { conFotoRicetta } from '../../export/foto';
import {LIMITI as LIMITI_RICETTE} from '../lib/validazione';
import { BlendFarine } from '../../components/BlendFarine';
import { leggiBlend, type RigaBlend } from '../../lib/blend-farine';
import { OrarioBiga } from './OrarioBiga';
import { testoDurata } from '../lib/durate';
import { orarioFase } from '../../lib/orari';
import { useRef, useState } from 'react';
import type { TipoEsportazione, TipoLievito } from '../types';
import { calcolaBigaSola, oreTraDate } from '../lib/biga-sola';
import { FRIGO, oreAmbienteSuggerite, stimaBigaMistaDaCampo } from '../lib/motore-biga';
import { SceltaFrigoBiga } from './SceltaFrigoBiga';
import { TempoAmbienteBiga } from './TempoAmbienteBiga';
import { giornoDi, orarioPredefinito, oraDi, spostaOrarioBiga } from '../lib/orari';
import { creaNomeFile } from '../lib/nomeFile';
import { testoMaturazione } from '../lib/vista';
import { useMediaQuery } from '../lib/useMediaQuery';
import { NavigazionePassi, PulsantePasso } from '../../components/Passi';
import { SCALA_JPG, jpgBlob } from '../../export/foglio';
import { datiFoglioRicetta } from '../export/foglio-ricetta';
import {
  anteprimaNellApp,
  apriNellApp,
} from '../../lib/anteprima';
import { scaricaBlob } from '../lib/download';
import { CampoNumero } from './CampoNumero';
import { AvvisoIdratazione } from '../../components/AvvisoIdratazione';
import {
  PannelloRisultato,
  type MessaggioEsportazione,
} from './PannelloRisultato';

/**
 * Numeri con la virgola, come nei campi del resto del sito.
 *
 * `parseFloat` accetterebbe «25abc» come 25: chi scrive per sbaglio una lettera
 * dopo il numero si vedrebbe calcolare 25 kg di farina. Qui o è un numero o non
 * lo è, e chi chiama riceve il valore di difetto.
 */
function leggi(testo: string, difetto: number): number {
  const pulito = testo.trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(pulito)) return difetto;
  const numero = Number(pulito);
  return Number.isFinite(numero) ? numero : difetto;
}

/** «24 ore», «1 giorno e 2 ore»: l'attesa si legge a colpo d'occhio. */

const LIMITI = {
  farinaKg: { min: 0.1, max: 20 },
  temperatura: LIMITI_RICETTE.temperaturaBiga,
  frigo: LIMITI_RICETTE.frigoBiga,
} as const;

// Stessa soglia del resto dell'app: sotto questa larghezza si va a passi,
// sopra resta la pagina unica.
const SOGLIA_GUIDATA = '(max-width: 1023px)';

/** I passi del percorso guidato: gli stessi nomi del calcolatore delle pizze. */
const PASSI = ['Dosi e tempi', 'Il tuo impasto'];

/**
 * Il calcolatore della sola biga: farina, giorno e ora di impasto e di biga
 * pronta, temperature. Il motore decide idratazione e ripartizione fra
 * ambiente e frigorifero; scheda, PDF e JPG sono quelli del resto del sito.
 *
 * Dosi e tempi stanno nello stesso riquadro: cambiare la temperatura
 * dell'ambiente o del frigorifero si rifà subito vedere sulla biga, senza
 * cambiare passo. Sul telefono si compila un passo per volta — dosi e tempi,
 * impasto — come nelle ricette; sul desktop i riquadri restano uno sotto
 * l'altro.
 */
export function CalcolatoreBiga() {
  const [farina, setFarina] = useState('1');
  const [mixFarine,setMixFarine]=useState<RigaBlend[]|undefined>();
  const mixValido=!mixFarine||leggiBlend(mixFarine).valido;
  const [inizio, setInizio] = useState(() => orarioPredefinito(0));
  const [fine, setFine] = useState(() => orarioPredefinito(1));
  const [misto, setMisto] = useState(false);
  const [frigoPrima,setFrigoPrima]=useState(false);
  const [oreMiste, setOreMiste] = useState('');
  const [tuttaInFrigo, setTuttaInFrigo] = useState<boolean | undefined>(true);
  const [temperatura, setTemperatura] = useState('20');
  const [temperaturaFrigo, setTemperaturaFrigo] = useState('4');
  const [lievito, setLievito] = useState<TipoLievito>('fresco');
  // Il foglio parte impaginato come il dispositivo da cui si guarda il sito.
  const [smartphone, setSmartphone] = useState(
    () =>
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent),
  );
  const [esportazione, setEsportazione] = useState<TipoEsportazione | null>(null);
  const [anteprima, setAnteprima] = useState<{
    tipo: TipoEsportazione;
    nome: string;
    url: string;
    blob: Blob;
    /** L'impaginato del file che si sta guardando. */
    ottimizza: boolean;
  } | null>(null);
  // Una rigenerazione in corso non deve riaprire l'anteprima chiusa nel frattempo.
  const richiestaAnteprima = useRef(0);

  const guidato = useMediaQuery(SOGLIA_GUIDATA);
  const [passo, setPasso] = useState(0);

  /** Scarica il file in anteprima: è l'unico punto che salva davvero. */
  function salvaAnteprima() {
    if (anteprima) scaricaBlob(anteprima.blob, anteprima.nome);
  }

  function chiudiAnteprima() {
    richiestaAnteprima.current += 1;
    if (anteprima) {
      URL.revokeObjectURL(anteprima.url);
    }
    // Chiudere mentre il file si rigenera scarta la richiesta: lo stato «sto
    // preparando» va spento qui, altrimenti i due tasti restano disabilitati.
    setEsportazione(null);
    setAnteprima(null);
  }
  const [messaggio, setMessaggio] = useState<MessaggioEsportazione | null>(null);

  const farinaKg = leggi(farina, 1);
  const gradi = leggi(temperatura, 20);
  const gradiFrigo = leggi(temperaturaFrigo, 4);
  // L'attesa è la distanza fra i due istanti: se la fine è il giorno dopo, i
  // giorni contano. Una fine prima dell'inizio è un errore, non un'attesa.
  const attesa = oreTraDate(inizio, fine);
  const ore = attesa ?? 0;

  const oreAmbiente = leggi(oreMiste, 0);
  const oreInFrigo = ore - oreAmbiente;
  const suggerimentoMisto = attesa === null ? null : oreAmbienteSuggerite(gradi, gradiFrigo, attesa);

  const stimaMista = misto && attesa !== null ? stimaBigaMistaDaCampo(gradi, gradiFrigo, ore, oreMiste) : null;
  
  const programmaMistoValido = stimaMista?.piano !== undefined;
  const { risultato, config, piano } = calcolaBigaSola({
    mixFarine:mixValido?mixFarine:undefined, farinaKg, temperatura: gradi, temperaturaFrigo: gradiFrigo, ore, tuttaInFrigo, lievito,
  }, stimaMista?.piano ? {...stimaMista.piano,frigoPrima} : undefined);
  const pianoValido = mixValido && attesa !== null && piano.stato === 'ok' && (!misto || programmaMistoValido);
  const ingressoFrigo = programmaMistoValido ? spostaOrarioBiga(inizio, frigoPrima ? oreInFrigo : oreAmbiente) : '';
  const fasiMiste = programmaMistoValido ? (frigoPrima ? [
    { data: inizio, fine: ingressoFrigo, titolo: 'In frigorifero', nota: `${testoDurata(oreInFrigo)} a ${gradiFrigo} °C` },
    { data: ingressoFrigo, fine, titolo: 'A temperatura ambiente', nota: `${testoDurata(oreAmbiente)} a ${gradi} °C` },
  ] : [
    { data: inizio, fine: ingressoFrigo, titolo: 'A temperatura ambiente', nota: `${testoDurata(oreAmbiente)} a ${gradi} °C` },
    { data: ingressoFrigo, fine, titolo: 'In frigorifero', nota: `${testoDurata(oreInFrigo)} a ${gradiFrigo} °C` },
  ]) : [];

  function attivaFrigo() {
    const pronta = spostaOrarioBiga(inizio, FRIGO.massimoOre);
    if (!pronta) return;
    setMisto(false);
    setFine(pronta);
    setTuttaInFrigo(true);
  }

  async function esporta(tipo: TipoEsportazione, ottimizza: boolean) {
    if (!pianoValido) return;
    setEsportazione(tipo);
    const richiesta = ++richiestaAnteprima.current;
    setMessaggio(null);

    try {
      const adesso = new Date();
      const nomeFile = creaNomeFile(risultato, config, adesso, tipo);

      // Anteprima come nel resto del sito: non si scarica da solo, e il foglio
      // è lo stesso del resto del sito.
      await document.fonts.ready;
      const base = await conFotoRicetta({ ...datiFoglioRicetta(risultato, config, adesso, 'Calcola il prefermento'), note: [] }, 'biga');
      const dati = misto ? {
          ...base,
          marcia: fasiMiste.map(({ data, fine, titolo, nota }) => ({
            orario: orarioFase(new Date(data)),
            quando: '',
            titolo,
            nota: `Fino a ${giornoDi(fine)} alle ${oraDi(fine)} · ${nota}`,
          })),
          passi: base.passi.map((passo) => passo.titolo === 'Lascia maturare' ? {
            ...passo,
            paragrafi: [
              'Chiudi la biga in un contenitore ermetico.',
              frigoPrima ? 'A fine maturazione in ambiente, usa la biga nell’impasto finale.' : 'A fine maturazione, usa la biga direttamente nell’impasto finale appena tolta dal frigo.',
            ],
          } : passo),
        } : base;
      let blob: Blob;
      if (tipo === 'pdf') {
        const { pdfBlob } = await import('../../export/pdf');
        blob = pdfBlob(dati, ottimizza);
      } else {
        blob = await jpgBlob(dati, SCALA_JPG, ottimizza);
      }

      if (anteprimaNellApp()) {
        apriNellApp(blob, nomeFile);
        return;
      }

      if (anteprima) {
        URL.revokeObjectURL(anteprima.url);
      }
      const url = URL.createObjectURL(blob);
      if (richiesta !== richiestaAnteprima.current) {
        URL.revokeObjectURL(url);
        return;
      }
      setAnteprima({
        tipo,
        nome: nomeFile,
        blob,
        url,
        ottimizza,
      });
    } catch (errore) {
      console.error('Errore durante l’esportazione della biga', errore);
      setMessaggio({
        tipo: 'errore',
        testo: 'Non è stato possibile creare il file. Riprova.',
      });
    } finally {
      if (richiesta === richiestaAnteprima.current) setEsportazione(null);
    }
  }

  /** Cambio di passo: il riquadro nuovo si legge dall'inizio. */
  function vaiAlPasso(indice: number) {
    setPasso(Math.min(PASSI.length - 1, Math.max(0, indice)));
    requestAnimationFrame(() => {
      document
        .getElementById('passi-biga')
        ?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  }

  const moduloDosi = (
    <section className="min-w-0">
      {/* Il titolo è già quello della fisarmonica: qui resta solo la guida. */}
      <p className="text-xs leading-relaxed text-inchiostro-tenue">
        L’idratazione della biga si adatta ai tempi e alle temperature che imposti.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <CampoNumero
          id="biga-farina"
          label="Farina"
          unit="kg"
          value={farina}
          onChange={setFarina}
          inputMode="decimal"
          incremento={0.5}
          minimo={LIMITI.farinaKg.min}
          massimo={LIMITI.farinaKg.max}
          decimali={2}
        />
        <CampoNumero
          id="biga-temperatura"
          label="Temperatura ambiente"
          unit="°C"
          value={temperatura}
          onChange={setTemperatura}
          inputMode="decimal"
          incremento={1}
          minimo={LIMITI.temperatura.min}
          massimo={LIMITI.temperatura.max}
          hint={`Da ${LIMITI.temperatura.min} a ${LIMITI.temperatura.max} °C`}
          decimali={1}
        />
        <CampoNumero
          id="biga-frigo"
          label="Frigorifero"
          unit="°C"
          value={temperaturaFrigo}
          onChange={setTemperaturaFrigo}
          inputMode="decimal"
          incremento={1}
          minimo={LIMITI.frigo.min}
          massimo={LIMITI.frigo.max}
          hint={`Da ${LIMITI.frigo.min} a ${LIMITI.frigo.max} °C`}
          decimali={0}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-inchiostro-tenue">
          Lievito
        </span>
        {(
          [
            ['fresco', 'Fresco'],
            ['secco', 'Secco'],
          ] as const
        ).map(([valore, etichetta]) => (
          <button
            key={valore}
            type="button"
            aria-pressed={lievito === valore}
            onClick={() => setLievito(valore)}
            className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              lievito === valore
                ? 'border-terracotta/60 bg-terracotta-tenue text-oro-chiaro'
                : 'border-bordo bg-crema-scuro text-inchiostro-tenue hover:border-terracotta/40'
            }`}
          >
            {etichetta}
          </button>
        ))}
      </div>
    </section>
  );

  const moduloTempi = (
    <section className="min-w-0">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="block text-xs font-semibold text-inchiostro-tenue">
            Quando la prepari?
          </span>
          <OrarioBiga label="Quando la prepari?" value={inizio} onChange={(nuovaPartenza)=>{
            const durata=tuttaInFrigo&&!misto?24:(attesa??24);
            setInizio(nuovaPartenza);setFine(spostaOrarioBiga(nuovaPartenza,durata));
          }}/>
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-inchiostro-tenue">
            Quando ti serve la biga?
          </span>
          <OrarioBiga label="Quando ti serve la biga?" value={fine} onChange={setFine}/>
        </label>
      </div>

      {attesa === null ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-errore/40 bg-errore/10 px-2.5 py-2 text-xs leading-relaxed font-semibold text-errore"
        >
          La biga non può essere pronta prima di essere preparata: sposta avanti
          l’ora di fine.
        </p>
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-inchiostro-tenue">
          Attesa: <strong className="text-inchiostro">{testoDurata(ore)}</strong>{' '}
          {misto ? 'dalla preparazione alla fine prevista.' : 'dall’impasto alla biga pronta.'}
        </p>
      )}

      <SceltaFrigoBiga
        piano={piano}
        dateValide={attesa !== null}
        inizioValido={Boolean(spostaOrarioBiga(inizio, 0))}
        scelta={tuttaInFrigo}
        misto={{ attivo: misto, onSeleziona: () => {
          if (!oreMiste.trim() && suggerimentoMisto !== null) {
            setOreMiste(String(suggerimentoMisto).replace('.', ','));
          }
          setMisto(true);
        } }}
        onAutomatico={() => { setMisto(false); setTuttaInFrigo(undefined); }}
        onAttiva={attivaFrigo}
        onDisattiva={() => { setMisto(false); setTuttaInFrigo(false); }}
      />

      <BlendFarine value={mixFarine} onChange={setMixFarine}/>
      {misto ? (
        <div className="mt-4 space-y-3 rounded-xl border border-bordo bg-crema-scuro/60 p-3">
          <TempoAmbienteBiga
            id="biga-ore-ambiente-misto"
            inizio={inizio}
            fine={fine}
            ore={oreMiste}
            onChange={setOreMiste}
            frigoPrima={frigoPrima} onOrdineChange={setFrigoPrima}
          />
          {programmaMistoValido ? (
            <>
              <p className="text-sm font-semibold">Idratazione: {String(piano.idratazione).replace('.', ',')}%</p>
              {piano.avviso ? <p className="text-xs text-inchiostro-tenue">{piano.avviso}</p> : null}
              <ol className="space-y-1 text-sm">
                {fasiMiste.map(({ data, fine, titolo, nota }) => (
                  <li key={titolo}>
                    <strong>{titolo}</strong> · {giornoDi(data)} alle {oraDi(data)} → {giornoDi(fine)} alle {oraDi(fine)} · {nota}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p role="status" className="text-xs text-inchiostro-tenue">
              {attesa === null ? 'Controlla gli orari di inizio e fine.' : !oreMiste.trim() ? 'Con questi orari e temperature non c’è una combinazione adatta tra frigo e ambiente. Prova a cambiare la durata o le temperature.' : stimaMista?.errore}
            </p>
          )}
          {messaggio ? <p role="status" className="text-xs">{messaggio.testo}</p> : null}
        </div>
      ) : (
      <div className="mt-4 rounded-xl border border-bordo bg-crema-scuro/60 px-2.5 py-2.5">
        {pianoValido ? (
        <p className="text-xs leading-relaxed text-inchiostro">
          Biga al <strong>{piano.idratazione}%</strong> di idratazione: matura{' '}
          <strong>{testoMaturazione(piano)}</strong>.
        </p>
        ) : null}
        {piano.consiglio ? (
          <p className="mt-2 rounded-lg border border-terracotta/40 bg-terracotta/10 px-2.5 py-2 text-xs leading-relaxed text-inchiostro">
            {piano.consiglio}
          </p>
        ) : null}
        {pianoValido && piano.avviso ? <p className="mt-2 text-sm text-inchiostro-tenue">{piano.avviso}</p> : null}
        {pianoValido ? <AvvisoIdratazione
          ricettaId="biga"
          idratazione={piano.idratazione}
          className="mt-2"
        /> : null}
      </div>
      )}
    </section>
  );

  /**
   * Dosi e tempi insieme: la temperatura si muove e la biga che ne esce —
   * idratazione, maturazione, orari — si aggiorna nella stessa schermata.
   */
  const moduloScelte = (
    <div className="grid min-w-0 gap-4">
      {moduloDosi}
      <div className="min-w-0 border-t border-bordo/70 pt-4">{moduloTempi}</div>
    </div>
  );

  const esitoBiga = (
    <PannelloRisultato
      risultato={risultato}
      titolo="Dosi e resa"
      ricetta={config}
      daAggiornare={false}
      esportazione={esportazione}
      messaggio={messaggio}
      ottimizzaSmartphone={smartphone}
      onCambiaOttimizzaSmartphone={(valore) => {
        setSmartphone(valore);
        if (anteprima) void esporta(anteprima.tipo, valore);
      }}
      onEsporta={esporta}
      anteprima={anteprima}
      onSalvaAnteprima={salvaAnteprima}
      onChiudiAnteprima={chiudiAnteprima}
    />
  );

  return (
    <div id="passi-biga" className="grid min-w-0 gap-4 scroll-mt-24">
      {guidato ? (
        <>
          {passo === 0 ? moduloScelte : null}
          {passo === 1 && pianoValido ? esitoBiga : null}
          <NavigazionePassi
            passi={PASSI}
            attivo={passo}
            onIndietro={passo === 0 ? undefined : () => vaiAlPasso(passo - 1)}
            onAvanti={
              passo === PASSI.length - 1 ? undefined : () => vaiAlPasso(passo + 1)
            }
            bloccaAvanti={passo === 0 && !pianoValido}
            etichettaAvanti={passo === 0 ? 'Risultato' : 'Avanti'}
          />
        </>
      ) : (
        <>
          {moduloScelte}
          <div className="flex justify-end">
            <PulsantePasso
              etichetta="Risultato"
              disabilitato={!pianoValido}
              onClick={() => {
                setPasso(1);
                requestAnimationFrame(() => {
                  document.getElementById('risultato-titolo')?.scrollIntoView({ block: 'start' });
                });
              }}
            />
          </div>
          {passo === 1 && pianoValido ? esitoBiga : null}
        </>
      )}
    </div>
  );
}
