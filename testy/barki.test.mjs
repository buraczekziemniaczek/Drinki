// Uruchom: npm test. Trzy przykładowe barki i pięć sprawdzanych rzeczy na każdym.
import assert from 'node:assert/strict';
import { PRZEPISY } from '../js/przepisy.js';
import { SKLADNIKI, ZAMIENNIKI } from '../js/skladniki.js';
import * as L from '../js/logika.js';

const drink = (id) => PRZEPISY.find((p) => p.id === id);
const stan = (barek) => ({ ...L.pustyStan(), barek });
const grupa = (s, id, n = 1) => L.dopasuj(s, drink(id), n).grupa;
let ile = 0;
const test = (nazwa, f) => { f(); ile++; console.log('  ✓', nazwa); };

console.log('Dane');
test('40 drinków, poprawne składniki i pola', () => {
  assert.equal(PRZEPISY.length, 40);
  assert.equal(new Set(PRZEPISY.map((p) => p.id)).size, 40);
  const ids = new Set(SKLADNIKI.map((s) => s.id));
  assert.equal(ids.size, SKLADNIKI.length);
  for (const p of PRZEPISY) {
    assert.ok(L.BAZY.includes(p.baza) && L.MOCE.includes(p.moc) && p.kroki.length && p.szklo, p.id);
    p.smak.forEach((x) => assert.ok(L.SMAKI.includes(x), p.id + x));
    assert.equal(new Set(p.skladniki.map((s) => s.s)).size, p.skladniki.length, p.id);
    for (const s of p.skladniki) {
      assert.ok(ids.has(s.s) && s.ile > 0, `${p.id}: ${s.s}`);
      (s.zam || []).forEach((z) => assert.ok(ids.has(z.s)));
      const skl = SKLADNIKI.find((x) => x.id === s.s);
      if (skl.jednostka === 'szt') assert.equal(s.ile % skl.krok, 0, p.id);
    }
  }
  for (const [a, l] of Object.entries(ZAMIENNIKI)) { assert.ok(ids.has(a), a); l.forEach(([b]) => assert.ok(ids.has(b), b)); }
});

// ---------------------------------------------------------------- BAREK 1
console.log('Barek 1: dobrze zaopatrzony');
const b1 = () => stan({ gin: 700, 'bitter-czerwony': 500, 'wermut-czerwony': 500, 'wermut-wytrawny': 200, 'rum-bialy': 700,
  limonka: 3, cytryna: 2, 'syrop-cukrowy': 100, 'woda-gazowana': 1000, tonik: 500, mieta: 12, cola: 500 });
test('dopasowanie: negroni, mojito, daiquiri, tom collins od razu', () => {
  for (const id of ['negroni', 'mojito', 'daiquiri', 'tom-collins', 'gin-tonic', 'americano']) assert.equal(grupa(b1(), id), 'teraz', id);
  assert.equal(grupa(b1(), 'margarita'), 'reszta');
});
test('zamienniki: caipirinha na białym rumie', () => {
  const d = L.dopasuj(b1(), drink('caipirinha'));
  assert.equal(d.grupa, 'zamiennik');
  assert.deepEqual(d.wiersze[0].uzyj, { s: 'rum-bialy', ile: 60 });
});
test('za mało: mojito ×3 przy mięcie na 2', () => {
  const d = L.dopasuj(b1(), drink('mojito'), 3);
  assert.equal(d.grupa, 'brak1');
  assert.deepEqual([d.braki[0].s, d.braki[0].mam, d.braki[0].brakuje], ['mieta', 12, 6]);
});
test('porcje: negroni 1–10 mieści się, a 10 porcji to 300 ml', () => {
  for (let n = 1; n <= 10; n++) assert.equal(grupa(b1(), 'negroni', n), 'teraz');
  assert.equal(L.dopasuj(b1(), drink('negroni'), 10).wiersze[0].ile, 300);
});
test('„Zrobiłem” ×2 odejmuje dokładnie, nie rusza „zawsze mam”, cofnięcie przywraca', () => {
  const s = b1(), przed = structuredClone(s.barek);
  const w = L.zrobilem(s, drink('mojito'), 2);
  assert.deepEqual([s.barek['rum-bialy'], s.barek.limonka, s.barek.mieta, s.barek['woda-gazowana']], [610, 1, 0, 880]);
  assert.ok(!('cukier' in s.barek) && !('lod' in s.barek));
  L.ocen(s, 'mojito', 5);
  assert.ok(L.cofnij(s, w.id));
  assert.deepEqual(s.barek, przed);
  assert.equal(s.oceny.mojito, undefined);
});

