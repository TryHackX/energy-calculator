# Changelog

## 1.1.0 — (w przygotowaniu)

### Dane w przeglądarce
- **Uszkodzone albo stare dane nie blokują już strony.** Wszystkie przyciski są podłączane, zanim
  zostaną odczytane zapisane dane, a każda wartość z `localStorage` jest sprawdzana tymi samymi
  zasadami co formularze. Część, której nie da się policzyć, jest pomijana (przedział godzin,
  urządzenie; taryfa → taryfa domyślna, okres → standardowe 30 dni), strona pokazuje komunikat
  z listą zmian, a kopia pierwotnych wartości zostaje pod kluczem `kwh_backup`. Wcześniej np.
  `kwh_tariff = "{"`, harmonogram bez dni (przyjmowany przez import w 1.0.0) albo zablokowana
  pamięć przeglądarki zostawiały martwą stronę — razem z nieaktywnym „Przywróć Domyślne”.
- **Zablokowana lub pełna pamięć przeglądarki:** kalkulator działa dalej w pamięci karty
  i informuje o tym po polsku. Zmiana obejmująca kilka kluczy (np. import) zapisuje się w całości
  albo wcale — nigdy nowa taryfa ze starymi urządzeniami.
- **„Przywróć Domyślne” usuwa tylko dane kalkulatora** (taryfę, urządzenia, okres, wskazanie
  aktywnego profilu) zamiast całego `localStorage` domeny — dane innych stron z tej samej domeny
  (np. GitHub Pages) zostają. Przywrócenie i import nie przeładowują już strony.
- **Dwie otwarte karty:** karta odświeża widok, gdy druga zmieni dane, i zamyka okno wypełnione
  nieaktualnymi danymi; zmiana z karty z nieaktualnym widokiem nie jest zapisywana. Wcześniej
  edycja w jednej karcie trafiała do profilu, na który przełączyła druga.

### Profile (quick save)
- **Przełączenie profilu nie zastępuje niezapisanej pracy bez pytania.** Gdy bieżące wyliczenie
  nie jest zapisane w żadnym profilu (po imporcie, „Przywróć Domyślne” albo usunięciu aktywnego
  profilu), kalkulator pyta: zapisać je w wolnym slocie i przełączyć, przełączyć bez zapisu,
  czy anulować.
- „Zapisano:” w podpowiedzi slotu pokazuje czas ostatniej zmiany profilu, a nie ostatniego
  otwarcia strony. Nazwa profilu skracana do 24 znaków nie rozcina już emoji.

### Obliczenia
- **Długi zakres dat nie zawiesza karty.** Silnik liczy wartości każdego dnia tygodnia raz
  i mnoży je przez liczbę tych dni w okresie (arytmetyka kalendarza) zamiast przechodzić okres
  dzień po dniu (i dwa razy na urządzenie) — odświeżenie trwa tyle samo dla 30 dni co dla 100 lat.
  Wcześniej literówka w roku (np. 20260) zawieszała kartę na około minutę, i to przy każdym
  kolejnym otwarciu, bo okres był zapamiętany.
- **Daty tylko z lat 2000–2100** — w formularzu (z komunikatem), w zapisanych danych i w imporcie.
  Lata 0–99 nie są już czytane jako 1900–1999, nieistniejąca data (np. 2026-13-45) jest odrzucana
  zamiast przesuwana na inny dzień, a kalendarz nie przewija się poza te lata.
- **Nakładające się przedziały godzin jednego urządzenia liczą się raz** (urządzenie pracuje albo
  nie). Formularz na nie nie pozwala, ale mogą przyjść z pliku albo z danych zaimportowanych
  w 1.0.x; wcześniej wspólny czas liczył się podwójnie.
- Liczba dni okresu nie zależy już od strefy czasowej przeglądarki (wcześniej w strefach, w których
  zmiana czasu wypada o północy, np. w Chile, ostatni dzień zakresu nie był liczony).
