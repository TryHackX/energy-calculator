// Import of an exported file (normalizeImport in js/rules.js). A calculator export of any version
// loads: it is read exactly like stored data, broken parts are repaired or left out and listed.
// Only a file that is not a calculator export, or has nothing usable left, is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeImport, normalizeDevices, normalizeTariff, defaultTariff, RuleError } from "../js/rules.js";
import { computeTotals } from "../js/calculator.js";
import { DAYS } from "./helpers.mjs";

// refused: RuleError whose message matches `re`; `why` (optional) must match one of its problems
function refused(data, re, why = null) {
    let label;
    try {
        label = JSON.stringify(data).slice(0, 80);
    } catch {
        label = "(too deep to print)"; // Node 22/24 cannot stringify 100 000 nested arrays
    }
    assert.throws(
        () => normalizeImport(data),
        (e) => e instanceof RuleError && re.test(e.message) && (!why || (e.problems || []).some((p) => why.test(p))),
        label,
    );
}
const device = (o = {}) => ({ id: "a1", name: "Lodówka", power: 100, qty: 1, schedule: [{ from: "00:00", to: "00:00", days: [...DAYS] }], ...o });
// what "Eksport JSON" writes
const exported = (tariff, devices, period = null) => JSON.stringify({ tariff, devices, period }, null, 2);
const NOTHING = /^W pliku nie ma poprawnej taryfy ani poprawnych urządzeń\.$/;

test("not a calculator export: refused, nothing taken", () => {
    for (const v of [null, [], "x", 12, true]) refused(v, /^Plik nie zawiera konfiguracji kalkulatora\.$/);
    refused({}, /^Plik nie zawiera konfiguracji kalkulatora\.$/);
    refused({ name: "package", version: "1.0.0" }, /konfiguracji kalkulatora/);
    refused({ tariff: null, devices: null }, /konfiguracji kalkulatora/);
    refused(JSON.parse('{"__proto__":{"tariff":{"type":"fixed","price":7}}}'), /konfiguracji kalkulatora/);
});

test("nothing usable left: refused, and the reasons are listed", () => {
    refused({ tariff: { type: "fixed", price: 1500 } }, NOTHING, /^Taryfa stała: Cena musi być liczbą od 0 do 1000 zł\/kWh \(jest 1500\)\. Pominięto taryfę z pliku/);
    refused({ tariff: { type: "G11" } }, NOTHING, /^Nieznany typ taryfy\./);
    refused({ devices: [device({ power: "abc" })] }, NOTHING, /Moc musi być liczbą/);
    refused({ devices: [device({ power: "abc" })] }, NOTHING, /Żadne urządzenie z pliku nie nadawało się do wczytania/);
    refused({ tariff: "x", devices: 5 }, NOTHING, /Lista urządzeń ma nieprawidłowy zapis/);
    refused(JSON.parse('{"devices":[{"id":"x","name":"n","__proto__":{"power":5,"qty":1},"schedule":[]}]}'), NOTHING, /Moc musi być liczbą/);
    // 100 000 nested arrays, built in JS: JSON.parse of such a text overflows the stack on Node 22/24 (the page catches
    // that as "not a valid JSON file"); here the point is that normalizeImport never walks into the nesting
    let deep = [];
    for (let i = 0; i < 100000; i++) deep = [deep];
    refused({ devices: deep }, NOTHING, /Urządzenie 1: Nieprawidłowy zapis/);
});

test("prototype keys never become values", () => {
    const r = normalizeImport(JSON.parse('{"tariff":{"type":"fixed","price":1,"__proto__":{"polluted":"yes"}},"constructor":{"prototype":{"polluted":"yes"}}}'));
    assert.deepEqual(Object.keys(r.tariff), ["type", "price"]);
    assert.equal({}.polluted, undefined);
});

