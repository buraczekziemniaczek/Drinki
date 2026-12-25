import { PRZEPISY } from './przepisy.js';
import * as L from './logika.js';
import * as baza from './baza.js';
import { SZKLA, rysunek } from './szklo.js';

const $ = (q) => document.querySelector(q);
const ekran = $('#ekran'), okno = $('#okno'), dymek = $('#dymek');
const e = (t) => String(t).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
const DZIEN = 864e5;

let stan;
let filtr = { grupa: 'teraz', szukaj: '', ulubione: false, smak: [], moc: [], baza: [], ocena: 0 };
let porcje = 1, szukajBarek = '', szkic = null, poWyborze = null, wyborNazwa = '';

/* ---------- dane ---------- */
const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('drinki-dane') : null;
let kolejka = Promise.resolve(), oTrwalosc = false;

function zapisz() {
  const kopia = structuredClone(stan);
  kolejka = kolejka.then(() => baza.zapisz(kopia)).then(() => kanal?.postMessage(1))
    .catch((b) => { console.error(b); powiedz('Nie udało się zapisać danych. Zrób kopię do pliku.'); });
  if (!oTrwalosc) { oTrwalosc = true; navigator.storage?.persist?.(); }
  return kolejka;
}
function zmien(f) { const w = f(stan); zapisz(); rysuj(); return w; }

const przepisy = () => [...PRZEPISY, ...stan.wlasne];
const przepis = (id) => przepisy().find((p) => p.id === id);
const skl = (id) => L.skladnik(stan, id);
const nazwa = (id) => e(skl(id).nazwa);
const ile = (id, n) => L.ilosc(n, skl(id).jednostka);
const duza = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const gwiazdki = (n) => (n ? `<span class="gw" aria-label="Ocena ${n} na 5">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>` : '');
const pasuje = (tekst, szukane) => L.bezOgonkow(szukane).split(/\s+/).every((s) => L.bezOgonkow(tekst).includes(s));
const alfabet = (a, b) => a.nazwa.localeCompare(b.nazwa, 'pl');

/* ---------- okno i dymek ---------- */
function otworz(html) {
  okno.innerHTML = html;
  if (!okno.open) okno.showModal();
  okno.scrollTop = 0;
}
const zamknij = () => okno.open && okno.close();
okno.addEventListener('click', (z) => { if (z.target === okno && z.clientY < okno.getBoundingClientRect().top) zamknij(); });

let zegar, dymekOd = 0;
function powiedz(tekst, przycisk, akcja, x = '') {
  zamknij();
  dymek.innerHTML = `<span>${e(tekst)}</span>${przycisk ? `<button data-a="${akcja}" data-x="${e(x)}">${e(przycisk)}</button>` : ''}`;
  dymek.hidden = false; dymekOd = Date.now();
  clearTimeout(zegar);
  if (akcja !== 'aktualizuj') zegar = setTimeout(() => { dymek.hidden = true; }, przycisk ? 9000 : 4000);
}
function pytaj(tekst, przycisk, akcja, x = '') {
  otworz(`<h2>${e(tekst)}</h2><div class="stos stopka"><button class="przycisk zly" data-a="${akcja}" data-x="${e(x)}">${e(przycisk)}</button>
    <button class="przycisk" data-a="zamknij">Anuluj</button></div>`);
}

/* ---------- drinki ---------- */
const NAZWY_GRUP = [['teraz', 'Mogę zrobić teraz'], ['zamiennik', 'Z zamien&shy;nikiem'], ['brak1', 'Brakuje 1 składnika'], ['wszystkie', 'Wszystkie']];
const ileFiltrow = () => filtr.smak.length + filtr.moc.length + filtr.baza.length + (filtr.ocena ? 1 : 0);

function przefiltrowane() {
  return przepisy().filter((p) => (!filtr.szukaj || pasuje(`${p.nazwa} ${p.skladniki.map((x) => skl(x.s).nazwa).join(' ')}`, filtr.szukaj))
    && (!filtr.ulubione || stan.ulubione.includes(p.id))
    && (!filtr.smak.length || p.smak.some((x) => filtr.smak.includes(x)))
    && (!filtr.moc.length || filtr.moc.includes(p.moc))
    && (!filtr.baza.length || filtr.baza.includes(p.baza))
    && (!filtr.ocena || (filtr.ocena < 0 ? !stan.oceny[p.id] : (stan.oceny[p.id] || 0) >= filtr.ocena)))
    .sort(alfabet).map((p) => ({ p, d: L.dopasuj(stan, p) }));
}

function etykieta(d) {
  if (d.grupa === 'teraz') return '<span class="znak">Mogę zrobić teraz</span>';
  if (d.grupa === 'zamiennik') return '<span class="znak">Z zamiennikiem</span>';
  if (d.grupa === 'brak1') {
    const b = d.braki[0];
    return `<span class="znak brak">${b.mam ? 'Za mało' : 'Brakuje'}: ${nazwa(b.s)}${b.mam ? `, brakuje ${ile(b.s, b.brakuje)}` : ''}</span>`;
  }
  return `<span class="maly">Brakuje składników: ${d.braki.length}</span>`;
}

const karta = ({ p, d }) => `<li><a class="karta" href="#/drink/${p.id}">${rysunek(p.szklo)}<div><h3>${e(p.nazwa)}</h3>
  <div class="maly">${e(p.baza)} · ${e(p.moc)} ${gwiazdki(stan.oceny[p.id])}</div>${filtr.grupa === 'teraz' ? '' : etykieta(d)}</div>
  ${stan.ulubione.includes(p.id) ? '<span class="serce" aria-label="Ulubiony">♥</span>' : ''}</a></li>`;

