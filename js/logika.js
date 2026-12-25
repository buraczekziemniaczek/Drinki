// Czysta logika, bez ekranu i bazy, dzięki czemu da się ją testować w Node.
import { SKLADNIKI, ZAMIENNIKI, ZAWSZE_NA_START } from './skladniki.js';

export const WERSJA_DANYCH = 1;
export const SMAKI = ['słodki', 'kwaśny', 'gorzki', 'wytrawny', 'owocowy', 'ziołowy', 'orzeźwiający', 'kremowy', 'kawowy'];
export const MOCE = ['bez alkoholu', 'lekki', 'średni', 'mocny'];
export const BAZY = ['gin', 'whisky', 'rum', 'wódka', 'tequila', 'koniak', 'wino i bitter', 'inna', 'bez alkoholu'];
export const JEDNOSTKI = ['ml', 'szt', 'g'];

export const pustyStan = () => ({
  wersja: WERSJA_DANYCH, barek: {}, zawsze: [...ZAWSZE_NA_START], ulubione: [], oceny: {},
  historia: [], wlasne: [], wlasneSkladniki: [], zakupy: [], ostatniaKopia: 0,
});

const zaokr = (x) => Math.round(x * 100) / 100;
const wbudowane = new Map(SKLADNIKI.map((s) => [s.id, s]));

export const wszystkieSkladniki = (stan) => [...SKLADNIKI, ...stan.wlasneSkladniki];
export function skladnik(stan, id) {
  return wbudowane.get(id) || stan.wlasneSkladniki.find((s) => s.id === id)
    || { id, nazwa: 'nieznany składnik', jednostka: 'ml', kat: 'Pozostałe', krok: 1 };
}

// Sztuki zaokrąglamy w górę do kroku (owoce co ½), ml i g do 0,5.
export function doKroku(skl, ile) {
  const krok = skl.jednostka === 'szt' ? skl.krok || 1 : 0.5;
  return zaokr(Math.ceil(ile / krok - 1e-6) * krok);
}

function zamiennikiDla(stan, poz, porcje) {
  const lista = [];
  const dodaj = (id, ile) => {
    if (id !== poz.s && !lista.some((z) => z.s === id)) lista.push({ s: id, ile: doKroku(skladnik(stan, id), ile) });
  };
  for (const z of poz.zam || []) dodaj(z.s, z.ile * porcje);
  for (const [id, ile] of ZAMIENNIKI[poz.s] || []) dodaj(id, poz.ile * porcje * ile);
  return lista;
}

/*
 * Dopasowanie przepisu do barku dla podanej liczby porcji.
 * Dwa składniki mogą korzystać z tej samej butelki, więc szukamy przydziału, w którym:
 * najpierw brakuje jak najmniej składników, potem jest jak najmniej zamienników.
 */
export function dopasuj(stan, przepis, porcje = 1) {
  const zawsze = new Set(stan.zawsze);
  const ma = (id) => (zawsze.has(id) ? Infinity : stan.barek[id] || 0);
  const wiersze = przepis.skladniki.map((poz) => {
    const skl = skladnik(stan, poz.s);
    const ile = skl.jednostka === 'szt' ? doKroku(skl, poz.ile * porcje) : zaokr(poz.ile * porcje);
    return { s: poz.s, ile, opcja: !!poz.opcja, zamienniki: zamiennikiDla(stan, poz, porcje) };
  });
  const potrzebne = wiersze.filter((w) => !w.opcja);
  // Opcje, które w ogóle są w barku w potrzebnej ilości (-1 = brak składnika).
  const opcje = potrzebne.map((w) => [{ s: w.s, ile: w.ile }, ...w.zamienniki]
    .map((o, i) => ({ ...o, koszt: i ? 100 + i : 0 }))
    .filter((o) => ma(o.s) >= o.ile));

  let najlepszy = null;
  const zuzyte = {};
  const wybor = [];
  (function szukaj(i, koszt) {
    if (najlepszy && koszt >= najlepszy.koszt) return;
    if (i === potrzebne.length) { najlepszy = { koszt, wybor: [...wybor], zuzyte: { ...zuzyte } }; return; }
    for (const o of opcje[i]) {
      const juz = zuzyte[o.s] || 0;
      if (juz + o.ile > ma(o.s) + 1e-9) continue;
      zuzyte[o.s] = juz + o.ile;
      wybor[i] = o;
      szukaj(i + 1, koszt + o.koszt);
      zuzyte[o.s] = juz;
    }
    wybor[i] = null;
    szukaj(i + 1, koszt + 10000);
  })(0, 0);

  const odejmij = {};
  for (const [id, ile] of Object.entries(najlepszy.zuzyte)) {
    if (ile > 0 && !zawsze.has(id)) odejmij[id] = zaokr(ile);
  }
  potrzebne.forEach((w, i) => {
    const o = najlepszy.wybor[i];
    if (!o) {
      w.stan = 'brak';
      w.mam = zaokr(Math.max(0, ma(w.s) - (najlepszy.zuzyte[w.s] || 0)));
      w.brakuje = zaokr(w.ile - w.mam);
    } else if (o.s === w.s) w.stan = zawsze.has(w.s) ? 'zawsze' : 'mam';
    else { w.stan = 'zamiennik'; w.uzyj = { s: o.s, ile: o.ile }; }
  });
  wiersze.filter((w) => w.opcja).forEach((w) => { w.stan = 'opcja'; });

  const braki = potrzebne.filter((w) => w.stan === 'brak');
  const grupa = braki.length > 1 ? 'reszta' : braki.length ? 'brak1'
    : potrzebne.some((w) => w.stan === 'zamiennik') ? 'zamiennik' : 'teraz';
  return { grupa, wiersze, braki, odejmij };
}