test("round trip: an export imports back unchanged, for every tariff type", () => {
    const zones = [
        { from: "22:00", to: "06:00", price: 0.55 },
        { from: "06:00", to: "13:00", price: 1.2 },
        { from: "13:00", to: "15:00", price: 0.55 },
        { from: "15:00", to: "22:00", price: 1.2 },
    ];
    const devices = [
        device({ id: "1760000000001" }),
        device({ id: "1760000000002", name: "Pralka „Bosch” <b>", power: 2000, schedule: [{ from: "22:00", to: "06:00", days: ["pt", "sob"] }, { from: "07:30", to: "08:15", days: ["pon"] }] }),
        device({ id: "1760000000003", name: "Żarówki", power: 9.5, qty: 12, schedule: [{ from: "17:00", to: "23:59", days: [...DAYS] }] }),
    ];
    const tariffs = [
        { type: "fixed", price: 1.18 },
        { type: "variable", zones },
        { type: "variableX", days: Object.fromEntries(DAYS.map((d, i) => [d, i < 5 ? zones : [{ from: "00:00", to: "00:00", price: 0.6 }]])) },
        defaultTariff(),
    ];
    for (const tariff of tariffs)
        for (const period of [null, { year: 2026, month: 9 }, { type: "range", from: "2026-07-01", to: "2026-09-15" }]) {
            const r = normalizeImport(JSON.parse(exported(tariff, devices, period)));
            assert.deepEqual(r.tariff, tariff);
            assert.deepEqual(r.devices, devices);
            assert.equal(r.hasPeriod, true);
            assert.deepEqual(r.period, period);
            assert.deepEqual([r.problems, r.notes], [[], []]);
            assert.equal(exported(r.tariff, r.devices, r.period), exported(tariff, devices, period), "byte-identical re-export");
        }
});

test("an export written by version 1.0.0 loads unchanged", () => {
    // exactly what 1.0.0 wrote: first-run tariff (all three blocks), devices from the form, no period
    const text = `{
  "tariff": {
    "type": "fixed",
    "price": 1.18,
    "zones": [
      { "from": "22:00", "to": "06:00", "price": 1.05 },
      { "from": "06:00", "to": "13:00", "price": 1.2 },
      { "from": "13:00", "to": "15:00", "price": 1.05 },
      { "from": "15:00", "to": "22:00", "price": 1.2 }
    ],
    "days": {
      "pon": [{ "from": "22:00", "to": "06:00", "price": 1.05 }, { "from": "06:00", "to": "13:00", "price": 1.2 }, { "from": "13:00", "to": "15:00", "price": 1.05 }, { "from": "15:00", "to": "22:00", "price": 1.2 }],
      "wt": [{ "from": "22:00", "to": "06:00", "price": 1.05 }, { "from": "06:00", "to": "13:00", "price": 1.2 }, { "from": "13:00", "to": "15:00", "price": 1.05 }, { "from": "15:00", "to": "22:00", "price": 1.2 }],
      "śr": [{ "from": "22:00", "to": "06:00", "price": 1.05 }, { "from": "06:00", "to": "13:00", "price": 1.2 }, { "from": "13:00", "to": "15:00", "price": 1.05 }, { "from": "15:00", "to": "22:00", "price": 1.2 }],
      "czw": [{ "from": "22:00", "to": "06:00", "price": 1.05 }, { "from": "06:00", "to": "13:00", "price": 1.2 }, { "from": "13:00", "to": "15:00", "price": 1.05 }, { "from": "15:00", "to": "22:00", "price": 1.2 }],
      "pt": [{ "from": "22:00", "to": "06:00", "price": 1.05 }, { "from": "06:00", "to": "13:00", "price": 1.2 }, { "from": "13:00", "to": "15:00", "price": 1.05 }, { "from": "15:00", "to": "22:00", "price": 1.2 }],
      "sob": [{ "from": "00:00", "to": "00:00", "price": 1.05 }],
      "nd": [{ "from": "00:00", "to": "00:00", "price": 1.05 }]
    }
  },
  "devices": [
    {
      "id": "1792577000000",
      "name": "Telewizor ",
      "power": 120,
      "qty": 2,
      "schedule": [
        { "from": "18:00", "to": "23:30", "days": ["pon", "wt", "śr", "czw", "pt"] },
        { "from": "08:00", "to": "09:00", "days": ["sob", "nd"] }
      ]
    },
    { "id": "1792577000001", "name": "Router", "power": "12", "qty": "1", "schedule": [] }
  ]
}`;
    const r = normalizeImport(JSON.parse(text));
    assert.deepEqual(r.tariff, defaultTariff());
    assert.equal(r.devices[0].name, "Telewizor");
    assert.deepEqual(r.devices[0].schedule[1], { from: "08:00", to: "09:00", days: ["sob", "nd"] });
    assert.deepEqual([r.devices[1].power, r.devices[1].qty, r.devices[1].schedule], [12, 1, []], "numbers kept as strings by old imports");
    assert.equal(r.hasPeriod, false, "no period in an old file: the current one stays");
    assert.deepEqual([r.problems, r.notes], [[], []]);
});