function listaDrinkow() {
  const w = przefiltrowane();
  const g = (id) => (id === 'wszystkie' ? w : w.filter((x) => x.d.grupa === id));
  const widoczne = g(filtr.grupa);
  const zawezone = filtr.szukaj || filtr.ulubione || ileFiltrow();
  const puste = zawezone ? '<p>Nic nie pasuje do wyszukiwania i filtrów.</p><button class="przycisk" data-a="czysc">Wyczyść filtry</button>'
    : filtr.grupa === 'teraz' ? '<p>Dodaj do barku to, co masz w domu, a pokażę, co z tego zrobisz.</p><a class="glowny" href="#/barek">Przejdź do barku</a>'
      : '<p>W tej grupie nie ma teraz żadnego drinka.</p>';
  return `<div class="grupy">${NAZWY_GRUP.map(([id, n]) => `<button data-a="grupa" data-x="${id}" aria-pressed="${filtr.grupa === id}"><b>${g(id).length}</b>${n}</button>`).join('')}</div>
    ${widoczne.length ? `<ul class="lista">${widoczne.map(karta).join('')}</ul>` : `<div class="puste">${puste}</div>`}`;
}

const ekranDrinki = () => `<div class="gora"><h1>Drinki</h1><button class="przycisk" style="width:auto" data-a="losuj">Losuj drinka</button></div>
  <input type="search" id="szukaj" placeholder="Szukaj drinka lub składnika" aria-label="Szukaj drinka lub składnika" value="${e(filtr.szukaj)}">
  <div class="chipy"><button class="chip" data-a="filtry" aria-pressed="${!!ileFiltrow()}">Filtry${ileFiltrow() ? ` (${ileFiltrow()})` : ''}</button>
  <button class="chip" data-a="tylkoUlubione" aria-pressed="${filtr.ulubione}">♥ Ulubione</button></div>
  <div id="lista">${listaDrinkow()}</div>`;

function oknoFiltrow() {
  const g = (tyt, pole, op) => `<h3>${tyt}</h3><div class="chipy">${op.map((o) => `<button class="chip" data-a="filtr" data-x="${pole}:${o}" aria-pressed="${filtr[pole].includes(o)}">${duza(o)}</button>`).join('')}</div>`;
  const y = okno.open ? okno.scrollTop : 0;
  otworz(`<h2>Filtry</h2>${g('Smak', 'smak', L.SMAKI)}${g('Moc', 'moc', L.MOCE)}${g('Alkohol bazowy', 'baza', L.BAZY)}
    <h3>Moja ocena</h3><div class="chipy">${[[5, '5 ★'], [4, 'od 4 ★'], [3, 'od 3 ★'], [-1, 'Bez oceny']].map(([n, t]) => `<button class="chip" data-a="filtrOcena" data-x="${n}" aria-pressed="${filtr.ocena === n}">${t}</button>`).join('')}</div>
    <div class="rzad stopka"><button class="przycisk" data-a="czysc">Wyczyść</button><button class="glowny" data-a="zamknij">Pokaż (${przefiltrowane().length})</button></div>`);
  okno.scrollTop = y;
}

let ostatnioLosowany;
function losuj() {
  let pula = przepisy().filter((p) => L.dopasuj(stan, p).grupa === 'teraz');
  if (!pula.length) return powiedz('Z tego, co masz w barku, nie zrobisz teraz żadnego drinka.');
  if (pula.length > 1) pula = pula.filter((p) => p.id !== ostatnioLosowany);
  const p = pula[Math.floor(Math.random() * pula.length)];
  ostatnioLosowany = p.id;
  otworz(`<div class="naglowek">${rysunek(p.szklo)}<p class="maly">Dziś wypada</p><h1>${e(p.nazwa)}</h1><p class="maly">${e(p.baza)} · ${e(p.moc)} · ${p.smak.map(e).join(', ')}</p></div>
    <div class="stos stopka"><button class="glowny" data-a="idz" data-x="#/drink/${p.id}">Otwórz przepis</button><button class="przycisk" data-a="losuj">Losuj jeszcze raz</button></div>`);
}

/* ---------- karta drinka ---------- */
function wierszSkladnika(w) {
  const n = nazwa(w.s);
  const opis = {
    zawsze: '<small>zawsze mam</small>',
    mam: `<small>mam ${ile(w.s, stan.barek[w.s] || 0)}</small>`,
    opcja: '<small>opcjonalnie, nie odejmuję z barku</small>',
    zamiennik: w.uzyj && `<small class="zam">Zamiennik: ${nazwa(w.uzyj.s)}, ${ile(w.uzyj.s, w.uzyj.ile)}</small>`,
    brak: `<small class="zle">${w.mam ? `Za mało, brakuje ${ile(w.s, w.brakuje)}` : 'Nie mam'}</small>`,
  }[w.stan];
  return `<div class="wiersz"><div>${n}${opis}</div><strong>${ile(w.s, w.ile)}</strong></div>`;
}

