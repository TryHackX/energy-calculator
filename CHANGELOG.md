# Changelog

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