test("values the old forms accepted: the file loads, broken parts are left out and listed with the range", () => {
    const r = normalizeImport({
        tariff: { type: "fixed", price: 1500 },
        devices: [
            device({ id: "1", name: "Dobra" }),
            device({ id: "2", name: "Za duża moc", power: 2e6 }),
            device({ id: "3", name: "Za dużo sztuk", qty: 20000 }),
            device({ id: "4", name: "Pusta godzina", schedule: [{ from: "08:00", to: "", days: ["pon"] }, { from: "10:00", to: "11:00", days: ["pon"] }] }),
            device({ id: "5", name: "Ułamek", qty: 1.5 }),
            device({ id: "6", name: "Druga dobra" }),
        ],
        period: { type: "range", from: "2026-01-01", to: "20260-01-01" },
    });
    assert.equal(r.tariff, undefined, "the broken tariff is left out, the current one stays");
    assert.deepEqual(r.devices.map((d) => d.name), ["Dobra", "Pusta godzina", "Druga dobra"]);
    assert.deepEqual(r.devices[1].schedule, [{ from: "10:00", to: "11:00", days: ["pon"] }]);
    assert.equal(r.hasPeriod, false);
    assert.deepEqual(r.problems, [
        "Taryfa stała: Cena musi być liczbą od 0 do 1000 zł/kWh (jest 1500). Pominięto taryfę z pliku (bieżąca zostaje).",
        "Urządzenie 2 „Za duża moc”: Moc musi być liczbą od 0 do 1\xa0000\xa0000 W (jest 2000000). Pominięto je.",
        "Urządzenie 3 „Za dużo sztuk”: Ilość musi być liczbą całkowitą od 1 do 10\xa0000 (jest 20000). Pominięto je.",
        "Urządzenie 4 „Pusta godzina”, przedział godzin 1: Uzupełnij godziny od–do. Usunięto go.",
        "Urządzenie 5 „Ułamek”: Ilość musi być liczbą całkowitą od 1 do 10\xa0000 (jest 1.5). Pominięto je.",
        "Okres z pliku był nieprawidłowy (nieprawidłowa data) — pominięto go (bieżący zostaje).",
    ]);
    // a negative zone price (the 1.0.x zone form accepted it) leaves the tariff out the same way
    const neg = normalizeImport({ tariff: { type: "variable", zones: [{ from: "00:00", to: "00:00", price: -1 }] }, devices: [device()] });
    assert.equal(neg.tariff, undefined);
    assert.equal(neg.devices.length, 1);
    assert.deepEqual(neg.problems, ["Taryfa Zmienna, strefa 1: Cena musi być liczbą od 0 do 1000 zł/kWh (jest -1). Pominięto taryfę z pliku (bieżąca zostaje)."]);
});

test("a file is read exactly like stored data", () => {
    const lists = [
        [device(), device({ id: "a1", name: "Dubel" }), "junk", device({ power: -1 }), device({ schedule: null })],
        [device({ schedule: [{ from: "7:30", to: "08:00", days: ["pon"] }, { from: "10:00", to: "10:00", days: ["pon"] }, { from: "11:00", to: "12:00", days: ["Mon"] }] })],
        [device({ name: "  " + "x".repeat(150) + " ", schedule: [{ from: "08:00", to: "12:00", days: ["pon"] }, { from: "10:00", to: "14:00", days: ["pon", "pon", "nd"] }] })],
        Array.from({ length: 503 }, (_, i) => device({ id: "d" + i })),
    ];
    for (const list of lists) {
        const r = normalizeImport({ devices: list }, { stamp: 7 });
        const s = normalizeDevices(list, { policy: "lenient", newId: (i) => `7${i}` });
        assert.deepEqual(r.devices, s.devices);
        assert.deepEqual(r.notes, s.notes);
        assert.deepEqual(r.problems, s.problems);
    }
    for (const t of [defaultTariff(), { type: "variable", zones: [{ from: "00:00", to: "00:00", price: "1,5" }], price: null, days: 5 }])
        assert.deepEqual(normalizeImport({ tariff: t }).tariff, normalizeTariff(t, { policy: "lenient" }).tariff);
});

