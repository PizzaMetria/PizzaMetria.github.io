const scontorni = import.meta.glob<string>('../vecchio/assets/ricette/scontorni/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const nomiScontorni = new Map([
  ['verace', 'tonda-verace'],
  ['contemporanea', 'tonda-contemporanea'],
  ['teglia', 'pizza-in-teglia'],
  ['pizza-teglia-biga-85', 'teglia-con-biga'],
  ['trancio-milanese', 'trancio-milanese'],
  ['pizza-contemporanea-con-biga-77', 'canotto-con-biga'],
  ['diretto-tuttofare', 'impasto-tuttofare'],
  ['biga', 'biga'],
]);

export function fotoScontornataRicetta(id: string) {
  const nome = nomiScontorni.get(id);
  return nome ? scontorni[`../vecchio/assets/ricette/scontorni/${nome}.webp`] : undefined;
}