function ekranDrink(id) {
  const p = przepis(id);
  if (!p) return `<div class="gora"><button class="kolo" data-a="wstecz" aria-label="Wstecz">‹</button><h1>Nie ma takiego drinka</h1></div>`;
  const d = L.dopasuj(stan, p, porcje);
  const razy = L.zrobione(stan, id), ulub = stan.ulubione.includes(id);
  const zam = d.wiersze.filter((w) => w.zamienniki.length);
  const doKupienia = d.wiersze.some((w) => w.stan === 'brak' || w.stan === 'zamiennik');
  const ostatnie = stan.historia.findLast((h) => h.drinkId === id);
  return `<div class="gora"><button class="kolo" data-a="wstecz" aria-label="Wstecz">‹</button><span style="flex:1"></span>
    <button class="kolo" data-a="ulubiony" data-x="${id}" aria-pressed="${ulub}" aria-label="Ulubiony">${ulub ? '♥' : '♡'}</button></div>
  <div class="naglowek">${rysunek(p.szklo)}<h1>${e(p.nazwa)}</h1><p class="maly">${e(p.baza)} · ${e(p.moc)}${p.smak.length ? ` · ${p.smak.map(e).join(', ')}` : ''}</p><p>${duza(e(p.szklo))}</p></div>
  <div class="porcje"><button class="kolo" data-a="porcje" data-x="-1" aria-label="Mniej porcji" ${porcje === 1 ? 'disabled' : ''}>−</button>
    <span><b>${porcje}</b>${porcje === 1 ? 'porcja' : porcje < 5 ? 'porcje' : 'porcji'}</span>
    <button class="kolo" data-a="porcje" data-x="1" aria-label="Więcej porcji" ${porcje === 10 ? 'disabled' : ''}>+</button></div>
  <h2>Składniki</h2>${d.wiersze.map(wierszSkladnika).join('')}
  <div class="stos" style="margin-top:18px">
    <button class="glowny" data-a="zrobilem" data-x="${id}" ${d.braki.length ? 'disabled' : ''}>${d.braki.length ? 'Brakuje składników' : 'Zrobiłem'}</button>
    ${doKupienia ? `<button class="przycisk" data-a="braki" data-x="${id}">Dodaj braki do zakupów</button>` : ''}</div>
  ${razy ? `<div class="pole"><p>Zrobione: ${razy}×, ostatnio ${data(ostatnie.kiedy)}</p><div class="rzad">
    <button class="przycisk" data-a="ocen" data-x="${id}">${gwiazdki(stan.oceny[id]) || 'Oceń'}</button>
    <button class="przycisk" data-a="pytajCofnij" data-x="${ostatnie.id}">Cofnij ostatnie</button></div></div>` : ''}
  <h2>Przygotowanie</h2><ol class="kroki">${p.kroki.map((k) => `<li>${e(k)}</li>`).join('')}</ol>
  ${p.dekoracja ? `<p><span class="maly">Dekoracja:</span> ${e(p.dekoracja)}</p>` : ''}
  ${porcje > 2 ? '<p class="maly">Przy większej liczbie porcji wstrząsaj lub mieszaj partiami po 2.</p>' : ''}
  ${zam.length ? `<h2>Zamienniki</h2>${zam.map((w) => `<div class="wiersz"><div>${nazwa(w.s)}<small>${w.zamienniki.map((z) => `${nazwa(z.s)}, ${ile(z.s, z.ile)}`).join('<br>')}</small></div></div>`).join('')}` : ''}
  ${p.wlasny ? `<div class="rzad" style="margin-top:24px"><a class="przycisk" href="#/edytor/${id}">Edytuj</a><button class="przycisk zly" data-a="pytajUsun" data-x="${id}">Usuń</button></div>`
    : `<p class="maly" style="margin:24px 0 12px">${p.iba === null ? 'Klasyczne proporcje, bez osobnej receptury IBA.' : `Proporcje według IBA, na 1 porcję. ${e(p.iba)}`}</p>
      <button class="przycisk" data-a="kopiuj" data-x="${id}">Zrób własną wersję</button>`}`;
}
const data = (t) => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

function oknoOceny(id, wpis) {
  const o = stan.oceny[id] || 0;
  otworz(`<h2>${wpis ? 'Na zdrowie! Jak smakowało?' : 'Twoja ocena'}</h2><p>${e(przepis(id).nazwa)}</p>
    <div class="gwiazdki">${[1, 2, 3, 4, 5].map((n) => `<button data-a="ocena" data-x="${id}:${n}" aria-label="Ocena ${n}">${n <= o ? '★' : '☆'}</button>`).join('')}</div>
    <div class="stos stopka">${!wpis && o ? `<button class="przycisk" data-a="ocena" data-x="${id}:0">Usuń ocenę</button>` : ''}
    <button class="przycisk" data-a="zamknij">${wpis ? 'Pomiń' : 'Anuluj'}</button>
    ${wpis ? `<button class="przycisk" data-a="cofnij" data-x="${wpis.id}">Cofnij wykonanie</button>` : ''}</div>`);
}

/* ---------- barek ---------- */
const wBarku = () => Object.keys(stan.barek).map(skl).sort(alfabet);
const skok = (s) => (s.jednostka === 'szt' ? s.krok || 1 : s.jednostka === 'g' ? 10 : 50);

function listaBarku() {
  const moje = wBarku().filter((s) => pasuje(s.nazwa, szukajBarek));
  const inne = szukajBarek ? L.wszystkieSkladniki(stan).filter((s) => !(s.id in stan.barek) && pasuje(s.nazwa, szukajBarek)).sort(alfabet) : [];
  const kat = new Map();
  moje.forEach((s) => kat.set(s.kat, [...(kat.get(s.kat) || []), s]));
  const kolej = [...new Set(L.wszystkieSkladniki(stan).map((s) => s.kat))];
  return [...kat].sort((a, b) => kolej.indexOf(a[0]) - kolej.indexOf(b[0])).map(([k, l]) => `<h2>${e(k)}</h2>${l.map((s) => {
    const n = stan.barek[s.id], z = stan.zawsze.includes(s.id);
    return `<div class="wiersz"><div>${e(s.nazwa)}</div>${z ? `<button class="ilosc" data-a="iloscBarek" data-x="${s.id}">zawsze mam</button>` : `
      <button class="kolo" data-a="krok" data-x="${s.id}:-1" aria-label="Odejmij: ${e(s.nazwa)}">−</button>
      <button class="ilosc ${n ? '' : 'zero'}" data-a="iloscBarek" data-x="${s.id}" aria-label="Zmień ilość: ${e(s.nazwa)}, ${ile(s.id, n)}">${ile(s.id, n)}</button>
      <button class="kolo" data-a="krok" data-x="${s.id}:1" aria-label="Dodaj: ${e(s.nazwa)}">+</button>`}</div>`;
  }).join('')}`).join('')
  + (inne.length ? `<h2>Dodaj do barku</h2>${inne.map((s) => `<button class="wiersz przel" data-a="iloscBarek" data-x="${s.id}"><span>${e(s.nazwa)}</span><span class="serce">Dodaj</span></button>`).join('')}` : '')
  + (!moje.length && !inne.length ? `<div class="puste">${szukajBarek ? `<p>Nie znam składnika „${e(szukajBarek)}”.</p>` : '<p>Barek jest pusty. Dodaj pierwszą rzecz, którą masz w domu.</p>'}</div>` : '');
}
const ekranBarek = () => `<div class="gora"><h1>Mój barek</h1><button class="glowny" style="width:auto" data-a="dodajBarek">Dodaj</button></div>
  <input type="search" id="szukaj-barek" placeholder="Szukaj składnika" aria-label="Szukaj składnika" value="${e(szukajBarek)}"><div id="lista">${listaBarku()}</div>`;