test("markup and wrong types in a file never get through", () => {
    const X = `<img src=x onerror=alert(1)>`;
    const r = normalizeImport({
        tariff: { type: "variable", zones: [{ from: X, to: "00:00", price: 1 }], price: X, days: { pon: X } },
        devices: [
            device({ id: X, name: X }),
            device({ id: "b", name: "Moc", power: X }),
            device({ id: "c", name: "Ilość", qty: X }),
            device({ id: "d", name: "Godziny", schedule: [{ from: X, to: "01:00", days: ["pon"] }, { from: "02:00", to: X, days: ["pon"] }, { from: "03:00", to: "04:00", days: [X, "wt"] }] }),
        ],
        period: { type: "range", from: X, to: X },
    });
    assert.equal(r.tariff, undefined);
    assert.deepEqual(r.devices.map((d) => d.name), [X, "Godziny"], "a name is free text (escaped wherever it is shown)");
    assert.match(r.devices[0].id, /^\d+$/, "a malformed id gets a new one");
    assert.deepEqual(r.devices[1].schedule, [{ from: "03:00", to: "04:00", days: ["wt"] }]);
    const withoutNames = JSON.stringify(r.devices.map(({ name, ...d }) => d));
    assert.ok(!withoutNames.includes("<"), withoutNames);
    assert.equal(r.hasPeriod, false);
    assert.ok(r.problems.length >= 6 && r.notes.length >= 1, JSON.stringify(r));
});

test("overlaps, 0 h windows and windows without days: as for stored data", () => {
    const r = normalizeImport({
        devices: [
            device({
                schedule: [
                    { from: "08:00", to: "12:00", days: [...DAYS] },
                    { from: "10:00", to: "14:00", days: [...DAYS] },
                    { from: "15:00", to: "15:00", days: ["pon"] },
                    { from: "16:00", to: "17:00", days: ["Mon"] },
                ],
                power: 1000,
            }),
        ],
    });
    assert.equal(r.devices[0].schedule.length, 2, "overlapping windows are kept");
    assert.equal(computeTotals({ type: "fixed", price: 1 }, r.devices, null).dayKw, 6, "… and counted once");
    assert.deepEqual(r.problems, []);
    assert.deepEqual(r.notes, [
        "Urządzenie 1 „Lodówka”, przedział godzin 3: Godziny od–do nie mogą być identyczne (zakres 0 h) — usunięto go.",
        "Urządzenie 1 „Lodówka”, przedział godzin 4: Brak dni tygodnia — usunięto go.",
    ]);
});

test("limits: the first 500 devices, 6 windows, a tariff with more than 8 zones is left out", () => {
    const many = (n) => ({ devices: Array.from({ length: n }, (_, i) => device({ id: "d" + i })) });
    assert.equal(normalizeImport(many(500)).devices.length, 500);
    const over = normalizeImport(many(501));
    assert.equal(over.devices.length, 500);
    assert.match(over.problems[0], /Maksymalnie 500 urządzeń\. Pominięto dalsze\./);
    const win = (n) => Array.from({ length: n }, (_, i) => ({ from: `0${i}:00`, to: `0${i}:30`, days: ["pon"] }));
    assert.equal(normalizeImport({ devices: [device({ schedule: win(6) })] }).devices[0].schedule.length, 6);
    const seven = normalizeImport({ devices: [device({ schedule: win(7) })] });
    assert.equal(seven.devices[0].schedule.length, 6);
    assert.match(seven.problems[0], /Maksymalnie 6 przedziałów godzin na urządzenie\. Usunięto nadmiarowe\./);
    const eight = ["00", "03", "06", "09", "12", "15", "18", "21"].map((h, i, a) => ({ from: `${h}:00`, to: `${a[(i + 1) % 8]}:00`, price: 1 }));
    assert.equal(normalizeImport({ tariff: { type: "variable", zones: eight } }).tariff.zones.length, 8);
    const nine = normalizeImport({ tariff: { type: "variable", zones: [...eight, eight[0]] }, devices: [] });
    assert.equal(nine.tariff, undefined);
    assert.match(nine.problems[0], /Taryfa Zmienna: Maksymalnie 8 stref/);
});