export const zrobione = (stan, drinkId) => stan.historia.filter((h) => h.drinkId === drinkId).length;

export function zrobilem(stan, przepis, porcje, teraz = Date.now()) {
  const d = dopasuj(stan, przepis, porcje);
  if (d.braki.length) return null;
  for (const [id, ile] of Object.entries(d.odejmij)) stan.barek[id] = zaokr(stan.barek[id] - ile);
  const wpis = { id: nowyId('h'), drinkId: przepis.id, nazwa: przepis.nazwa, kiedy: teraz, porcje,
    zuzyte: d.odejmij, ocenaPrzed: stan.oceny[przepis.id] || 0 };
  stan.historia.push(wpis);
  return wpis;
}

// Cofnąć można ostatnie wykonanie danego drinka (starsze dopiero po nim).
// Oddajemy dokładnie to, co odjęto, więc zakupy dopisane w międzyczasie nie giną.
export const moznaCofnac = (stan, wpis) => stan.historia.findLast((h) => h.drinkId === wpis.drinkId)?.id === wpis.id;

export function cofnij(stan, wpisId) {
  const wpis = stan.historia.find((h) => h.id === wpisId);
  if (!wpis || !moznaCofnac(stan, wpis)) return false;
  for (const [id, ile] of Object.entries(wpis.zuzyte)) stan.barek[id] = zaokr((stan.barek[id] || 0) + ile);
  if (wpis.ocenaPrzed) stan.oceny[wpis.drinkId] = wpis.ocenaPrzed;
  else delete stan.oceny[wpis.drinkId];
  stan.historia = stan.historia.filter((h) => h.id !== wpisId);
  return true;
}

export function ocen(stan, drinkId, gwiazdki) {
  if (!zrobione(stan, drinkId)) return false;
  if (gwiazdki) stan.oceny[drinkId] = gwiazdki; else delete stan.oceny[drinkId];
  return true;
}

// Zakupy: ilość rozbita na źródła, żeby drugie kliknięcie w tym samym przepisie nie dublowało.
export function doZakupow(stan, id, ile, zrodlo = 'recznie') {
  let poz = stan.zakupy.find((z) => z.s === id);
  if (!poz) stan.zakupy.push(poz = { s: id, zrodla: {} });
  poz.zrodla[zrodlo] = zaokr(ile);
}
export const ileKupic = (poz) => zaokr(Object.values(poz.zrodla).reduce((a, b) => a + b, 0));
export function kupione(stan, id, ile) {
  stan.barek[id] = zaokr((stan.barek[id] || 0) + ile);
  stan.zakupy = stan.zakupy.filter((z) => z.s !== id);
}

// Który jeden zakup odblokuje najwięcej drinków (od razu albo z zamiennikiem).
export function podpowiedzZakupu(stan, przepisy) {
  const zablokowane = przepisy.map((p) => ({ p, d: dopasuj(stan, p) })).filter((x) => x.d.grupa === 'brak1');
  const kandydaci = new Set();
  for (const { d } of zablokowane) for (const b of d.braki) {
    kandydaci.add(b.s);
    b.zamienniki.forEach((z) => kandydaci.add(z.s));
  }
  const wynik = [...kandydaci].map((id) => {
    const proba = { ...stan, barek: { ...stan.barek, [id]: 1e6 } };
    const drinki = zablokowane.map(({ p }) => ({ p, g: dopasuj(proba, p).grupa })).filter((x) => x.g === 'teraz' || x.g === 'zamiennik');
    return { s: id, drinki: drinki.map((x) => x.p), wprost: drinki.filter((x) => x.g === 'teraz').length };
  }).filter((x) => x.drinki.length);
  return wynik.sort((a, b) => b.drinki.length - a.drinki.length || b.wprost - a.wprost
    || skladnik(stan, a.s).nazwa.localeCompare(skladnik(stan, b.s).nazwa, 'pl'));
}

