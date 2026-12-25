// Zapis w IndexedDB. Dane są niezależne od plików aplikacji i pamięci offline,
// więc aktualizacja ich nie rusza. Nie zmieniaj NAZWA ani KLUCZ!
import { WERSJA_DANYCH, pustyStan } from './logika.js';

const NAZWA = 'drinki-dane';
const KLUCZ = 'stan';
let db;

const czekaj = (zad) => new Promise((ok, zle) => { zad.onsuccess = () => ok(zad.result); zad.onerror = () => zle(zad.error); });

async function otworz() {
  if (db) return db;
  const zad = indexedDB.open(NAZWA, 1);
  zad.onupgradeneeded = () => zad.result.createObjectStore('dane');
  db = await czekaj(zad);
  db.onclose = () => { db = null; };
  return db;
}

// Rzuca błąd, gdy odczyt się nie uda. Wtedy NIE wolno niczego zapisywać.
export async function wczytaj() {
  const b = await otworz();
  const stan = await czekaj(b.transaction('dane').objectStore('dane').get(KLUCZ));
  if (!stan) return pustyStan();
  if (stan.wersja > WERSJA_DANYCH) throw new Error('Dane pochodzą z nowszej wersji aplikacji. Odśwież aplikację, gdy będziesz online.');
  // Miejsce na przyszłe przejścia między wersjami: if (stan.wersja === 1) { ...; stan.wersja = 2; }
  return { ...pustyStan(), ...stan };
}

export async function zapisz(stan) {
  const b = await otworz();
  const tx = b.transaction('dane', 'readwrite');
  tx.objectStore('dane').put(stan, KLUCZ);
  await new Promise((ok, zle) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => zle(tx.error || new Error('Zapis przerwany')); });
}
