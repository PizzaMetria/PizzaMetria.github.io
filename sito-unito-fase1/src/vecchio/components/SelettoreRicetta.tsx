import type { RicettaConfig } from '../types';
import { sottotitoloRicetta, tipoImpasto } from '../lib/vista';
import { ElencoRicette } from '../../components/ElencoRicette';

import { fotoScontornataRicetta } from '../../config/foto-ricette';

interface Props {
  ricette: readonly RicettaConfig[];
  ricettaId: string;
  onCambia: (ricettaId: string) => void;
}

export function SelettoreRicetta({ ricette, ricettaId, onCambia }: Props) {
  const voci = ricette.map((ricetta) => ({
    id: ricetta.id,
    foto: fotoScontornataRicetta(ricetta.id),
    nome: ricetta.nome,
    tipo: tipoImpasto(ricetta),
    sottotitolo: sottotitoloRicetta(ricetta),
  }));

  return (
    <ElencoRicette
      idIntestazione="ricetta-selettore-titolo"
      nomeGruppo="ricetta-mie"
      voci={voci}
      scelta={ricettaId === '' ? null : ricettaId}
      onScegli={onCambia}
    />
  );
}
