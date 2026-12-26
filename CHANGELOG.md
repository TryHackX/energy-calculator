# Changelog

## 1.2.1 — 2026-12-26

- The README, this list and the notes of releases are in English. The page itself stays in Polish.
- A new picture of the calculator.

## 1.2.0 — 2026-12-26

### New
- **Devices that do not work at full power all the time.** A fridge, a boiler or a heater has the field "Czas pracy (%)" (time
  of work), and a washing machine or a dishwasher can be counted from its label: kWh a year or for one cycle.
- **A list of typical devices** with approximate values.
- **The price counted from a bill, ready hours of G12 and G12w, fixed monthly charges**, and holidays counted as Sundays.
- **Comparison of tariffs** for the same devices.
- The share of a device in the bill, sorting by cost or name, and the buttons "Kopiuj" (copy) and "Pomiń" (leave out).
- **One copy with all profiles**, and a link that opens the calculator with the same calculation.
- **An app on the phone:** added to the home screen, the calculator works without the internet.
- Wide screens show the devices in two columns.

### Changed
- **Hours after midnight count for the next day**, as on a meter. Friday 22:00–06:00 is two hours of Friday and six of
  Saturday. Results with periods that go past midnight can change a little when the days have different prices.
- The kinds of tariff are called "Stała" (one price), "Strefy codziennie te same" (the same zones every day) and "Strefy osobne
  na każdy dzień" (zones for each day).
- A window with typed data does not disappear from a click beside it or from the first Esc.
- An import asks before it replaces a calculation that is not in any profile.
- Messages stay at the top of the screen, and the version stands beside the name of the page.

### Fixed
- **The price "1,18" was saved as 118 zł in a browser with the English language.** The mouse wheel could also change a typed
  price without a word.
- Zones from the tab for all days were lost when somebody clicked "Zapisz" (save) instead of applying them first.
- "Save and switch" switched the profile also when the saving had failed.
- The repair of damaged data overwrote a good profile and deleted the earlier copy.
- iPhones zoomed the page after a touch of a field, and a window could be pushed off the screen.
- After an update the browser could join old and new files of the page.
- The line under the header was missing on paper.

## 1.1.0 — 2026-10-21

### Data in the browser
- **Damaged or old data no longer leave a dead page.** Every value from `localStorage` is checked by the same rules as the forms;
  what cannot be counted is left out, and a message lists the changes. The original values stay under `kwh_backup`.
- With a blocked or full storage the calculator works on in the memory of the tab. A change of several keys is saved whole or
  not at all.
- "Przywróć domyślne" (restore defaults) removes only the data of the calculator, not everything at the same address.
- Two open tabs refresh each other, and a change made in an outdated view is not saved.

### Profiles
- Switching a profile asks before it replaces work that is not saved in any of them.
- Renaming and deleting a profile have their own buttons and work from the keyboard and on phones.
- The time in the hint of a profile is the time of its last change.

### Counting
- **A long range of dates no longer freezes the tab.** Each day of the week is counted once and multiplied, so 100 years take as
  long as 30 days.
- Dates only from 2000 to 2100, and only ones that exist.
- Overlapping periods of one device count once.
- The number of days no longer depends on the time zone of the browser.
- The labels say what is counted: the average of 30 days, and the calendar year of the yearly value.

### Forms and import
- **One set of rules** for the forms, the import, the saved data and the calculation, with the same limits everywhere.
- An empty hour is an error and not midnight. The number of devices has to be a whole number.
- Eight zones can really be used; the form used to stop at seven.
- Changing the kind of tariff keeps the values of the other kinds.
- **The import reads every export of the calculator** and lists what it corrected or left out, with the reason. It refuses only a
  file that is not an export or has nothing correct in it.
- The export contains the chosen period, and the name of the file has the local date.

### Keyboard and screen readers
- **Enter works only on the element in focus.** It used to confirm the open window, also on "Anuluj" (cancel).
- Windows have a role and a title, keep the focus inside, close with Esc and return the focus to where it was.
- Everything can be done from the keyboard: days, months, profiles and the days of a tariff.
- Every field has a label and every button with an icon has a name.

### Messages
- A message stands by the field, row or list it is about, appears after leaving the field and disappears when it is right.
- New rows of zones and hours start empty instead of 00:00–00:00, so they do not report a collision at once.

### Windows and layout
- Windows are fixed to the top of the screen and no longer jump. On a low screen the whole window scrolls.
- A long name without spaces no longer widens the page, and nothing sticks out at 320 px.
- Touch targets have at least 44 × 44 px.

### Look
- Polish notation of numbers everywhere and correct rounding of halves.
- Contrast as in WCAG AA, and selections visible in the high contrast mode of Windows.
- No animations when the system asks for less motion.

### Print
- No empty first page and no device cut between two pages. The header says the date, the profile, the period and the tariff.

### Privacy and safety
- **The page no longer connects to Google Fonts**, which used to give Google the IP address of every visitor.
- **A strict Content-Security-Policy**: only scripts, styles and pictures of the page itself.

### Tests
- Tests of the calculation, rules, import, numbers and storage, run by GitHub Actions in Node 22 and 24 and in two time zones.

## 1.0.1 — 2026-10-20

- **Security: the import accepts only what the calculator itself saves.** Power, numbers and hours used to go to the page without
  a check, so a prepared file could run a foreign script after the import.
- Data saved earlier in the browser are also escaped when they are shown.

## 1.0.0 — 2026-07-14

The first release.
