// Import of an exported file (normalizeImport in js/rules.js): what is accepted, what is refused
// with which message, what is repaired, and that exports round-trip unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeImport, normalizeDevices, defaultTariff, RuleError } from "../js/rules.js";
import { DAYS } from "./helpers.mjs";

const refused = (data, re) => assert.throws(() => normalizeImport(data), (e) => e instanceof RuleError && re.test(e.message), JSON.stringify(data).slice(0, 80));
const device = (o = {}) => ({ id: "a1", name: "Lodówka", power: 100, qty: 1, schedule: [{ from: "00:00", to: "00:00", days: [...DAYS] }], ...o });
// what "Eksport JSON" writes
const exported = (tariff, devices, period = null) => JSON.stringify({ tariff, devices, period }, null, 2);

test("not a calculator file: refused, nothing taken", () => {
    for (const v of [null, [], "x", 12, true]) refused(v, /^Plik nie zawiera konfiguracji kalkulatora\.$/);
    refused({}, /^Plik nie zawiera konfiguracji kalkulatora\.$/);
    refused({ name: "package", version: "1.0.0" }, /konfiguracji kalkulatora/);
    refused({ tariff: null, devices: null }, /konfiguracji kalkulatora/);
    refused(JSON.parse('{"__proto__":{"tariff":{"type":"fixed","price":7}}}'), /konfiguracji kalkulatora/);
});

test("prototype keys never become values", () => {
    const r = normalizeImport(JSON.parse('{"tariff":{"type":"fixed","price":1,"__proto__":{"polluted":"yes"}},"constructor":{"prototype":{"polluted":"yes"}}}'));
    assert.deepEqual(Object.keys(r.tariff), ["type", "price"]);
    assert.equal({}.polluted, undefined);
    refused(JSON.parse('{"devices":[{"id":"x","name":"n","__proto__":{"power":5,"qty":1},"schedule":[]}]}'), /Moc musi być liczbą/);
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
            assert.deepEqual(r.notes, []);
            assert.equal(exported(r.tariff, r.devices, r.period), exported(tariff, devices, period), "byte-identical re-export");
        }
});

test("an export written by version 1.0.0 still loads", () => {
    // exactly what 1.0.0 wrote: first-run tariff (all three blocks), a device from the form, no period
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
    assert.deepEqual([r.devices[1].power, r.devices[1].qty], [12, 1], "numbers kept as strings by old imports");
    assert.equal(r.hasPeriod, false, "no period in an old file: the current one stays");
    assert.deepEqual(r.notes, ["Urządzenie 2 „Router”: Brak godzin pracy — urządzenie liczy się jako 0 kWh."]);
});

test("values the old forms accepted: refused with a message that names the place and the range", () => {
    const t = (tariff) => ({ tariff });
    refused(t({ type: "fixed", price: 1500 }), /^Taryfa stała: Cena musi być liczbą od 0 do 1000 zł\/kWh \(jest 1500\)\.$/);
    refused(t({ type: "variable", zones: [{ from: "00:00", to: "00:00", price: -1 }] }), /^Taryfa Zmienna, strefa 1: Cena musi być liczbą od 0 do 1000 zł\/kWh \(jest -1\)\.$/);
    refused({ devices: [device({ power: 2e6 })] }, /^Urządzenie 1 „Lodówka”: Moc musi być liczbą od 0 do 1\xa0000\xa0000 W \(jest 2000000\)\.$/);
    refused({ devices: [device({ qty: 20000 })] }, /^Urządzenie 1 „Lodówka”: Ilość musi być liczbą całkowitą od 1 do 10\xa0000 \(jest 20000\)\.$/);
    refused({ devices: [device({ schedule: [{ from: "08:00", to: "", days: ["pon"] }] })] }, /^Urządzenie 1 „Lodówka”, przedział godzin 1: Uzupełnij godziny od–do\.$/);
});

