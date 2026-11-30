import { FRIGO, oltreModello, type Piano } from '../lib/motore-biga';

export function SceltaFrigoBiga({
  piano, dateValide, inizioValido, scelta, onAttiva, onDisattiva, onAutomatico, misto,
}: {
  piano: Piano;
  dateValide: boolean;
  inizioValido: boolean;
  misto?: { attivo: boolean; onSeleziona: () => void };
  scelta: boolean | undefined;
  onAutomatico: () => void;
  onAttiva: () => void;
  onDisattiva: () => void;
}) {
  const inFrigo = piano.oreFrigo > 0;
  const disponibile = dateValide && !oltreModello(piano.temperatura);
  return (
    <div className="mt-3 space-y-2 text-xs">
      <fieldset disabled={!misto && !disponibile}>
        <legend className="mb-2 text-sm font-semibold text-inchiostro">Maturazione della biga</legend>
        <div className={`grid gap-2 ${misto ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {[
            { nome: 'In frigorifero', attivo: !misto?.attivo && scelta === true, azione: onAttiva, disabilitato: !inizioValido },
            { nome: 'In ambiente', attivo: !misto?.attivo && scelta === false, azione: onDisattiva, disabilitato: false },
            ...(misto ? [{ nome: 'Mista', attivo: misto.attivo, azione: misto.onSeleziona, disabilitato: false }] : []),
            { nome: 'Automatica', attivo: !misto?.attivo && scelta === undefined, azione: onAutomatico, disabilitato: false },
          ].map(({ nome, attivo, azione, disabilitato }) => (
            <button
              key={nome}
              type="button"
              disabled={disabilitato}
              aria-pressed={attivo}
              onClick={azione}
              className={`min-h-12 w-full rounded-xl border px-2 py-3 text-center text-sm font-semibold disabled:opacity-50 ${attivo
                ? 'border-terracotta bg-terracotta-tenue text-oro-chiaro'
                : 'border-bordo bg-carta text-inchiostro-tenue hover:border-terracotta/40'}`}
            >
              {nome}
            </button>
          ))}
        </div>
      </fieldset>
      {!misto?.attivo && disponibile && scelta === undefined && piano.stato === 'ok' ? (
        <p className="text-inchiostro-tenue">Piano automatico: {inFrigo ? 'tutta in frigo' : 'a temperatura ambiente'}.</p>
      ) : null}
      {!misto && disponibile && !inFrigo ? (
        <p>Attivando il frigo, la biga sarà pronta dopo {FRIGO.massimoOre} ore.</p>
      ) : null}
      {!misto && disponibile && piano.stato === 'troppo-lungo' ? (
        <button
          type="button"
          className="min-h-10 rounded-lg border border-terracotta px-3 font-semibold text-oro-chiaro"
          onClick={onAttiva}
        >
          Fai maturare la biga in frigo ({FRIGO.massimoOre} ore)
        </button>
      ) : null}
    </div>
  );
}
