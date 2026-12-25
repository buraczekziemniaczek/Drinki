# Drinki
Aplikacja do robienia drinków: barek, przepisy, zakupy. PWA po polsku, bez frameworków, działa offline.

- `js/przepisy.js`: 40 klasycznych drinków (proporcje wg [IBA](https://iba-world.com/cocktails/all-cocktails/))
- `js/skladniki.js`: rodzaje składników i zamienniki
- `js/logika.js`: dopasowanie, porcje, odejmowanie
- `js/baza.js`: zapis w telefonie (IndexedDB), eksport i import sprawdza `logika.js`
- `testy/`: `npm test`

**Po każdej zmianie plików podnieś `WERSJA` w `sw.js`** (np. `drinki-v2`), inaczej telefon zostanie przy starej wersji.
Dane użytkownika są w IndexedDB i aktualizacja ich nie rusza. Nie zmieniaj nazwy bazy w `js/baza.js` ani `id` drinków.
