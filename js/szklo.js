// Proste rysunki szkła: [kontur, poziom drinka]
const K = {
  martini: ['M10 12h44L32 36zM32 36v18M21 54h22', 'M18 20h28L32 35z'],
  koktajl: ['M13 12h38c0 14-8 21-19 21S13 26 13 12zM32 33v21M21 54h22', 'M15 19h34c-2 9-9 13-17 13s-15-4-17-13z'],
  niska: ['M14 18h36l-3 34H17z', 'M16 31h32l-2 20H18z'],
  wysoka: ['M19 8h26l-3 47H22z', 'M20 20h24l-2 34H22z'],
  flet: ['M25 7h14c2 16 0 29-7 29S23 23 25 7zM32 36v18M23 54h18', 'M25 16h14c0 12-2 19-7 19s-7-7-7-19z'],
  wino: ['M19 9h26c3 15-2 27-13 27S16 24 19 9zM32 36v18M22 54h20', 'M18 20h28c0 9-5 15-14 15s-14-6-14-15z'],
  hurricane: ['M21 7h22c3 10-5 14-4 22 1 9-2 15-7 15s-8-6-7-15c1-8-7-12-4-22zM32 44v10M23 54h18', 'M23 17h18c-2 5-4 8-3 13 1 8-1 13-6 13s-7-5-6-13c1-5-1-8-3-13z'],
  kubek: ['M13 16h31v36H13zM44 23h5c7 0 7 19 0 19h-5', 'M15 25h27v25H15z'],
  margarita: ['M9 12h46c0 9-7 12-14 13 0 7-3 11-9 11s-9-4-9-11C16 24 9 21 9 12zM32 36v18M21 54h22', 'M13 17h38c-3 5-8 6-12 7 0 7-2 11-7 11s-7-4-7-11c-4-1-9-2-12-7z'],
};
export const SZKLA = {
  'kieliszek martini': 'martini', 'kieliszek koktajlowy': 'koktajl', 'niska szklanka': 'niska', 'wysoka szklanka': 'wysoka',
  'kieliszek do szampana': 'flet', 'kieliszek do wina': 'wino', 'kieliszek hurricane': 'hurricane', 'miedziany kubek': 'kubek',
  'kieliszek do margarity': 'margarita',
};
export function rysunek(szklo) {
  const [kontur, plyn] = K[SZKLA[szklo]] || K.niska;
  return `<svg class="szklo" viewBox="0 0 64 64" aria-hidden="true"><path class="plyn" d="${plyn}"/><path class="kontur" d="${kontur}"/></svg>`;
}