// ---------------------------------------------------------------- BAREK 2
console.log('Barek 2: zamienniki');
const b2 = () => stan({ 'rum-zloty': 150, curacao: 200, 'syrop-migdalowy': 100, cytryna: 3, bourbon: 200, 'wermut-czerwony': 100,
  'bitter-aromatyczny': 50, brandy: 300, 'ginger-ale': 300, wodka: 500 });
test('dopasowanie: old fashioned od razu (cukier i woda „zawsze mam”)', () => assert.equal(grupa(b2(), 'old-fashioned'), 'teraz'));
test('zamienniki: manhattan, sidecar, moscow mule', () => {
  for (const id of ['manhattan', 'sidecar', 'moscow-mule']) assert.equal(grupa(b2(), id), 'zamiennik', id);
  assert.deepEqual(L.dopasuj(b2(), drink('sidecar')).wiersze.slice(0, 2).map((w) => w.uzyj), [{ s: 'brandy', ile: 50 }, { s: 'curacao', ile: 20 }]);
});
test('wspólna butelka: mai tai bierze złoty rum za dwa składniki', () => {
  const s = b2(), d = L.dopasuj(s, drink('mai-tai'));
  assert.equal(d.grupa, 'zamiennik');
  assert.equal(d.odejmij['rum-zloty'], 60);
});
test('za mało i porcje: 150 ml rumu starcza na 2 mai tai, na 3 brakuje jednego składnika', () => {
  assert.equal(grupa(b2(), 'mai-tai', 2), 'zamiennik');
  const d = L.dopasuj(b2(), drink('mai-tai'), 3);
  assert.equal(d.grupa, 'brak1');
  assert.ok(['rum-ciemny', 'rum-zloty'].includes(d.braki[0].s));
});
test('„Zrobiłem” odejmuje zamienniki, nie oryginały; cofnięcie oddaje', () => {
  const s = b2(), przed = structuredClone(s.barek);
  const w = L.zrobilem(s, drink('mai-tai'), 1);
  assert.deepEqual([s.barek['rum-zloty'], s.barek.curacao, s.barek['syrop-migdalowy'], s.barek.cytryna], [90, 185, 85, 2]);
  assert.ok(!('rum-ciemny' in s.barek) && !('limonka' in s.barek));
  L.cofnij(s, w.id);
  assert.deepEqual(s.barek, przed);
});

// ---------------------------------------------------------------- BAREK 3
console.log('Barek 3: za małe ilości');
const b3 = () => stan({ tequila: 50, 'triple-sec': 10, limonka: 0.5, gin: 30, 'bitter-czerwony': 30, 'wermut-czerwony': 20, wodka: 100, 'likier-kawowy': 40, 'sok-pomaranczowy': 60, pomarancza: 1, grenadyna: 15 });
test('dopasowanie: black russian od razu', () => assert.equal(grupa(b3(), 'black-russian'), 'teraz'));
test('za mało: margarita bez 10 ml triple sec, negroni bez 10 ml wermutu', () => {
  for (const [id, sk] of [['margarita', 'triple-sec'], ['negroni', 'wermut-czerwony']]) {
    const d = L.dopasuj(b3(), drink(id));
    assert.equal(d.grupa, 'brak1');
    assert.deepEqual([d.braki[0].s, d.braki[0].brakuje], [sk, 10]);
  }
});
test('zamienniki: za mało soku, więc tequila sunrise z pomarańczą, w górę do 1½ → brak', () => {
  const d = L.dopasuj(b3(), drink('tequila-sunrise'));
  assert.deepEqual(d.wiersze[1].zamienniki, [{ s: 'pomarancza', ile: 1.5 }]);
  assert.equal(d.grupa, 'brak1');
  const s = b3(); s.barek.pomarancza = 1.5;
  assert.equal(grupa(s, 'tequila-sunrise'), 'zamiennik');
});
test('porcje: black russian 2 tak, 3 już nie (dwa braki)', () => {
  assert.equal(grupa(b3(), 'black-russian', 2), 'teraz');
  assert.equal(grupa(b3(), 'black-russian', 3), 'reszta');
});
test('„Zrobiłem” schodzi do zera, a przy braku nic nie odejmuje', () => {
  const s = b3(), przed = structuredClone(s.barek);
  assert.equal(L.zrobilem(s, drink('margarita'), 1), null);
  assert.deepEqual(s.barek, przed);
  L.zrobilem(s, drink('black-russian'), 2);
  assert.deepEqual([s.barek.wodka, s.barek['likier-kawowy']], [0, 0]);
  assert.notEqual(grupa(s, 'black-russian'), 'teraz');
});