/* Wspólne okno ilości: tryb "barek" ustawia stan, "kupione" dokłada, "zakupy" ustawia potrzebną ilość. */
function oknoIlosci(tryb, id) {
  const s = skl(id), jest = id in stan.barek;
  const start = tryb === 'barek' ? stan.barek[id] || '' : tryb === 'zakupy' ? L.ileKupic(stan.zakupy.find((z) => z.s === id) || { zrodla: {} }) || '' : '';
  const szybkie = s.jednostka === 'ml' ? [100, 500, 700, 1000] : s.jednostka === 'g' ? [50, 100, 500, 1000] : s.krok === 0.5 ? [0.5, 1, 2, 5] : [1, 5, 10, 20];
  otworz(`<form data-f="ilosc" data-x="${tryb}:${id}"><h2>${tryb === 'kupione' ? 'Kupione: ' : ''}${e(s.nazwa)}</h2>
    <label>${{ barek: 'Ile masz', kupione: 'Ile kupiłeś (dodam do barku)', zakupy: 'Ile kupić' }[tryb]} (${s.jednostka === 'szt' ? 'sztuki' : s.jednostka})
    <input name="ile" inputmode="decimal" autocomplete="off" value="${String(start).replace('.', ',')}" autofocus></label>
    <div class="chipy">${szybkie.map((n) => `<button type="button" class="chip" data-a="dosumuj" data-x="${n}">+${n === 0.5 ? '½' : n}</button>`).join('')}<button type="button" class="chip" data-a="dosumuj" data-x="0">Wyzeruj</button></div>
    ${s.krok === 0.5 ? '<p class="maly">Owoce liczę połówkami.</p>' : ''}<p class="znak brak" id="blad"></p>
    <div class="stos stopka"><button class="glowny">${tryb === 'kupione' ? 'Dodaj do barku' : 'Zapisz'}</button>
    ${tryb === 'barek' && jest ? `<button type="button" class="przycisk zly" data-a="usunBarek" data-x="${id}">Usuń z barku</button>` : ''}
    <button type="button" class="przycisk" data-a="zamknij">Anuluj</button></div></form>`);
}

/* ---------- wybór i tworzenie składnika ---------- */
function wybierz(tytul, f) {
  poWyborze = f; wyborNazwa = '';
  otworz(`<h2>${e(tytul)}</h2><input type="search" id="szukaj-wybor" placeholder="Szukaj składnika" aria-label="Szukaj składnika" autocomplete="off">
    <div class="wyniki">${wyniki()}</div><div class="stopka"><button class="przycisk" data-a="zamknij">Anuluj</button></div>`);
}
function wyniki() {
  const l = L.wszystkieSkladniki(stan).filter((s) => pasuje(s.nazwa, wyborNazwa)).sort(alfabet);
  const t = wyborNazwa.trim();
  const nowy = t && !l.some((s) => L.bezOgonkow(s.nazwa) === L.bezOgonkow(t));
  return l.map((s) => `<button class="wiersz przel" data-a="wybrano" data-x="${s.id}"><span>${e(s.nazwa)}</span></button>`).join('')
    + (nowy ? `<button class="przycisk" style="margin-top:12px" data-a="nowySkladnik">Dodaj nowy: ${e(t)}</button>` : '');
}
function oknoNowySkladnik() {
  otworz(`<form data-f="nowySkladnik"><h2>Nowy składnik</h2><label>Nazwa (ogólny rodzaj, bez marki)<input name="nazwa" maxlength="60" required value="${e(wyborNazwa.trim())}"></label>
    <label>Jak liczyć<select name="jednostka"><option value="ml">w ml</option><option value="szt">w sztukach</option><option value="pol">w połówkach sztuk (owoce)</option><option value="g">w gramach</option></select></label>
    <div class="stos stopka"><button class="glowny">Dodaj składnik</button><button type="button" class="przycisk" data-a="zamknij">Anuluj</button></div></form>`);
}

/* ---------- zakupy ---------- */
function ekranZakupy() {
  const h = L.podpowiedzZakupu(stan, przepisy())[0];
  const naLiscie = h && stan.zakupy.some((z) => z.s === h.s);
  return `<div class="gora"><h1>Zakupy</h1><button class="glowny" style="width:auto" data-a="dodajZakup">Dodaj</button></div>
  ${stan.zakupy.length ? stan.zakupy.map((z) => { const n = L.ileKupic(z); return `<div class="wiersz"><div>${nazwa(z.s)}<small>${n ? `potrzebne: ${ile(z.s, n)}` : 'dowolna ilość'}</small></div>
    <button class="kolo" data-a="usunZakup" data-x="${z.s}" aria-label="Usuń z listy: ${nazwa(z.s)}">×</button>
    <button class="ilosc" data-a="kupione" data-x="${z.s}">Kupione</button></div>`; }).join('') : '<div class="puste"><p>Lista jest pusta. Dodaj coś ręcznie albo dodaj braki z przepisu.</p></div>'}
  <div class="pole"><h2>Najlepszy zakup</h2>${h ? `<h3>${duza(nazwa(h.s))}</h3><p>Odblokuje drinki: ${h.drinki.length}</p>
    <div class="chipy">${h.drinki.map((p) => `<a class="chip" href="#/drink/${p.id}">${e(p.nazwa)}</a>`).join('')}</div>
    <button class="przycisk" data-a="podpowiedz" data-x="${h.s}" ${naLiscie ? 'disabled' : ''}>${naLiscie ? 'Jest na liście' : 'Dodaj do zakupów'}</button>`
    : '<p class="maly">Żaden pojedynczy zakup nie odblokuje teraz nowego drinka. Uzupełnij barek, a podpowiem więcej.</p>'}</div>`;
}