test("form rules apply to files: overlaps, 0 h windows, windows without days, quantities", () => {
    refused({ devices: [device({ schedule: [{ from: "08:00", to: "12:00", days: ["pon"] }, { from: "10:00", to: "14:00", days: ["pon"] }] })] }, /Konflikt godzin: pon 10:00–12:00/);
    refused({ devices: [device({ schedule: [{ from: "10:00", to: "10:00", days: ["pon"] }] })] }, /identyczne/);
    refused({ devices: [device({ schedule: [{ from: "08:00", to: "16:00", days: ["Mon"] }] })] }, /Zaznacz dni tygodnia/);
    for (const q of [1.4, 1.5, 0.6, "1,5", "1e3", 0]) refused({ devices: [device({ qty: q })] }, /Ilość musi być liczbą całkowitą/);
    for (const p of ["0x10", " 1e3 ", "Infinity", true, [], null, "", -1, 1e6 + 1]) refused({ devices: [device({ power: p })] }, /Moc musi być liczbą/);
    for (const v of ["7:30", "07:60", "24:00", "07:30:00", "07:30 ", 730]) refused({ devices: [device({ schedule: [{ from: v, to: "00:00", days: ["pon"] }] })] }, /Nieprawidłowa godzina|Uzupełnij/);
    refused({ tariff: { type: "variable", zones: [{ from: "00:00", to: "12:00", price: 1 }] } }, /Luka w pokryciu \(12:00–00:00\)/);
    refused({ tariff: { type: "variable", zones: [{ from: "00:00", to: "13:00", price: 1 }, { from: "12:00", to: "00:00", price: 1 }] } }, /Strefy nakładają się \(12:00–13:00\)/);
    refused({ tariff: { type: "variable", zones: [{ from: "10:00", to: "10:00", price: 1 }, { from: "00:00", to: "00:00", price: 1 }] } }, /identyczne/);
    refused({ tariff: { type: "variableX", days: null } }, /Taryfa ZmiennaX: Brak zdefiniowanych stref/);
    refused({ tariff: { price: 1 } }, /^Nieznany typ taryfy\.$/);
});

test("limits: 500 devices, 6 windows, 8 zones", () => {
    const many = (n) => ({ devices: Array.from({ length: n }, (_, i) => device({ id: "d" + i })) });
    assert.equal(normalizeImport(many(500)).devices.length, 500);
    refused(many(501), /maksymalnie 500 urządzeń/i);
    const win = (n) => Array.from({ length: n }, (_, i) => ({ from: `0${i}:00`, to: `0${i}:30`, days: ["pon"] }));
    assert.equal(normalizeImport({ devices: [device({ schedule: win(6) })] }).devices[0].schedule.length, 6);
    refused({ devices: [device({ schedule: win(7) })] }, /maksymalnie 6 przedziałów/i);
    const eight = ["00", "03", "06", "09", "12", "15", "18", "21"].map((h, i, a) => ({ from: `${h}:00`, to: `${a[(i + 1) % 8]}:00`, price: 1 }));
    assert.equal(normalizeImport({ tariff: { type: "variable", zones: eight } }).tariff.zones.length, 8);
    refused({ tariff: { type: "variable", zones: [...eight, eight[0]] } }, /Maksymalnie 8 stref/);
    const deep = JSON.parse('{"devices":' + "[".repeat(100000) + "]".repeat(100000) + "}");
    refused(deep, /Urządzenie 1: Nieprawidłowy zapis/);
});

test("repairs that change no result are made and listed", () => {
    const r = normalizeImport({
        devices: [
            device({ id: "a", name: "  " + "x".repeat(200) + "  " }),
            device({ id: "a", name: "Drugie", schedule: [{ from: "06:00", to: "07:00", days: ["nd", "pon", "pon", "PON", 1] }] }),
            device({ id: "<b>", name: "Trzecie" }),
        ],
        tariff: { type: "variable", zones: [{ from: "00:00", to: "00:00", price: 1 }], price: null },
        period: { year: 1999, month: 0 },
    });
    assert.equal(r.devices[0].name.length, 120);
    assert.equal(r.devices[0].id, "a");
    assert.notEqual(r.devices[1].id, "a", "a repeated id gets a new one");
    assert.match(r.devices[2].id, /^\d+$/, "a malformed id gets a new one");
    assert.deepEqual(r.devices[1].schedule[0].days, ["pon", "nd"]);
    assert.deepEqual(r.tariff, { type: "variable", zones: [{ from: "00:00", to: "00:00", price: 1 }] });
    assert.equal(r.hasPeriod, false);
    assert.equal(r.notes.length, 4, r.notes.join("\n"));
    assert.match(r.notes.join("\n"), /Nazwę skrócono do 120 znaków/);
    assert.match(r.notes.join("\n"), /Usunięto nieznane lub powtórzone nazwy dni/);
    assert.match(r.notes.join("\n"), /nieaktywnego typu taryfy — Taryfa stała/);
    assert.match(r.notes.join("\n"), /Pominięto okres z pliku \(daty muszą mieścić się w latach 2000–2100\)/);
});

test("only a tariff or only devices: the other part stays as it is", () => {
    const r = normalizeImport({ tariff: { type: "fixed", price: 0.7 } });
    assert.equal(r.devices, undefined);
    assert.equal(normalizeImport({ devices: [] }).tariff, undefined);
    assert.deepEqual(normalizeImport({ devices: [] }).devices, []);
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
