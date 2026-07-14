# ⚡ Kalkulator Zużycia Energii

Prosty, szybki kalkulator kosztów energii elektrycznej działający w całości w przeglądarce.
Bez backendu, bez kont, bez wysyłania danych — wszystko trzymane lokalnie w `localStorage`.

> Energy consumption cost calculator (Polish UI). Pure HTML/CSS/JS, no build step, no backend.

## Funkcje

- **Urządzenia z harmonogramem pracy** — moc (W), ilość sztuk, do 6 stref godzinowych na urządzenie z wyborem dni tygodnia.
- **Trzy typy taryf:**
  - **Stała** — jedna cena za kWh,
  - **Zmienna (strefy)** — strefy godzinowe wspólne dla całego tygodnia,
  - **ZmiennaX (zaawansowana)** — osobne strefy dla każdego dnia tygodnia, z edycją zbiorczą.
- **Podsumowanie kosztów** — dziennie / miesięcznie / rocznie (kWh i zł).
- **Wybór okresu rozliczeniowego:**
  - standardowe 30 dni,
  - konkretny miesiąc kalendarzowy (dokładna liczba dni i układ dni tygodnia),
  - **niestandardowy zakres dat** (np. 1 lipca – 15 września) — z wyliczoną liczbą dni,
    przybliżeniem w miesiącach/latach oraz **uśrednionym kosztem miesięcznym**.
  - Wybrany okres jest zapamiętywany między sesjami, a każdy profil quick save
    trzyma własny okres.
- **Quick save — 3 sloty profili** pod menu górnym. Każdy slot zapisuje pełną konfigurację
  (taryfa + urządzenia + wybrany okres). Kliknięcie przełącza profil
  bez eksportu/importu JSON:
  - klik w pusty slot → zapisuje bieżące wyliczenie,
  - klik w zapisany slot → przełącza na ten profil (aktywny profil jest automatycznie
    dopisywany na bieżąco, więc nic nie ginie przy przełączaniu),
  - dwuklik → zmiana nazwy profilu, `✕` → usunięcie slotu.
- **Eksport / import JSON** — kopia zapasowa lub przeniesienie konfiguracji.
- **Wydruk / PDF** — dedykowany arkusz stylów do druku.
- **Walidacja** — kolizje godzin, luki w pokryciu doby, brakujące ceny.

## Model obliczeń — uwagi

- Strefy taryfowe i harmonogramy mogą przechodzić przez północ (np. 22:00–06:00) —
  są wtedy dzielone na dwa odcinki doby.
- Uproszczenie: harmonogram przechodzący przez północ jest w całości przypisywany
  do dnia, w którym się zaczyna (razem ze strefami taryfowymi tego dnia). Sumy
  energii pozostają poprawne; przy taryfie ZmiennaX z różnymi cenami dnia
  następnego koszt nocnej końcówki liczony jest po stawkach dnia startu.
- „Miesięcznie (30 dni)" to umowny miesiąc standardowy; wybór konkretnego miesiąca
  lub zakresu dat liczy dokładnie, dzień po dniu.

## Uruchomienie

Aplikacja jest w pełni statyczna. Ze względu na moduły ES (`type="module"`) wymaga
serwera HTTP (nie zadziała z `file://`):

```bash
# dowolny serwer statyczny, np.:
npx serve .
# lub
php -S localhost:8080
# lub po prostu wrzuć katalog do htdocs/www (Apache, nginx, WAMP/XAMPP)
```

Następnie otwórz `http://localhost:8080` (lub odpowiedni adres).

Działa też od ręki na **GitHub Pages** — Settings → Pages → Deploy from branch → `main` / root.

## Struktura projektu

```
index.html          # struktura UI + modale
css/style.css       # style (dark mode) + arkusz wydruku
js/app.js           # start aplikacji, taryfy, okresy, eksport/import
js/calculator.js    # silnik obliczeń (strefy, harmonogramy, zakresy dat)
js/ui.js            # renderowanie listy urządzeń, modale, walidacja
js/slots.js         # quick save — 3 sloty profili
js/state.js         # zapis/odczyt localStorage
```

## Technologie

Vanilla JavaScript (ES Modules), HTML5, CSS3. Zero zależności runtime.

## Licencja

[MIT](LICENSE) © TryHackX — [tryhackx.org](https://tryhackx.org)