/* ---------- więcej ---------- */
const link = (href, t, opis = '') => `<a class="wiersz" href="${href}"><div>${t}${opis ? `<small>${opis}</small>` : ''}</div><span class="serce">›</span></a>`;
const ktoraKopia = () => (stan.ostatniaKopia ? `ostatnia: ${data(stan.ostatniaKopia)}` : 'jeszcze nie zrobiona');
const czasNaKopie = () => (Object.keys(stan.barek).length || stan.wlasne.length) && Date.now() - stan.ostatniaKopia > 30 * DZIEN;
const ekranWiecej = () => `<h1>Więcej</h1>
  ${czasNaKopie() ? '<div class="pole"><h2>Zrób kopię danych</h2><p>Dane są tylko w tym telefonie. Znikną, jeśli wyczyścisz dane Chrome albo zgubisz telefon.</p><button class="glowny" data-a="eksport">Zapisz kopię do pliku</button></div>' : ''}
  <h2>Moje</h2>${link('#/moje', 'Własne przepisy', `liczba: ${stan.wlasne.length}`)}${link('#/zawsze', 'Zawsze mam', stan.zawsze.map(nazwa).join(', ') || 'nic nie wybrano')}${link('#/historia', 'Historia', `zrobione drinki: ${stan.historia.length}`)}
  <h2>Kopia danych</h2><p class="maly">Kopia ${ktoraKopia()}</p><div class="stos"><button class="przycisk" data-a="eksport">Zapisz kopię do pliku</button><button class="przycisk" data-a="import">Wczytaj kopię z pliku</button></div>
  <p class="maly" id="trwalosc" style="margin-top:16px"></p>`;

function ekranZawsze() {
  const ids = new Set([...['lod', 'woda', 'sol', 'cukier'], ...stan.zawsze, ...Object.keys(stan.barek)]);
  return `${powrot('Zawsze mam')}<p class="maly">Lista rzeczy z Twojego barku. Zaznaczone są zawsze dostępne: nie liczę ich ilości i nie odejmuję.</p>
  ${[...ids].map(skl).sort(alfabet).map((s) => `<button class="wiersz przel" role="switch" aria-checked="${stan.zawsze.includes(s.id)}" data-a="zawsze" data-x="${s.id}"><span>${e(s.nazwa)}</span><span class="suwak"></span></button>`).join('')}`;
}
const powrot = (t) => `<div class="gora"><button class="kolo" data-a="wstecz" aria-label="Wstecz">‹</button><h1>${t}</h1></div>`;
const ekranMoje = () => `${powrot('Własne przepisy')}<a class="glowny" href="#/edytor/nowy" style="margin-bottom:16px">Dodaj przepis</a>
  ${stan.wlasne.length ? `<ul class="lista">${[...stan.wlasne].sort(alfabet).map((p) => karta({ p, d: L.dopasuj(stan, p) })).join('')}</ul>` : '<div class="puste"><p>Nie masz jeszcze własnych przepisów. Możesz też otworzyć dowolny drink i wybrać „Zrób własną wersję”.</p></div>'}
  ${stan.wlasneSkladniki.length ? `<h2>Własne składniki</h2>${stan.wlasneSkladniki.map((s) => `<div class="wiersz"><div>${e(s.nazwa)}</div><button class="kolo" data-a="usunSkladnik" data-x="${s.id}" aria-label="Usuń składnik: ${e(s.nazwa)}">×</button></div>`).join('')}` : ''}`;
const ekranHistoria = () => `${powrot('Historia')}${stan.historia.length ? [...stan.historia].reverse().map((h) => `<div class="wiersz"><div>${e(h.nazwa)}<small>${data(h.kiedy)}, porcje: ${h.porcje}</small></div>
  ${L.moznaCofnac(stan, h) ? `<button class="ilosc" data-a="pytajCofnij" data-x="${h.id}">Cofnij</button>` : ''}</div>`).join('') : '<div class="puste"><p>Tu pojawią się zrobione drinki.</p></div>'}`;