console.log('Pozostałe zasady');
test('ocena tylko po zrobieniu; cofnięcie przywraca ocenę sprzed wykonania', () => {
  const s = b1(), n = drink('negroni');
  assert.equal(L.ocen(s, 'negroni', 4), false);
  const a = L.zrobilem(s, n, 1); L.ocen(s, 'negroni', 4);
  const b = L.zrobilem(s, n, 1); L.ocen(s, 'negroni', 2);
  assert.equal(L.cofnij(s, a.id), false);
  L.cofnij(s, b.id); assert.equal(s.oceny.negroni, 4);
  L.cofnij(s, a.id); assert.equal(s.oceny.negroni, undefined);
});
test('cofnięcie nie kasuje zakupów zrobionych po drinku', () => {
  const s = b1(), w = L.zrobilem(s, drink('negroni'), 1);
  L.kupione(s, 'gin', 700); L.cofnij(s, w.id);
  assert.equal(s.barek.gin, 1400);
});
test('„zawsze mam” dla dowolnej rzeczy z barku', () => {
  const s = b3(); s.zawsze.push('triple-sec');
  assert.equal(grupa(s, 'margarita'), 'teraz');
  L.zrobilem(s, drink('margarita'), 1);
  assert.equal(s.barek['triple-sec'], 10);
  s.zawsze = []; assert.notEqual(grupa(s, 'black-russian'), 'teraz');
});
test('zakupy: braki nie dublują się, a kupione trafia do barku', () => {
  const s = b3();
  L.doZakupow(s, 'triple-sec', 10, 'margarita'); L.doZakupow(s, 'triple-sec', 10, 'margarita'); L.doZakupow(s, 'triple-sec', 5, 'white-lady');
  assert.equal(L.ileKupic(s.zakupy[0]), 15);
  L.kupione(s, 'triple-sec', 700);
  assert.deepEqual([s.barek['triple-sec'], s.zakupy.length], [710, 0]);
});
test('podpowiedź zakupu zgadza się ze sprawdzeniem wszystkich składników po kolei', () => {
  for (const f of [b1, b2, b3]) {
    const s = f(), ok = (x) => new Set(PRZEPISY.filter((p) => ['teraz', 'zamiennik'].includes(L.dopasuj(x, p).grupa)).map((p) => p.id));
    const bylo = ok(s).size;
    const max = Math.max(...SKLADNIKI.map((k) => ok({ ...s, barek: { ...s.barek, [k.id]: 1e6 } }).size - bylo));
    assert.equal(L.podpowiedzZakupu(s, PRZEPISY)[0].drinki.length, max);
  }
});
test('kopia: eksport → import bez zmian, zły plik odrzucony', () => {
  const s = b1(); L.zrobilem(s, drink('negroni'), 1); L.doZakupow(s, 'miod', 100);
  assert.deepEqual(L.sprawdzKopie(JSON.parse(JSON.stringify({ aplikacja: 'drinki', dane: s }))), s);
  for (const zly of [null, {}, { aplikacja: 'drinki', dane: { ...s, wersja: 99 } }, { aplikacja: 'drinki', dane: { ...s, barek: { gin: -5 } } }])
    assert.throws(() => L.sprawdzKopie(zly));
});
test('formatowanie i wpisywanie liczb', () => {
  assert.deepEqual([L.ilosc(1.5, 'szt'), L.ilosc(0.5, 'szt'), L.ilosc(22.5, 'ml')], ['1½ szt.', '½ szt.', '22,5 ml']);
  assert.deepEqual([L.liczba('1,5'), L.liczba('1½'), L.liczba('½')], [1.5, 1.5, 0.5]);
  assert.ok(Number.isNaN(L.liczba('-3')) && Number.isNaN(L.liczba('')));
});
console.log(`\nWszystko przeszło: ${ile} testów.`);