- **Etykiety mówią, co jest liczone:** przy zakresie dat „śr. miesięcznie (30 dni)” (= 30 × średnia
  dzienna, tak jak standardowy okres), a „Rocznie (2026)” podaje rok kalendarzowy wartości
  rocznej (bieżący, rok wybranego miesiąca albo rok początku zakresu). Sposób liczenia został bez
  zmian: średni miesiąc 30,44 dnia dawałby na tym samym ekranie inną „miesięczną” liczbę niż
  „Miesięcznie (30 dni)”, więc opis zmieniono zamiast wzoru.
- Uproszczenia modelu — noc przypisana do dnia, w którym się zaczyna (także w kontroli kolizji),
  skutki na granicach okresu, doba zawsze 24 h przy zmianie czasu — są dokładnie opisane w README
  („Model obliczeń — uwagi”), z przykładami liczbowymi. Model się nie zmienił.
- Dla poprawnych danych silnik daje te same wartości co w 1.0.1 (zmieniło się tylko zaokrąglanie
  przy wyświetlaniu, patrz niżej).

### Formularze i import — jedne zasady
- **Jeden zestaw zasad (`js/rules.js`)** dla formularzy, importu, danych zapisanych w przeglądarce
  i silnika, z tymi samymi zakresami wszędzie: cena 0–1000 zł/kWh (także w strefach — ujemna cena
  strefy jest odrzucana jak ujemna cena stała), moc 0–1 000 000 W, ilość 1–10 000 w liczbach
  całkowitych, nazwa do 120 znaków, 1–6 przedziałów godzin na urządzenie, 1–8 stref, daty
  2000–2100. Pola formularzy mają te same limity. Wcześniej formularze przyjmowały wartości,
  których import tego samego eksportu nie przyjmował.
- **Pusta lub niedokończona godzina jest błędem** („Uzupełnij godziny od–do”), a nie północą —
  wcześniej 08:00–[puste] zapisywało się i liczyło jako 08:00–24:00.
- **Ilość tylko w liczbach całkowitych, z komunikatem:** „1,5”, „2.9” czy „1e3” nie są już po cichu
  zapisywane jako 1 lub 2. Liczby w zapisie wykładniczym i szesnastkowym („0x10”) nie są liczbami
  także w pliku (takie urządzenie jest pomijane i wymieniane w komunikacie); przecinek dziesiętny
  („1,5”) jest przyjmowany wszędzie tam, gdzie wolno ułamki.
- Urządzenia nie da się zapisać bez żadnego przedziału godzin, a przyciski „+ Dodaj Godziny”
  i „+ Dodaj Strefę” wyłączają się na limicie zamiast po cichu nie działać.
- **Limit stref to naprawdę 8** — wcześniej formularz zatrzymywał się na 7, więc poprawnej taryfy
  z 8 strefami (np. z importu) nie dało się zapisać.
- **Okno taryfy:** przełączanie typu nie przywraca wartości domyślnych innego typu (wpisane i
  zapisane wartości wracają, a zapis zachowuje je także dla typów nieaktywnych); błąd z
  nieudanego zapisu nie zostaje po ponownym otwarciu okna; strefa 0 h (np. 10:00–10:00) blokuje
  zapis; „Zastosuj zmiany” w edycji zbiorczej ZmiennaX nie kopiuje stref z luką; błąd w dniu
  taryfy ZmiennaX otwiera zakładkę tego dnia.
- Pola wyboru dni w przedziałach godzin mają unikalne identyfikatory — kliknięcie dnia w jednym
  przedziale nie przełącza już dnia w innym.
- **Import wczytuje każdy eksport kalkulatora — z 1.0.0, 1.0.1 i 1.1.0.** Zapowiedź z 1.0.1, że
  wcześniejsze kopie zapasowe wczytują się jak dotąd, nadal obowiązuje — także dla kopii
  z wartościami, które przyjmowały stare formularze. Plik jest czytany tak samo jak dane zapisane
  w przeglądarce (ten sam kod): to, czego nie da się użyć (np. cena 1500 zł/kWh albo ujemna cena
  strefy, moc lub ilość spoza zakresu, ułamek sztuk, pusta godzina, przedział 0 h lub bez dni,
  tekst czy znaczniki HTML zamiast liczb i godzin), jest pomijane; drobne poprawki (za długa
  nazwa, nieznane lub powtórzone dni) są wprowadzane automatycznie; nakładające się przedziały
  zostają i liczą się raz. Pominięta część pliku zostawia bieżącą — taryfę, urządzenia albo okres.
  Wynik importu pokazuje komunikat u góry strony (zamiast okna `alert`), który wymienia każdą
  zmianę z nazwą urządzenia lub strefy i dozwolonym zakresem — w tym samym stylu co komunikat
  o danych poprawionych przy starcie.