/* ---------- edytor ---------- */
function ekranEdytor(id) {
  if (!szkic || szkic.klucz !== id) {
    const p = id === 'nowy' ? null : stan.wlasne.find((x) => x.id === id);
    if (id !== 'nowy' && !p) return powrot('Nie ma takiego przepisu');
    szkic = { klucz: id, ...structuredClone(p || { nazwa: '', baza: 'gin', moc: 'średni', smak: [], szklo: 'niska szklanka', skladniki: [], kroki: [], dekoracja: '' }) };
    szkic.skladniki.forEach((s) => { s.ile = String(s.ile).replace('.', ','); (s.zam ||= []).forEach((z) => { z.ile = String(z.ile).replace('.', ','); }); });
    szkic.kroki = szkic.kroki.join('\n');
  }
  const op = (l, w) => l.map((o) => `<option ${o === w ? 'selected' : ''}>${e(o)}</option>`).join('');
  const jedn = (x) => ({ szt: 'szt.' })[skl(x).jednostka] || skl(x).jednostka;
  return `${powrot(id === 'nowy' ? 'Nowy przepis' : 'Edycja przepisu')}<form data-f="przepis" novalidate>
    <label>Nazwa<input data-p="nazwa" maxlength="80" value="${e(szkic.nazwa)}"></label>
    <label>Alkohol bazowy<select data-p="baza">${op(L.BAZY, szkic.baza)}</select></label>
    <label>Moc<select data-p="moc">${op(L.MOCE, szkic.moc)}</select></label>
    <label>Szkło<select data-p="szklo">${op(Object.keys(SZKLA), szkic.szklo)}</select></label>
    <h2>Smak</h2><div class="chipy">${L.SMAKI.map((s) => `<button type="button" class="chip" data-a="smak" data-x="${s}" aria-pressed="${szkic.smak.includes(s)}">${duza(s)}</button>`).join('')}</div>
    <h2>Składniki na 1 porcję</h2><div class="stos">${szkic.skladniki.map((s, i) => `<div class="skl-ed"><div class="rzad"><strong>${nazwa(s.s)}</strong><button type="button" class="kolo" data-a="edUsun" data-x="${i}" aria-label="Usuń: ${nazwa(s.s)}">×</button></div>
      <label>Ilość (${jedn(s.s)})<input data-p="ile:${i}" inputmode="decimal" value="${e(s.ile)}"></label>
      <div class="chipy"><button type="button" class="chip" data-a="edOpcja" data-x="${i}" aria-pressed="${!!s.opcja}">Opcjonalny</button><button type="button" class="chip" data-a="edZam" data-x="${i}">+ Zamiennik</button></div>
      ${s.zam.map((z, j) => `<div class="rzad"><label>Zamiennik: ${nazwa(z.s)} (${jedn(z.s)})<input data-p="ile:${i}:${j}" inputmode="decimal" value="${e(z.ile)}"></label><button type="button" class="kolo" data-a="edUsun" data-x="${i}:${j}" aria-label="Usuń zamiennik: ${nazwa(z.s)}">×</button></div>`).join('')}</div>`).join('')}
    <button type="button" class="przycisk" data-a="edDodaj">Dodaj składnik</button></div>
    <p class="maly">Typowe zamienniki, np. koniak i brandy, działają same. Tu dopisz tylko dodatkowe.</p>
    <label>Kroki (każdy w nowej linii)<textarea data-p="kroki" rows="5" maxlength="4000">${e(szkic.kroki)}</textarea></label>
    <label>Dekoracja<input data-p="dekoracja" maxlength="200" value="${e(szkic.dekoracja)}"></label>
    <div class="stopka" style="margin-top:20px"><button class="glowny">Zapisz przepis</button></div></form>`;
}
function zapiszPrzepis() {
  if (!szkic.nazwa.trim()) return powiedz('Wpisz nazwę drinka.');
  if (!szkic.skladniki.some((s) => !s.opcja)) return powiedz('Dodaj przynajmniej jeden wymagany składnik.');
  const skladniki = [];
  for (const s of szkic.skladniki) {
    const poz = [s, ...s.zam].map((x) => ({ s: x.s, ile: L.liczba(x.ile) }));
    const zly = poz.find((x) => !(x.ile > 0));
    if (zly) return powiedz(`Popraw ilość: ${skl(zly.s).nazwa}.`);
    poz.forEach((x) => { if (skl(x.s).jednostka === 'szt') x.ile = L.doKroku(skl(x.s), x.ile); });
    skladniki.push({ ...poz[0], opcja: !!s.opcja, zam: poz.slice(1) });
  }
  const id = szkic.klucz === 'nowy' ? L.nowyId('moj') : szkic.klucz;
  const p = { id, wlasny: true, nazwa: szkic.nazwa.trim(), baza: szkic.baza, moc: szkic.moc, smak: szkic.smak, szklo: szkic.szklo,
    dekoracja: szkic.dekoracja.trim(), kroki: szkic.kroki.split('\n').map((k) => k.trim()).filter(Boolean), skladniki };
  const i = stan.wlasne.findIndex((x) => x.id === id);
  if (i < 0) stan.wlasne.push(p); else stan.wlasne[i] = p;
  szkic = null;
  zapisz();
  location.replace(`#/drink/${id}`);
  powiedz('Przepis zapisany.');
}

