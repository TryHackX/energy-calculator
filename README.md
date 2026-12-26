# ⚡ Kalkulator Zużycia Energii

[![CI](https://github.com/TryHackX/energy-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/TryHackX/energy-calculator/actions/workflows/ci.yml)

Prosty, szybki kalkulator kosztów energii elektrycznej działający w całości w przeglądarce.
Bez backendu, bez kont, bez wysyłania danych — wszystko trzymane lokalnie w `localStorage`.
Strona nie pobiera niczego z zewnątrz (także czcionek: używa Inter, jeśli jest zainstalowany
w systemie, a w przeciwnym razie czcionki systemowej).

> Energy consumption cost calculator (Polish UI). Pure HTML/CSS/JS, no build step, no backend.

![Kalkulator z listą urządzeń](https://raw.githubusercontent.com/TryHackX/energy-calculator/HEAD/docs/kalkulator.webp)

## Wesprzyj projekt

Kalkulator jest darmowy i otwarty (licencja MIT), powstaje w wolnym czasie. Jeśli Ci się przydaje, możesz go wesprzeć
dowolną kwotą. Dziękuję!

<table>
  <thead>
    <tr><th>Waluta</th><th>Sieć</th></tr>
  </thead>
  <tbody>
    <tr><td><b>Monero</b> (XMR)</td><td>Monero</td></tr>
    <tr><td colspan="2"><code>45hvee4Jv7qeAm6SrBzXb9YVjb8DkHtFtFh7qkDMxS9zYX3NRi1dV27MtSdVC5X8T1YVoiG8XFiJkh4p9UncqWGxHi4tiwk</code></td></tr>
    <tr><td><b>Bitcoin</b> (BTC)</td><td>Bitcoin (on-chain)</td></tr>
    <tr><td colspan="2"><code>bc1qncavcek4kknpvykedxas8kxash9kdng990qed2</code></td></tr>
    <tr><td><b>Ethereum</b> (ETH)</td><td>Ethereum (mainnet)</td></tr>
    <tr><td colspan="2"><code>0xa3d38d5Cf202598dd782C611e9F43f342C967cF5</code></td></tr>
  </tbody>
</table>

Każdą walutę wysyłaj tylko siecią podaną obok, inaczej przelew może nie dotrzeć. Te same adresy są na stronie
[tracker.tryhackx.org](https://tracker.tryhackx.org/), więc przed wysłaniem możesz je porównać.

## Funkcje

- **Urządzenia z harmonogramem pracy** — ilość sztuk i do 6 przedziałów godzin z wyborem dni tygodnia.
  Zużycie podaje się na jeden z trzech sposobów:
  - **moc i godziny** — pełna moc przez cały podany czas,
  - **pracuje z przerwami** — moc i procent czasu (lodówka, bojler, grzejnik),
  - **z etykiety** — kWh na rok albo na jeden cykl i liczba cykli w tygodniu (pralka, zmywarka).
- **Lista typowych urządzeń** do wyboru, z przybliżonymi wartościami do poprawienia.
- **Lista urządzeń** pokazuje udział każdego w rachunku i układa się według kosztu albo nazwy. Urządzenie można skopiować
  albo na chwilę pominąć w sumie, żeby zobaczyć, ile kosztuje.
- **Trzy rodzaje taryf:**
  - **Stała** — jedna cena za kWh,
  - **Strefy codziennie te same** — strefy godzinowe wspólne dla całego tygodnia,
  - **Strefy osobne na każdy dzień** — osobne strefy dla każdego dnia tygodnia, z edycją zbiorczą
    (zakładka „Wszystkie dni”: „Zapisz” sam kopiuje jej strefy do zaznaczonych dni).
  - Przełączanie rodzaju w oknie taryfy nie kasuje wartości pozostałych rodzajów: wpisane lub
    wcześniej zapisane strefy i cena wracają po powrocie do danego rodzaju.
- **Pomoc przy taryfie:** cena policzona z kwoty i zużycia z rachunku, gotowe godziny G12 i G12w, opłaty stałe na miesiąc,
  święta liczone jak niedziela.
- **Porównanie taryf** — te same urządzenia według każdej taryfy wpisanej w oknie „Taryfa” i zapisanej w profilach.
- **Podsumowanie kosztów** — dziennie / miesięcznie / rocznie (kWh i zł), w polskim zapisie liczb
  (przecinek dziesiętny, grupowanie cyfr: „12 345,50 zł”), z opisem używanej taryfy.
- **Wybór okresu rozliczeniowego** (daty od 2000-01-01 do 2100-12-31):
  - standardowe 30 dni,
  - konkretny miesiąc kalendarzowy (dokładna liczba dni i układ dni tygodnia),
  - **niestandardowy zakres dat** (np. 1 lipca – 15 września) — z wyliczoną liczbą dni,
    przybliżeniem w miesiącach/latach oraz **średnim kosztem miesiąca 30-dniowego**.
  - Wybrany okres jest zapamiętywany między sesjami, a każdy profil quick save
    trzyma własny okres.
- **Quick save — 3 sloty profili** pod menu górnym. Każdy slot zapisuje pełną konfigurację
  (taryfa + urządzenia + wybrany okres). Kliknięcie przełącza profil
  bez eksportu/importu JSON:
  - klik w pusty slot → zapisuje bieżące wyliczenie,
  - klik w zapisany slot → przełącza na ten profil; aktywny profil jest automatycznie
    dopisywany na bieżąco, a jeśli bieżące wyliczenie nie jest zapisane w żadnym profilu
    (np. po imporcie, „Przywróć domyślne” albo usunięciu aktywnego profilu), kalkulator
    najpierw pyta: zapisać je w wolnym slocie, przełączyć bez zapisu czy anulować,
  - przycisk `✎` obok zapisanego slotu (albo dwuklik na slocie) → zmiana nazwy profilu
    (do 24 znaków), `✕` obok slotu → usunięcie profilu (po potwierdzeniu),
  - „Zapisano:” w podpowiedzi slotu to czas ostatniej zmiany profilu.
- **Eksport / import** — plik z bieżącym wyliczeniem albo ze wszystkim razem z profilami, a także link, który otwiera
  kalkulator z tym samym wyliczeniem.
- **Aplikacja na telefonie** — po dodaniu do ekranu głównego otwiera się bez paska adresu i liczy bez internetu.
- **Wydruk / PDF** — osobny arkusz stylów do druku: nagłówek z datą wydruku, profilem, okresem
  i taryfą (wszystkie strefy i ceny), urządzenia w układzie jak na komputerze, nigdy dzielone
  między strony.
- **Walidacja** — kolizje godzin, luki w pokryciu doby, brakujące lub błędne ceny, puste godziny;
  komunikat pojawia się przy polu, wierszu albo liście, której dotyczy (po opuszczeniu pola lub
  przy próbie zapisu) i znika od razu po poprawieniu.

## Dostępność

- **Obsługa z klawiatury:** Tab / Shift+Tab przechodzą przez wszystkie elementy (dni tygodnia,
  miesiące, sloty profili, zakładki dni w taryfie ze strefami na dni — te ostatnie strzałkami, Home i End),
  spacja zaznacza dzień, Enter uruchamia element z fokusem, a w polu tekstowym zatwierdza
  formularz tego pola (np. „Zapisz”, „Zastosuj zakres”). Enter nigdy nie potwierdza usunięcia
  ani przywrócenia ustawień „z daleka” — w oknach potwierdzenia fokus startuje na „Anuluj”.
- **Okna dialogowe:** fokus wchodzi do okna i w nim zostaje, Esc albo kliknięcie obok anulują
  (nigdy nie zatwierdzają). Okno taryfy i okno urządzenia z niezapisanymi zmianami nie zamyka się
  od kliknięcia obok, Esc zamyka je dopiero za drugim razem, a przy odświeżaniu i zamykaniu karty
  przeglądarka pyta o potwierdzenie (na iPhonie tego nie potrafi). Po zamknięciu fokus wraca na
  przycisk, który okno otworzył. Strona pod oknem jest nieaktywna i się nie przewija.
- **Czytniki ekranu:** pola mają etykiety, przyciski z ikonami nazwy, okna rolę i tytuł,
  zaznaczenia są odczytywane, nowe komunikaty walidacji są czytane na głos.
- **Wygląd:** kontrast tekstu i krawędzi pól zgodny z WCAG AA, zaznaczenia widoczne w trybie
  wysokiego kontrastu Windows, bez animacji przy ustawieniu „ogranicz ruch”, układ bez
  przewijania w bok od 320 px szerokości (powiększenie 400 %), okna przewijane w całości na
  niskich ekranach (telefon poziomo, powiększenie 200 %), na ekranach dotykowych elementy co
  najmniej 44 × 44 px.

## Zasady i limity

Jeden zestaw zasad (`js/rules.js`) sprawdza formularze, import pliku, dane odczytywane z
przeglądarki i dane wejściowe silnika obliczeń — limity są wszędzie te same:

| wartość | dozwolone |
|---|---|
| cena (taryfa stała i każda strefa) | 0–1000 zł/kWh |
| moc urządzenia | 0–1 000 000 W |
| czas pracy | powyżej 0 do 100% |
| zużycie z etykiety | powyżej 0 do 1 000 000 kWh, powyżej 0 do 1000 cykli w tygodniu |
| opłaty stałe | 0–100 000 zł na miesiąc |
| ilość sztuk | liczba całkowita 1–10 000 |
| nazwa urządzenia / profilu | 1–120 / 1–24 znaków (emoji nie jest dzielone) |
| przedziały godzin urządzenia | 1–6; każdy z co najmniej jednym dniem, dłuższy niż 0 h, bez nakładania się z innym przedziałem tego urządzenia w tym samym dniu |
| strefy taryfy (na dzień, gdy każdy dzień ma osobne) | 1–8; razem pokrywają całą dobę dokładnie raz, każda z ceną, żadna o długości 0 h |
| urządzenia | do 500 |
| daty okresu | 2000-01-01 – 2100-12-31 (prawdziwe daty, np. 2026-02-30 jest odrzucane) |

Godziny w zapisie `GG:MM`; puste lub niedokończone pole godziny jest błędem (nigdy nie jest
liczone jako północ). Liczby w zwykłym zapisie dziesiętnym z kropką lub przecinkiem („1,5”),
także ze spacjami między tysiącami („1 500”); zapis wykładniczy („1e3”), szesnastkowy („0x10”)
itp. jest odrzucany z komunikatem.

Formularz nie zapisze wartości, która łamie zasadę. Dane odczytywane z przeglądarki i pliki
importu są czytane w ten sam sposób: część, której nie da się użyć, jest pomijana, drobne
usterki są poprawiane, a strona wymienia każdą zmianę (zob. „Dane w przeglądarce” i „Import”).

## Dane w przeglądarce

- Dane są tylko w tej przeglądarce. Znikają po wyczyszczeniu jej danych, a Safari usuwa je też po
  7 dniach bez odwiedzin. Kopię, także ze wszystkimi profilami, robi się przez „Eksport”.
- Kalkulator używa tylko kluczy `kwh_*` w `localStorage`. „Przywróć domyślne” usuwa wyłącznie
  bieżące dane (taryfę, urządzenia, okres, wskazanie aktywnego profilu) — zapisane profile
  zostają, a dane innych stron z tej samej domeny (np. GitHub Pages) nie są ruszane.
- Przy starcie zapisane dane są sprawdzane tymi samymi zasadami. Dane z wcześniejszej wersji
  albo uszkodzone są poprawiane: element, którego nie da się policzyć, jest pomijany
  (przedział godzin, urządzenie; taryfa → taryfa domyślna, okres → standardowe 30 dni),
  a strona pokazuje komunikat z listą zmian. Kopie pierwotnych wartości z trzech ostatnich napraw
  zostają pod kluczem `kwh_backup`. Aktywny profil, który różni się od naprawionych danych, jest
  odłączany, żeby naprawa go nie nadpisała. Kliknięcie profilu wczytuje go z powrotem.
- Jeśli pamięć przeglądarki jest zablokowana albo pełna, kalkulator działa dalej w pamięci karty
  i mówi o tym komunikatem (zmiany znikną po zamknięciu karty — można je zachować eksportem).
- Dwie otwarte karty: karta odświeża widok, gdy druga zmieni dane (a otwarte okno z nieaktualnymi
  danymi zamyka); zmiana wprowadzona w karcie z nieaktualnym widokiem nie jest zapisywana — widok
  jest odświeżany i trzeba ją powtórzyć. Dzięki temu dane jednego profilu nie trafiają do innego.

## Import

- **Każdy eksport kalkulatora się wczytuje** — z każdej wersji, od 1.0.0. Plik jest czytany
  dokładnie tak jak dane zapisane w przeglądarce (te same zasady i ten sam kod): to, czego nie
  da się użyć, jest pomijane — przedział godzin (pusta lub niedokończona godzina, 0 h, brak dni),
  urządzenie (np. moc lub ilość spoza zakresu, ułamek sztuk, tekst czy znaczniki HTML zamiast
  liczby), taryfa (np. cena spoza zakresu, luka w strefach) albo okres (data spoza 2000–2100) —
  a drobne poprawki są wprowadzane automatycznie (nazwa dłuższa niż 120 znaków, nieznane lub
  powtórzone nazwy dni, nieprawidłowe wartości nieaktywnego typu taryfy, ponad 6 przedziałów
  albo ponad 500 urządzeń). Nakładające się przedziały zostają i liczą się raz.
- Po imporcie komunikat u góry strony wymienia każdą zmianę, z nazwą urządzenia lub strefy
  i dozwolonym zakresem (tak samo jak przy danych poprawianych przy starcie). Bez komunikatu
  są tylko obcinane spacje wokół nazwy i nowy identyfikator dla urządzenia z powtórzonym albo
  nieprawidłowym (inaczej edycja jednego urządzenia zmieniałaby drugie).
- Pominięta część pliku zostawia bieżącą: taryfa z pliku z ceną spoza zakresu nie zmienia
  bieżącej taryfy, a lista z samymi błędnymi urządzeniami nie usuwa bieżących. Plik tylko z taryfą
  albo tylko z urządzeniami zmienia tylko tę część; plik bez okresu (eksport z wersji 1.0.x)
  zostawia bieżący okres.
- Odrzucany — bez żadnej zmiany — jest tylko plik, który nie jest eksportem kalkulatora (np. inny
  plik JSON), albo taki, w którym nie zostało nic poprawnego; komunikat podaje powody.
- **Kopia z profilami** pyta, co wczytać: bieżące wyliczenie i każdy profil osobno. Od razu zaznaczone są tylko te miejsca,
  które nic nie zastąpią. Starsza wersja kalkulatora weźmie z takiego pliku samo bieżące wyliczenie.
- **Link z wyliczeniem** ma dane w części adresu po znaku `#`, której przeglądarka nie wysyła do serwera. Czytany jest tymi
  samymi zasadami co plik. Przy bardzo długiej liście urządzeń zamiast linku trzeba użyć pliku.
- Import nie nadpisuje zapisanego profilu bez pytania (po imporcie żaden profil nie jest aktywny). Jeśli bieżące
  wyliczenie nie jest zapisane w żadnym profilu, kalkulator najpierw pyta: zapisać je w wolnym
  slocie, wczytać plik bez zapisu czy anulować.

## Model obliczeń — uwagi

- Każde urządzenie ma wyliczone zużycie (kWh) i koszt dla każdego dnia tygodnia. Wynik okresu to
  suma tych wartości razy liczba poszczególnych dni tygodnia w okresie — liczba dni i dni
  tygodnia pochodzą z arytmetyki kalendarza (bez strefy czasowej przeglądarki), więc odświeżenie
  trwa tyle samo dla 30 dni co dla 100 lat.
- „Miesięcznie (30 dni)” to umowny miesiąc standardowy: 30 × średnia dzienna z tygodnia.
  Wybór konkretnego miesiąca lub zakresu dat liczy dokładnie, z rzeczywistą liczbą każdego dnia
  tygodnia. Przy zakresie dat „śr. miesięcznie (30 dni)” to 30 × średnia dzienna zakresu
  (np. dla stycznia: okres 31 dni, a średnia na 30 dni).
- „Rocznie (rok)” to rok kalendarzowy podany w nawiasie: bieżący (dla 30 dni), rok wybranego
  miesiąca albo rok, w którym zaczyna się zakres dat (zakres 2026-12-25 – 2027-01-05 → 2026).
- Harmonogramy mogą przechodzić przez północ: Pt 22:00–06:00 to dwie godziny w piątek i sześć w sobotę, każda po cenach
  swojego dnia. Tak samo działa kontrola kolizji i granice okresu: liczą się tylko godziny, które do okresu należą.
- Strefa taryfy opisuje godziny jednego dnia: strefa 22:00–06:00 w PON to poniedziałek 00:00–06:00 i 22:00–24:00.
- Godzina końcowa 00:00 oznacza 24:00, a 00:00–00:00 to cała doba.
- Zużycie z etykiety rozkłada się równo na podane godziny, więc strefy cenowe działają tak samo jak przy mocy. Dla starszych
  wersji kalkulatora w danych zostaje średnia moc wyliczona z etykiety.
- Opłaty stałe liczą się raz na miesiąc, dwanaście razy na rok, a w zakresie dat według części każdego miesiąca.
- Święta liczą się jak zwykły dzień tygodnia, na który wypadają. W taryfie z osobnymi strefami na każdy dzień można włączyć
  ceny niedzielne w święta. Urządzenia pracują wtedy dalej według swojego dnia. Przy umownych 30 dniach nie ma dat, więc nie ma
  też świąt.
- Przedziały jednego urządzenia nakładające się w tym samym dniu (formularz na to nie pozwala,
  ale mogą przyjść z pliku albo z danych starszej wersji) liczą się raz: urządzenie albo pracuje,
  albo nie.
- Każda doba ma 24 godziny — zmiana czasu nie jest modelowana: w dniu zmiany na czas letni
  liczona jest godzina, której nie ma, a w dniu zmiany na zimowy powtórzona godzina liczy się raz
  (urządzenie pracujące całą dobę: marzec 2026 — 744 kWh zamiast 743, październik — 744 zamiast
  745). Liczba dni i dni tygodnia są zawsze dokładne, w każdej strefie czasowej.
- Kwoty i kWh są pokazywane w zaokrągleniu do 0,01 (połówki w górę: 0,115 → 0,12), ale sumowane
  bez zaokrągleń — suma zaokrąglonych wartości urządzeń może różnić się od zaokrąglonej sumy
  o grosz.

## Uruchomienie

Aplikacja jest w pełni statyczna. Ze względu na moduły ES (`type="module"`) wymaga
serwera HTTP (nie zadziała z `file://`):

```bash
# dowolny serwer statyczny, np.:
npx serve -l 8080 .
# lub
php -S localhost:8080
# lub po prostu wrzuć katalog do htdocs/www (Apache, nginx, WAMP/XAMPP)
```

Następnie otwórz `http://localhost:8080` (lub odpowiedni adres).

Działa też od ręki na **GitHub Pages** — Settings → Pages → Deploy from branch → `main` / root.

Strona ma ścisłą politykę Content-Security-Policy w `<meta>` (tylko własne skrypty, style
i obrazy, bez kodu i stylów inline). Ochrony przed osadzaniem w ramce (`frame-ancestors`) nie da
się ustawić w `<meta>` — jeśli jest potrzebna, serwer musi wysłać ją w nagłówku.

### Nowa wersja na serwerze

Na serwer trafiają tylko pliki strony: `index.html`, `sw.js`, `manifest.webmanifest`, `css/`, `js/`, `img/`, `.htaccess`
i `LICENSE`. Folderów `.git`, `.github`, `docs`, `tests` i `tools` się nie wgrywa. `.htaccess` każe przeglądarce pytać o nowszą wersję każdego pliku. Bez niego (albo bez
takiego samego nagłówka `Cache-Control: no-cache` na innym serwerze) po aktualizacji mogą się spotkać stare i nowe pliki.
Numer wersji jest w `js/version.js` i widać go obok nazwy strony.

Po każdej zmianie plików strony trzeba uruchomić `node tools/stamp.mjs`. Wpisuje do `sw.js` listę plików i ich sumę, a po niej
przeglądarka poznaje nową wersję (pilnuje tego test). Kto ma stronę otwartą, zobaczy komunikat, a nową wersję dostanie po
odświeżeniu. Żeby wyłączyć działanie bez internetu u wszystkich, wgraj w miejsce `sw.js` plik z jedną linią:
`self.registration.unregister();`.

## Testy

Testy silnika, zasad, importu, formatowania liczb i zabezpieczeń zapisu — bez zależności,
wbudowany runner Node.js (wersja 22.7 lub nowsza):

```bash
node --test tests/
TZ=Europe/Warsaw node --test tests/   # wyniki nie mogą zależeć od strefy czasowej
```

GitHub Actions (`.github/workflows/ci.yml`) uruchamia je przy każdym pushu do `main`, tagu `v*`
i pull requeście — w Node 22 i 24, w strefach UTC i Europe/Warsaw. Nieudane testy są widoczne
jako adnotacje na stronie przebiegu.

## Struktura projektu

```
index.html            # struktura strony i okna
css/style.css         # style, wysoki kontrast, ograniczony ruch, arkusz wydruku
js/app.js             # start, podsumowanie okresu i taryfy, przywracanie ustawień
js/rules.js           # wspólne zasady: limity, zapis liczb i godzin, strefy, harmonogramy, import
js/calculator.js      # silnik obliczeń
js/calendar.js        # kalendarz: dni, dni tygodnia, święta
js/state.js           # dane w localStorage, sprawdzane przy odczycie
js/storage.js         # dostęp do localStorage odporny na blokadę i brak miejsca
js/tariff-dialog.js   # okno taryfy
js/device-dialog.js   # okno urządzenia i lista typowych urządzeń
js/period-dialog.js   # okno okresu
js/device-list.js     # lista urządzeń i podsumowanie
js/compare.js         # porównanie taryf
js/transfer.js        # eksport i import
js/link.js            # link z wyliczeniem
js/slots.js           # trzy profile
js/validation.js      # komunikaty przy polach
js/rows.js            # wiersze stref i godzin
js/presets.js         # gotowe godziny G12 i G12w, typowe urządzenia
js/tariff-text.js, js/device-text.js   # opisy słowami
js/format.js          # liczby, kwoty i daty po polsku
js/dialog.js          # okna: fokus, klawiatura, przycisk Wstecz w aplikacji
js/dom.js, js/notice.js, js/version.js, js/install.js
sw.js                 # działanie bez internetu
manifest.webmanifest  # nazwa i ikony aplikacji
tools/stamp.mjs       # wpisuje pliki i ich sumę do sw.js
.htaccess             # nagłówki dla serwera Apache
tests/                # testy (node --test tests/)
```

## Technologie

Vanilla JavaScript (ES Modules), HTML5, CSS3. Zero zależności runtime.

## Licencja

[MIT](LICENSE) © TryHackX — [tryhackx.org](https://tryhackx.org)