- **Import odrzuca tylko plik, który nie jest eksportem kalkulatora** (np. inny plik JSON —
  wcześniej pokazywał „Zaimportowano pomyślnie!” i odłączał aktywny profil), **albo taki, w którym
  nie zostało nic poprawnego**; wtedy nic się nie zmienia, a komunikat podaje powody. Plik, który
  nie jest JSON-em, daje polski komunikat. Powtórzone identyfikatory urządzeń dostają nowe
  (wcześniej edycja jednego urządzenia nadpisywała drugie, a usunięcie usuwało oba). Ten sam
  plik można wybrać ponownie po poprawieniu (pole wyboru pliku jest czyszczone).
- **Eksport zawiera też wybrany okres**, a nazwa pliku ma datę lokalną (wcześniej UTC — w nocy
  dzień wcześniejszą). Eksport bez okresu (z 1.0.x) zostawia przy imporcie bieżący okres.

### Wyświetlanie
- **Polski zapis liczb wszędzie:** przecinek dziesiętny, grupowanie cyfr („12 345,50 zł”,
  „1 500 W × 2 szt.”), bez „1e+21”; połówki są zaokrąglane w górę bez błędów zapisu binarnego
  (0,115 zł → 0,12 zł, wcześniej 0,11 zł).
- Po otwarciu strony od razu widać właściwe wartości — bez mignięcia „0.00 zł” i „(30 dni)”
  przez pierwsze 100 ms (a w jednym przypadku pierwszego uruchomienia zera zostawały na stałe).

### Prywatność
- **Strona nie łączy się już z Google Fonts** — wcześniej każda wizyta wysyłała do Google adres IP
  odwiedzającego, wbrew zapowiedzi „bez wysyłania danych”. Inter jest używany, jeśli jest
  zainstalowany w systemie, w przeciwnym razie czcionka systemowa.

### Testy i CI
- Testy w `tests/` (`node --test tests/`, wbudowany runner Node.js, bez zależności): silnik wobec
  ręcznych wyliczeń i niezależnego modelu minutowego (północ, dni tygodnia, miesiące 28–31 dni,
  lata przestępne, tygodnie zmiany czasu, zakresy), zasady (każda granica), import (wrogi JSON,
  eksport → import, plik z wersji 1.0.0), formatowanie liczb i zabezpieczenia zapisu
  (pamięć zablokowana, pełna, ze śmieciami).
- GitHub Actions: testy przy każdym pushu do `main`, tagu `v*` i pull requeście, w Node 22 i 24,
  w strefach UTC i Europe/Warsaw; nieudane testy są widoczne jako adnotacje na stronie przebiegu.

## 1.0.1 — 2026-10-20

### Bezpieczeństwo
- **Import JSON przyjmuje tylko kształt, który zapisuje sam kalkulator.** Każdy obiekt jest
  budowany od nowa ze znanych pól, a wartości sprawdzane: godziny `HH:MM`, znane dni tygodnia
  (`pon` … `nd`), skończone liczby w rozsądnych granicach (cena 0–1000 zł/kWh, moc do 1 MW,
  1–10 000 sztuk, do 6 harmonogramów i 8 stref). Wcześniej moc, liczba sztuk i godziny
  urządzeń przechodziły bez kontroli i trafiały wprost do HTML-a, więc spreparowany plik
  „konfiguracji” wykonywał po imporcie obcy skrypt na stronie kalkulatora.
- **Wyświetlanie escapuje dane także przy starych zapisach w przeglądarce:** godziny stref
  i harmonogramów (w polach formularza i na liście urządzeń), moc i liczba sztuk.

Obliczenia bez zmian (te same wyniki dla 30 dni, miesiąca i zakresu dat). Eksport bez zmian —
wcześniejsze kopie zapasowe wczytują się jak dotąd.

## 1.0.0 — 2026-07-14

Pierwsze wydanie.