/* ---------- kopia ---------- */
async function eksport() {
  await kolejka;
  const teraz = Date.now();
  const dane = { ...stan, ostatniaKopia: teraz };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ aplikacja: 'drinki', dane }, null, 1)], { type: 'application/json' }));
  a.download = `drinki-kopia-${new Date(teraz).toLocaleDateString('sv')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  zmien((s) => { s.ostatniaKopia = teraz; });
  powiedz('Kopia trafiła do folderu Pobrane.');
}
let doWczytania;
function importuj() {
  const p = document.createElement('input');
  p.type = 'file'; p.accept = '.json,application/json';
  p.onchange = async () => {
    try {
      let j;
      try { j = JSON.parse(await p.files[0].text()); } catch { throw new Error('Tego pliku nie da się odczytać.'); }
      doWczytania = L.sprawdzKopie(j);
      const d = doWczytania;
      pytaj(`Zastąpić obecne dane? W kopii: składniki w barku ${Object.keys(d.barek).length}, własne przepisy ${d.wlasne.length}, zrobione drinki ${d.historia.length}.`, 'Zastąp dane', 'wczytaj');
    } catch (b) { powiedz(`${b.message} Nic nie zmieniłem.`); }
  };
  p.click();
}

/* ---------- akcje ---------- */
const przelacz = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
const odswiezListe = () => { $('#lista').innerHTML = listaDrinkow(); };
const A = {
  zamknij, losuj, filtry: oknoFiltrow, eksport, import: importuj, nowySkladnik: oknoNowySkladnik,
  wstecz: () => (history.length > 1 && bylaNawigacja ? history.back() : (location.hash = '#/drinki')),
  idz: (x) => { zamknij(); location.hash = x; },
  grupa: (x) => { filtr.grupa = x; odswiezListe(); },
  tylkoUlubione: () => { filtr.ulubione = !filtr.ulubione; rysuj(); },
  filtr: (x) => { const [k, w] = x.split(':'); filtr[k] = przelacz(filtr[k], w); rysuj(); oknoFiltrow(); },
  filtrOcena: (x) => { filtr.ocena = filtr.ocena === +x ? 0 : +x; rysuj(); oknoFiltrow(); },
  czysc: () => { filtr = { grupa: filtr.grupa, szukaj: '', ulubione: false, smak: [], moc: [], baza: [], ocena: 0 }; zamknij(); rysuj(); },
  ulubiony: (id) => zmien((s) => { s.ulubione = przelacz(s.ulubione, id); }),
  porcje: (x) => { porcje = Math.min(10, Math.max(1, porcje + +x)); rysuj(); },
  zrobilem: (id) => { const w = zmien((s) => L.zrobilem(s, przepis(id), porcje)); if (w) oknoOceny(id, w); },
  ocen: (id) => oknoOceny(id),
  ocena: (x) => { const [id, n] = x.split(':'); zamknij(); zmien((s) => L.ocen(s, id, +n)); powiedz(+n ? 'Ocena zapisana.' : 'Ocena usunięta.'); },
  pytajCofnij: (id) => { const h = stan.historia.find((x) => x.id === id); pytaj(`Cofnąć wykonanie: ${h.nazwa}? Składniki wrócą do barku, a ocena dodana po tym wykonaniu zniknie.`, 'Cofnij wykonanie', 'cofnij', id); },
  cofnij: (id) => { zamknij(); if (zmien((s) => L.cofnij(s, id))) powiedz('Cofnięte. Składniki wróciły do barku.'); },
  braki: (id) => {
    const d = L.dopasuj(stan, przepis(id), porcje);
    const l = d.wiersze.filter((w) => w.stan === 'brak' || w.stan === 'zamiennik');
    zmien((s) => l.forEach((w) => L.doZakupow(s, w.s, w.stan === 'brak' ? w.brakuje : Math.max(0, w.ile - (s.barek[w.s] || 0)) || w.ile, id)));
    powiedz(`Dodane do zakupów: ${l.map((w) => skl(w.s).nazwa).join(', ')}.`, 'Zakupy', 'idz', '#/zakupy');
  },
  krok: (x) => { const [id, k] = x.split(':'); zmien((s) => { s.barek[id] = Math.max(0, Math.round((s.barek[id] + k * skok(skl(id))) * 100) / 100); }); },
  iloscBarek: (id) => oknoIlosci('barek', id),
  dodajBarek: () => wybierz('Dodaj do barku', (id) => oknoIlosci('barek', id)),
  usunBarek: (id) => { zamknij(); zmien((s) => { delete s.barek[id]; }); },
  dosumuj: (x) => { const p = okno.querySelector('[name=ile]'); p.value = +x ? String((L.liczba(p.value) || 0) + +x).replace('.', ',') : '0'; },
  wybrano: (id) => poWyborze(id),
  dodajZakup: () => wybierz('Dodaj do zakupów', (id) => { zamknij(); zmien((s) => { if (!s.zakupy.some((z) => z.s === id)) L.doZakupow(s, id, 0); }); }),
  podpowiedz: (id) => zmien((s) => L.doZakupow(s, id, 0)),
  usunZakup: (id) => zmien((s) => { s.zakupy = s.zakupy.filter((z) => z.s !== id); }),
  kupione: (id) => oknoIlosci('kupione', id),
  zawsze: (id) => zmien((s) => { s.zawsze = przelacz(s.zawsze, id); }),
  kopiuj: (id) => {
    const p = structuredClone(przepis(id)), nowy = L.nowyId('moj');
    delete p.iba;
    p.skladniki.forEach((s) => { s.opcja = !!s.opcja; s.zam ||= []; });
    stan.wlasne.push({ ...p, id: nowy, nazwa: `${p.nazwa} (moja wersja)`, wlasny: true });
    zapisz(); location.hash = `#/edytor/${nowy}`;
  },
  pytajUsun: (id) => pytaj(`Usunąć przepis ${przepis(id).nazwa}? Znikną też jego ocena i ulubione.`, 'Usuń przepis', 'usunPrzepis', id),
  usunPrzepis: (id) => {
    zamknij();
    stan.wlasne = stan.wlasne.filter((p) => p.id !== id);
    stan.ulubione = stan.ulubione.filter((x) => x !== id);
    delete stan.oceny[id];
    zapisz(); location.replace('#/moje');
  },
  usunSkladnik: (id) => {
    if (stan.wlasne.some((p) => p.skladniki.some((s) => s.s === id || s.zam.some((z) => z.s === id)))) return powiedz('Ten składnik jest w Twoim przepisie. Najpierw usuń go z przepisu.');
    if (stan.historia.some((h) => id in h.zuzyte)) return powiedz('Ten składnik jest w historii zrobionych drinków, więc musi zostać.');
    pytaj(`Usunąć składnik ${skl(id).nazwa}? Zniknie też z barku i zakupów.`, 'Usuń składnik', 'usunSkladnikOk', id);
  },
  usunSkladnikOk: (id) => { zamknij(); zmien((s) => {
    s.wlasneSkladniki = s.wlasneSkladniki.filter((x) => x.id !== id); delete s.barek[id];
    s.zakupy = s.zakupy.filter((z) => z.s !== id); s.zawsze = s.zawsze.filter((z) => z !== id);
  }); },
  smak: (x) => { szkic.smak = przelacz(szkic.smak, x); rysuj(); },
  edDodaj: () => wybierz('Dodaj składnik', (id) => {
    if (szkic.skladniki.some((s) => s.s === id)) return powiedz('Ten składnik już jest w przepisie.');
    szkic.skladniki.push({ s: id, ile: '', zam: [] }); zamknij(); rysuj();
  }),
  edZam: (i) => wybierz('Wybierz zamiennik', (id) => {
    const s = szkic.skladniki[i];
    if (s.s === id || s.zam.some((z) => z.s === id)) return powiedz('Ten składnik już tu jest.');
    s.zam.push({ s: id, ile: '' }); zamknij(); rysuj();
  }),
  edOpcja: (i) => { szkic.skladniki[i].opcja = !szkic.skladniki[i].opcja; rysuj(); },
  edUsun: (x) => { const [i, j] = x.split(':'); if (j) szkic.skladniki[i].zam.splice(j, 1); else szkic.skladniki.splice(i, 1); rysuj(); },
  wczytaj: () => { zamknij(); stan = doWczytania; szkic = null; zapisz(); rysuj(); powiedz('Dane wczytane z kopii.'); },
  aktualizuj: () => { dymek.hidden = true; czekajacy?.postMessage('aktualizuj'); },
};

