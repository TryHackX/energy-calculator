# ⚡ Energy Calculator

[![CI](https://github.com/TryHackX/energy-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/TryHackX/energy-calculator/actions/workflows/ci.yml)

A quick calculator of what your electrical devices cost. It works entirely in the browser: no server part, no accounts,
nothing is sent anywhere, and everything stays in `localStorage`. The page loads nothing from other sites.

The page itself is in Polish and counts in złoty, with Polish tariffs (G11, G12, G12w).

![The calculator with a list of devices](https://raw.githubusercontent.com/TryHackX/energy-calculator/HEAD/docs/calculator.webp)

## Support the project

The calculator is free and open source under the MIT license, written and maintained in spare time. If it is useful to
you, please consider a donation. Any amount helps. Thank you!

<table>
  <thead>
    <tr><th>Currency</th><th>Network</th></tr>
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

Send each coin only over the network named beside it; a transfer made over a different network may never arrive. The same
addresses are on the home page of [tracker.tryhackx.org](https://tracker.tryhackx.org/), so each one can be checked
against a second source before you send.

## What it does

- **Devices with their hours**: how many, and up to six periods with the days of the week. The use of energy is given in
  one of three ways:
  - **power and hours**: full power all the time,
  - **works with breaks**: power and a percentage of time (a fridge, a boiler, a heater),
  - **from the label**: kWh a year or for one cycle, and the number of cycles a week (a washing machine, a dishwasher).
- **A list of typical devices** with approximate values to correct.
- **The list of devices** shows the share of each one in the bill and can be sorted by cost or name. A device can be copied,
  or left out for a moment to see how much it costs.
- **Three kinds of tariff**:
  - **one price** for a kWh,
  - **zones that are the same every day**,
  - **zones for each day of the week**, also edited for many days at once.

  Changing the kind does not erase the values of the other two.
- **Help with the tariff**: the price counted from the amount and the use on a bill, ready hours of G12 and G12w, fixed
  monthly charges, and public holidays counted as Sundays.
- **Comparison of tariffs**: the same devices with every tariff typed in the window or saved in a profile.
- **The sum** for a day, a month and a year, in kWh and in złoty.
- **The period**: the standard 30 days, a month of the calendar, or any range of dates from 2000 to 2100, with its number
  of days and the average cost of 30 days.
- **Three profiles** under the menu. A click on an empty one saves the present calculation, a click on a saved one switches
  to it, and later changes are saved in it by themselves. The calculator asks before it replaces something that is not saved
  in any profile.
- **Export and import**: a file with the present calculation or with everything and all profiles, and a link that opens the
  calculator with the same calculation.
- **An app on the phone**: added to the home screen, it opens without the address bar and works without the internet.
- **Print and PDF** with their own layout: the tariff with all zones, and no device cut between two pages.
- **Checking what you type**: overlapping hours, gaps in the day, missing prices. The message stands by the field it is about
  and disappears when the value is right.

## Accessibility

- **Keyboard**: every element can be reached with Tab, the days of a tariff with the arrows, Home and End. Enter works on the
  element in focus and never confirms a deletion from a distance: windows that ask start on "Cancel".
- **Windows**: the focus stays inside, Esc and a click beside them cancel and never confirm. A window with unsaved changes
  does not close from a click beside it, and Esc closes it the second time. Afterwards the focus returns to the button that
  opened the window.
- **Screen readers**: fields have labels, buttons with icons have names, and new messages are read out.
- **Look**: contrast as in WCAG AA, the high contrast mode of Windows, no animations when the system asks for less motion, no
  scrolling sideways from 320 px up, and touch targets of at least 44 × 44 px.

## Rules and limits

One set of rules (`js/rules.js`) checks the forms, imported files, data read from the browser and the input of the
calculation, so the limits are the same everywhere:

| Value | Allowed |
|---|---|
| price (one price and every zone) | 0–1000 zł/kWh |
| power of a device | 0–1,000,000 W |
| time of work | above 0 up to 100% |
| use from the label | above 0 up to 1,000,000 kWh, above 0 up to 1000 cycles a week |
| fixed charges | 0–100,000 zł a month |
| number of devices of one kind | a whole number, 1–10,000 |
| name of a device / a profile | 1–120 / 1–24 characters (an emoji is never cut) |
| periods of a device | 1–6, each with a day, longer than 0 h, not overlapping another one of the same device |
| zones of a tariff (for a day, when every day has its own) | 1–8, together the whole day exactly once, each with a price |
| devices | up to 500 |
| dates | 2000-01-01 – 2100-12-31, only ones that exist |

Hours are written as `HH:MM`. An empty or unfinished hour is an error and never midnight. Numbers may have a point or a
comma and spaces between thousands. Forms such as `1e3` and `0x10` are refused with a message.

A form does not save a value that breaks a rule. Data from the browser and from files are read in the same way: a part that
cannot be used is left out, small faults are corrected, and the page lists every change.

## Data in the browser

- The data are only in this browser. They disappear when its data are cleared, and Safari removes them after 7 days without a
  visit. Use the export to make a copy.
- The calculator uses only keys that start with `kwh_`. "Przywróć domyślne" (restore defaults) removes the present tariff,
  devices and period. Saved profiles stay, and so do the data of other pages at the same address.
- Damaged or old data are repaired at the start, with a message that lists the changes. The original values of the last three
  repairs stay under `kwh_backup`.
- When the storage of the browser is blocked or full, the calculator works on in the memory of the tab and says so.
- Two open tabs: a tab refreshes when the other one changes the data, and a change made in an outdated view is not saved, so
  the data of one profile never get into another.

## Import

- **Every export of the calculator can be read**, from every version since 1.0.0. What cannot be used is left out, small
  faults are corrected, and a message lists every change with the name of the device or zone and the allowed range.
- A part that was left out leaves the present one: a tariff with a wrong price does not change yours, and a file with only a
  tariff changes only the tariff.
- Refused without any change is only a file that is not an export of the calculator, or one with nothing correct in it.
- **A copy with profiles** asks what to read: the present calculation and every profile separately. Only places that replace
  nothing are ticked at the start.
- **A link with a calculation** keeps the data after the `#` in the address, a part that the browser never sends to a server.
- An import never replaces a saved profile without asking.

## How it counts

- Every device has its use and cost for each day of the week. The result of a period is the sum of these values times the
  number of such days in it, taken from the calendar and not from the time zone of the browser.
- "Miesięcznie (30 dni)" is a conventional month: 30 × the daily average of a week. A month of the calendar and a range of
  dates are counted exactly.
- "Rocznie (rok)" is the calendar year given in brackets: the present one, the year of the chosen month, or the year in which
  the range starts.
- A period may go past midnight: Friday 22:00–06:00 is two hours of Friday and six of Saturday, each at the prices of its own
  day. The edges of a period work in the same way.
- A zone of a tariff describes the hours of one day: 22:00–06:00 on Monday is Monday 00:00–06:00 and 22:00–24:00.
- The end 00:00 means 24:00, and 00:00–00:00 is the whole day.
- The use from a label is spread evenly over the given hours, so zones work as they do with power.
- Fixed charges are counted once a month, twelve times a year, and by the part of each month in a range of dates.
- A holiday counts as the day of the week it falls on. In a tariff with zones for each day, Sunday prices can be switched on
  for holidays.
- Every day has 24 hours; the change of time is not modelled.
- Amounts are shown rounded to 0.01 and summed without rounding, so the sum of the rounded values of devices may differ from
  the rounded sum by a grosz.

## Running it

The page is static, but because of ES modules it needs an HTTP server and does not work from `file://`:

```bash
npx serve -l 8080 .
# or
php -S localhost:8080
# or put the folder on any Apache or nginx server
```

Then open `http://localhost:8080`. It also works on **GitHub Pages**: Settings → Pages → Deploy from branch → `main` / root.

The page has a strict Content-Security-Policy in `<meta>`: only its own scripts, styles and images. Protection from being put
in a frame (`frame-ancestors`) cannot be set there, so the server has to send it in a header if you need it.

### A new version on a server

Only the files of the page go to the server: `index.html`, `sw.js`, `manifest.webmanifest`, `css/`, `js/`, `img/`, `.htaccess`
and `LICENSE`. `.htaccess` makes the browser ask for a newer version of every file. On another server send the same header,
`Cache-Control: no-cache`, or old and new files may meet after an update. The version is in `js/version.js` and stands beside
the name of the page.

After every change of the files run `node tools/stamp.mjs`. It writes the list of files and their sum into `sw.js`, and that is
how the browser notices a new version. People who have the page open see a message and get it after a refresh. To switch off
work without the internet for everybody, replace `sw.js` with one line: `self.registration.unregister();`.

## Tests

Without dependencies, with the test runner of Node.js 22.7 or newer:

```bash
node --test tests/
TZ=Europe/Warsaw node --test tests/   # the results must not depend on the time zone
```

GitHub Actions runs them for every push to `main`, tag and pull request, in Node 22 and 24, in UTC and Europe/Warsaw.

## Files

```
index.html            the page and its windows
css/style.css         styles, high contrast, less motion, print
js/app.js             start, the sum, restoring the defaults
js/rules.js           the common rules: limits, numbers and hours, zones, periods, import
js/calculator.js      the calculation
js/calendar.js        days, days of the week, holidays
js/state.js           the data in localStorage, checked when they are read
js/storage.js         access to localStorage that survives a block and a lack of space
js/tariff-dialog.js   the window of the tariff
js/device-dialog.js   the window of a device and the list of typical devices
js/period-dialog.js   the window of the period
js/device-list.js     the list of devices and the summary
js/compare.js         the comparison of tariffs
js/transfer.js        export and import
js/link.js            the link with a calculation
js/slots.js           three profiles
js/validation.js      messages by the fields
js/rows.js            rows of zones and hours
js/presets.js         ready hours of G12 and G12w, typical devices
js/tariff-text.js, js/device-text.js   descriptions in words
js/format.js          numbers, amounts and dates in Polish
js/dialog.js          windows: focus, keyboard, the Back button in the app
js/dom.js, js/notice.js, js/version.js, js/install.js
sw.js                 work without the internet
manifest.webmanifest  the name and the icons of the app
tools/stamp.mjs       writes the files and their sum into sw.js
.htaccess             headers for Apache
tests/                tests (node --test tests/)
```

Plain JavaScript (ES modules), HTML and CSS, without a build step and without dependencies.

## License

[MIT](LICENSE) © TryHackX — [tryhackx.org](https://tryhackx.org)