let licznik = 0;
export const nowyId = (przedrostek) => `${przedrostek}-${Date.now().toString(36)}-${(licznik++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const ULAMEK = { 0.5: '½' };
export function ilosc(ile, jednostka) {
  if (jednostka === 'szt') {
    const c = Math.floor(ile), u = ULAMEK[zaokr(ile - c)];
    if (u) return `${c || ''}${u} szt.`;
  }
  return `${String(zaokr(ile)).replace('.', ',')} ${jednostka === 'szt' ? 'szt.' : jednostka}`;
}

export function liczba(tekst) {
  const t = String(tekst).trim().replace('½', '.5').replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) && Number(t) <= 100000 ? Number(t) : NaN;
}

export const bezOgonkow = (t) => t.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* Sprawdza dane z pliku kopii. Zwraca nowy, czysty stan albo rzuca błąd z opisem po polsku. */
export function sprawdzKopie(plik) {
  const blad = (co) => { throw new Error(co); };
  const ob = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (!ob(plik) || plik.aplikacja !== 'drinki' || !ob(plik.dane)) blad('To nie jest kopia z aplikacji Drinki.');
  const d = plik.dane;
  if (!Number.isInteger(d.wersja) || d.wersja < 1) blad('Kopia nie ma numeru wersji.');
  if (d.wersja > WERSJA_DANYCH) blad('Kopia pochodzi z nowszej wersji aplikacji. Najpierw zaktualizuj aplikację.');
  const id = (x) => (typeof x === 'string' && /^[a-z0-9-]{1,80}$/.test(x) ? x : blad('Uszkodzony identyfikator w kopii.'));
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : blad('Nieprawidłowa ilość w kopii.'));
  const plus = (x) => (num(x) > 0 ? x : blad('Nieprawidłowa ilość w kopii.'));
  const txt = (x) => (typeof x === 'string' && x.length <= 5000 ? x : blad('Nieprawidłowy tekst w kopii.'));
  const z = (x, lista) => (lista.includes(x) ? x : blad('Nieprawidłowa wartość w kopii.'));
  const tab = (x) => (Array.isArray(x) ? x : blad('Brakuje części danych w kopii.'));
  const mapa = (x, f) => (ob(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [id(k), f(v)])) : blad('Brakuje części danych w kopii.'));
  const ocena = (x) => (Number.isInteger(x) && x >= 0 && x <= 5 ? x : blad('Nieprawidłowa ocena w kopii.'));
  return {
    wersja: WERSJA_DANYCH,
    barek: mapa(d.barek, num),
    zawsze: tab(d.zawsze).map(id),
    ulubione: tab(d.ulubione).map(id),
    oceny: mapa(d.oceny, ocena),
    historia: tab(d.historia).map((h) => ({ id: id(h.id), drinkId: id(h.drinkId), nazwa: txt(h.nazwa), kiedy: num(h.kiedy),
      porcje: plus(h.porcje), zuzyte: mapa(h.zuzyte, num), ocenaPrzed: ocena(h.ocenaPrzed) })),
    wlasne: tab(d.wlasne).map((p) => ({ id: id(p.id), nazwa: txt(p.nazwa), baza: z(p.baza, BAZY), moc: z(p.moc, MOCE),
      smak: tab(p.smak).map((x) => z(x, SMAKI)), szklo: txt(p.szklo), dekoracja: txt(p.dekoracja), kroki: tab(p.kroki).map(txt), wlasny: true,
      skladniki: tab(p.skladniki).map((s) => ({ s: id(s.s), ile: plus(s.ile), opcja: !!s.opcja,
        zam: tab(s.zam || []).map((a) => ({ s: id(a.s), ile: plus(a.ile) })) })) })),
    wlasneSkladniki: tab(d.wlasneSkladniki).map((s) => ({ id: id(s.id), nazwa: txt(s.nazwa), jednostka: z(s.jednostka, JEDNOSTKI),
      kat: 'Moje składniki', krok: s.krok === 0.5 ? 0.5 : 1 })),
    zakupy: tab(d.zakupy).map((x) => ({ s: id(x.s), zrodla: mapa(x.zrodla, num) })),
    ostatniaKopia: num(d.ostatniaKopia),
  };
}