document.addEventListener('click', (z) => {
  const b = z.target.closest('[data-a]');
  if (!b || b.disabled) return;
  if (dymek.contains(b)) dymek.hidden = true;
  A[b.dataset.a](b.dataset.x);
});

document.addEventListener('input', ({ target: t }) => {
  if (t.id === 'szukaj') { filtr.szukaj = t.value.trim(); odswiezListe(); }
  else if (t.id === 'szukaj-barek') { szukajBarek = t.value.trim(); $('#lista').innerHTML = listaBarku(); }
  else if (t.id === 'szukaj-wybor') { wyborNazwa = t.value; okno.querySelector('.wyniki').innerHTML = wyniki(); }
  else if (t.dataset.p && szkic) {
    const [p, i, j] = t.dataset.p.split(':');
    if (p !== 'ile') szkic[p] = t.value;
    else (j ? szkic.skladniki[i].zam[j] : szkic.skladniki[i]).ile = t.value;
  }
});

document.addEventListener('submit', (z) => {
  z.preventDefault();
  const f = z.target;
  if (f.dataset.f === 'przepis') return zapiszPrzepis();
  if (f.dataset.f === 'nowySkladnik') {
    const n = f.nazwa.value.trim(), j = f.jednostka.value;
    if (!n) return;
    const jest = L.wszystkieSkladniki(stan).find((s) => L.bezOgonkow(s.nazwa) === L.bezOgonkow(n));
    const id = jest?.id || L.nowyId('skl');
    if (!jest) zmien((s) => s.wlasneSkladniki.push({ id, nazwa: n, jednostka: j === 'pol' ? 'szt' : j, kat: 'Moje składniki', krok: j === 'pol' ? 0.5 : 1 }));
    return poWyborze(id);
  }
  const [tryb, id] = f.dataset.x.split(':'), s = skl(id);
  let n = L.liczba(f.ile.value);
  if (s.jednostka === 'szt') n = Math.round(n / s.krok) * s.krok;
  if (Number.isNaN(n) || (tryb === 'kupione' && !n)) { f.querySelector('#blad').textContent = 'Wpisz ilość, na przykład 700 albo 1,5.'; return; }
  zamknij();
  zmien((st) => { if (tryb === 'kupione') L.kupione(st, id, n); else st.barek[id] = n; });
  if (tryb === 'kupione') powiedz(`${duza(s.nazwa)}: dodane do barku.`);
});

/* ---------- nawigacja ---------- */
const EKRANY = { drinki: ekranDrinki, drink: ekranDrink, barek: ekranBarek, zakupy: ekranZakupy, wiecej: ekranWiecej, zawsze: ekranZawsze, moje: ekranMoje, historia: ekranHistoria, edytor: ekranEdytor };
const MENU = { drink: 'drinki', zawsze: 'wiecej', moje: 'wiecej', historia: 'wiecej', edytor: 'wiecej' };
const przewiniecia = {};
let tutaj, bylaNawigacja = false;

function rysuj() {
  const [, nazwaEkranu, x] = location.hash.split('/');
  const n = EKRANY[nazwaEkranu] ? nazwaEkranu : 'drinki';
  ekran.innerHTML = EKRANY[n](x);
  document.querySelectorAll('#menu a').forEach((a) => {
    if (a.hash === `#/${MENU[n] || n}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const b = $('#ile-zakupow');
  b.textContent = stan.zakupy.length; b.hidden = !stan.zakupy.length;
  if (n === 'wiecej') navigator.storage?.persisted?.().then((t) => {
    const p = $('#trwalosc');
    if (p) p.textContent = t ? 'Telefon chroni zapisane dane przed automatycznym usunięciem.' : 'Zainstaluj aplikację na ekranie głównym, żeby telefon lepiej chronił dane.';
  });
}
window.addEventListener('scroll', () => { if (tutaj === location.hash) przewiniecia[tutaj] = scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  bylaNawigacja = true;
  if (Date.now() - dymekOd > 300 && !dymek.querySelector('[data-a=aktualizuj]')) dymek.hidden = true;
  if (!location.hash.startsWith('#/drink/') || tutaj !== location.hash) porcje = 1;
  zamknij();
  tutaj = location.hash;
  rysuj();
  scrollTo(0, /^#\/(drinki|barek|moje)?$/.test(tutaj) ? przewiniecia[tutaj] || 0 : 0);
});

/* Druga otwarta karta zapisała dane: wczytaj je, żeby ich nie nadpisać starszymi. */
if (kanal) kanal.onmessage = async () => { stan = await baza.wczytaj(); zamknij(); rysuj(); };

/* ---------- start ---------- */
let czekajacy;
async function pilnujAktualizacji() {
  if (!('serviceWorker' in navigator)) return;
  const mialKontrole = !!navigator.serviceWorker.controller;
  let odswiezam = false;
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!mialKontrole || odswiezam) return;
    odswiezam = true; await kolejka; location.reload();
  });
  const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const nowa = (w) => { czekajacy = w; powiedz('Jest nowa wersja aplikacji.', 'Odśwież', 'aktualizuj'); };
  if (r.waiting && mialKontrole) nowa(r.waiting);
  r.addEventListener('updatefound', () => {
    const w = r.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) nowa(w); });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
}

try {
  stan = await baza.wczytaj();
  history.scrollRestoration = 'manual';
  tutaj = location.hash;
  rysuj();
} catch (b) {
  // Bez odczytu nie rysujemy ekranów, więc nic nie nadpisze istniejących danych.
  console.error(b);
  ekran.innerHTML = `<h1>Nie mogę odczytać danych</h1><p>${e(b.message)}</p><p>Niczego nie skasowałem. Zamknij aplikację i otwórz ją jeszcze raz.</p>`;
  $('#menu').hidden = true;
}
pilnujAktualizacji().catch((b) => console.warn('Tryb offline niedostępny', b));