test("repairs that change no result are made and listed", () => {
    const r = normalizeImport({
        devices: [
            device({ id: "a", name: "  " + "x".repeat(200) + "  " }),
            device({ id: "a", name: "Drugie", schedule: [{ from: "06:00", to: "07:00", days: ["nd", "pon", "pon", "PON", 1] }] }),
            device({ id: "<b>", name: "Trzecie" }),
        ],
        tariff: { type: "variable", zones: [{ from: "00:00", to: "00:00", price: 1 }], price: null },
    });
    assert.equal(r.devices[0].name.length, 120);
    assert.equal(r.devices[0].id, "a");
    assert.notEqual(r.devices[1].id, "a", "a repeated id gets a new one");
    assert.match(r.devices[2].id, /^\d+$/, "a malformed id gets a new one");
    assert.deepEqual(r.devices[1].schedule[0].days, ["pon", "nd"]);
    assert.deepEqual(r.tariff, { type: "variable", zones: [{ from: "00:00", to: "00:00", price: 1 }] });
    assert.deepEqual(r.problems, []);
    assert.equal(r.notes.length, 3, r.notes.join("\n"));
    assert.match(r.notes.join("\n"), /Nazwę skrócono do 120 znaków/);
    assert.match(r.notes.join("\n"), /Usunięto nieznane lub powtórzone nazwy dni/);
    assert.match(r.notes.join("\n"), /nieaktywnego typu taryfy — Taryfa stała/);
});

test("only a tariff or only devices: the other part stays as it is", () => {
    const r = normalizeImport({ tariff: { type: "fixed", price: 0.7 } });
    assert.equal(r.devices, undefined);
    assert.equal(normalizeImport({ devices: [] }).tariff, undefined);
    assert.deepEqual(normalizeImport({ devices: [] }).devices, [], "an empty list in the file is an empty list");
    const broken = normalizeImport({ tariff: { type: "fixed", price: 0.7 }, devices: ["junk", device({ qty: 0 })] });
    assert.equal(broken.devices, undefined, "a list of only broken devices does not wipe the current ones");
    assert.match(broken.problems.at(-1), /Żadne urządzenie z pliku nie nadawało się do wczytania \(bieżące zostają\)/);
});

test("stored data (lenient): broken parts are left out, never billed", () => {
    const r = normalizeDevices(
        [
            device({ name: "Dobre" }),
            device({ name: "Ujemna moc", power: -500 }),
            device({ name: "Pusta godzina", schedule: [{ from: "08:00", to: "", days: ["pon"] }, { from: "10:00", to: "11:00", days: ["pon"] }] }),
            device({ name: "Bez dni", schedule: [{ from: "08:00", to: "16:00" }] }),
            device({ name: "Zero", schedule: [{ from: "10:00", to: "10:00", days: ["pon"] }] }),
            device({ name: "Nakładanie", schedule: [{ from: "08:00", to: "12:00", days: ["pon"] }, { from: "10:00", to: "14:00", days: ["pon"] }] }),
            "junk",
        ],
        { policy: "lenient" },
    );
    assert.deepEqual(r.devices.map((d) => d.name), ["Dobre", "Pusta godzina", "Bez dni", "Zero", "Nakładanie"]);
    assert.deepEqual(r.devices[1].schedule, [{ from: "10:00", to: "11:00", days: ["pon"] }]);
    assert.deepEqual(r.devices[2].schedule, []);
    assert.deepEqual(r.devices[3].schedule, []);
    assert.equal(r.devices[4].schedule.length, 2, "overlaps are kept (the engine counts them once)");
    assert.equal(r.problems.length, 4, r.problems.join("\n"));
    assert.equal(r.notes.length, 1, r.notes.join("\n"));
});
