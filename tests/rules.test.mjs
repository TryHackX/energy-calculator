import { test } from "node:test";
import assert from "node:assert/strict";
import {
    LIMITS,
    DAYS,
    parseDecimal,
    checkPrice,
    checkPower,
    checkQty,
    checkName,
    parseTime,
    windowParts,
    cleanDays,
    zoneProblems,
    scheduleProblems,
    checkDeviceForm,
    checkRange,
    normalizePeriod,
    normalizeTariff,
    checkTariffBlock,
    defaultTariff,
    RuleError,
} from "../js/rules.js";

const ok = (r) => r.error === undefined;

test("limits are the documented ones", () => {
    assert.deepEqual(
        { ...LIMITS },
        { priceMax: 1000, powerMax: 1000000, qtyMax: 10000, nameMax: 120, slotNameMax: 24, devicesMax: 500, schedulesMax: 6, zonesMax: 8, feesMax: 100000, energyMax: 1000000, cyclesMax: 1000, yearMin: 2000, yearMax: 2100 },
    );
});

test("numbers: plain decimals with a dot or a comma, nothing else", () => {
    const cases = [
        ["1.5", 1.5],
        ["1,5", 1.5],
        [" 2 ", 2],
        [".5", 0.5],
        ["-0", 0],
        [-0, 0],
        [1e3, 1000],
        ["1e3", NaN],
        ["0x10", NaN],
        ["Infinity", NaN],
        [Infinity, NaN],
        ["", NaN],
        ["5.", NaN],
        ["1 000", 1000],
        ["1\xa0000\xa0000,5", 1000000.5],
        ["1 00", NaN],
        ["12 34", NaN],
        ["１２", NaN],
        [null, NaN],
        [true, NaN],
        [[1], NaN],
    ];
    for (const [v, want] of cases) assert.ok(Object.is(parseDecimal(v), want), `${JSON.stringify(v)} -> ${parseDecimal(v)}`);
});

test("price 0–1000 zł/kWh", () => {
    for (const v of [0, "0", 1000, "1000", "0,6212", 1.18]) assert.ok(ok(checkPrice(v)), String(v));
    for (const v of [-0.01, "-1", 1000.01, "", "abc", null, undefined, "1e2"]) assert.ok(!ok(checkPrice(v)), String(v));
    assert.equal(checkPrice("0,6212").value, 0.6212);
});

test("power 0–1 000 000 W, quantity whole 1–10 000", () => {
    for (const v of [0, 1000000, "0.5", "1,5"]) assert.ok(ok(checkPower(v)), String(v));
    for (const v of [-1, 1000000.01, "", "1e3", "0x10"]) assert.ok(!ok(checkPower(v)), String(v));
    for (const v of [1, 10000, "3", "10000"]) assert.ok(ok(checkQty(v)), String(v));
    for (const v of [0, 10001, 1.5, "1,5", "2.9", "1e3", "", -1]) assert.ok(!ok(checkQty(v)), String(v));
});

test("names: trimmed, not blank, cut by whole characters", () => {
    assert.deepEqual(checkName("  Lodówka  "), { value: "Lodówka", cut: false });
    for (const v of ["", "   ", "\u{200b}\u{200b}", "\u{feff}", 5, null]) assert.ok(!ok(checkName(v)), JSON.stringify(v));
    const long = checkName("x".repeat(130));
    assert.equal(long.value.length, 120);
    assert.equal(long.cut, true);
    const family = "\u{1f468}\u{200d}\u{1f469}\u{200d}\u{1f467}";
    const r = checkName("a".repeat(23) + family + "b", 24);
    assert.equal(r.value, "a".repeat(23) + family, "the emoji is kept whole");
    assert.equal(checkName("a".repeat(24) + family, 24).value, "a".repeat(24), "or dropped whole");
    assert.equal(checkName("ab\u{d83d}c").value, "abc", "a lone half of a surrogate pair is removed");
});

test("times: HH:MM 00:00–23:59 only; an empty or half-typed time is no time", () => {
    assert.equal(parseTime("00:00"), 0);
    assert.equal(parseTime("23:59"), 1439);
    for (const v of ["", "24:00", "7:30", "07:60", "07:30:00", "07:30 ", 730, null]) assert.equal(parseTime(v), null, String(v));
    assert.deepEqual(windowParts("08:00", "16:00"), [[480, 960]]);
    assert.deepEqual(windowParts("22:00", "06:00"), [[1320, 1440], [0, 360]], "crosses midnight: two parts");
    assert.deepEqual(windowParts("00:00", "00:00"), [[0, 1440]], "whole day");
    assert.deepEqual(windowParts("23:59", "00:00"), [[1439, 1440]], "00:00 as the end is 24:00");
    assert.deepEqual(windowParts("10:00", "10:00"), [], "0 h");
    assert.equal(windowParts("08:00", ""), null, "never midnight");
});

test("days: known names in week order, without repeats", () => {
    assert.deepEqual(cleanDays(["nd", "pon", "pon", "Mon", "PON", 1, null]), { days: ["pon", "nd"], changed: true });
    assert.deepEqual(cleanDays([...DAYS]), { days: DAYS, changed: false });
    assert.equal(cleanDays("pon,wt"), null);
});

test("zones must cover the day exactly once, with a price each", () => {
    const zp = (rows) => zoneProblems(rows).messages;
    assert.deepEqual(zp([{ from: "22:00", to: "06:00", price: "1,05" }, { from: "06:00", to: "22:00", price: 1.2 }]), []);
    assert.deepEqual(zoneProblems([{ from: "00:00", to: "00:00", price: 1 }]).zones, [{ from: "00:00", to: "00:00", price: 1 }]);
    assert.deepEqual(zp([{ from: "00:00", to: "12:00", price: 1 }, { from: "13:00", to: "00:00", price: 1 }]), ["luka w pokryciu (12:00–13:00)"]);
    assert.deepEqual(zp([{ from: "06:00", to: "00:00", price: 1 }]), ["luka w pokryciu (00:00–06:00)"]);
    assert.deepEqual(zp([{ from: "00:00", to: "13:00", price: 1 }, { from: "12:00", to: "00:00", price: 1 }]), ["strefy nakładają się (12:00–13:00)"]);
    assert.ok(zp([{ from: "10:00", to: "10:00", price: 1 }, { from: "00:00", to: "00:00", price: 1 }]).includes("godziny od–do nie mogą być identyczne (zakres 0 h)"));
    assert.ok(zp([{ from: "00:00", to: "00:00", price: -1 }]).includes("cena musi być liczbą od 0 do 1000 zł/kWh"), "negative price");
    assert.ok(zp([{ from: "00:00", to: "00:00", price: "" }]).length === 1);
    assert.ok(zp([{ from: "", to: "00:00", price: 1 }]).includes("uzupełnij godziny od–do"));
    assert.deepEqual(zp([]), ["brak zdefiniowanych stref"]);
    const eight = ["00", "03", "06", "09", "12", "15", "18", "21"].map((h, i, a) => ({ from: `${h}:00`, to: `${a[(i + 1) % 8]}:00`, price: 1 }));
    assert.deepEqual(zp(eight), [], "8 zones");
    assert.ok(zp([...eight, { from: "00:00", to: "00:00", price: 1 }]).includes("maksymalnie 8 stref"));
    const flags = zoneProblems([{ from: "00:00", to: "13:00", price: 1 }, { from: "12:00", to: "00:00", price: "x" }]).flags;
    assert.deepEqual(flags.map((f) => [f.overlap, f.price]), [[true, false], [true, true]]);
});

test("schedules: valid times, length above 0 h, days, no overlap on a shared day", () => {
    const sp = (rows) => scheduleProblems(rows).messages;
    assert.deepEqual(sp([{ from: "08:00", to: "12:00", days: ["pon"] }, { from: "12:00", to: "14:00", days: ["pon"] }]), []);
    assert.deepEqual(sp([{ from: "08:00", to: "12:00", days: ["pon"] }, { from: "10:00", to: "14:00", days: ["wt"] }]), [], "other day");
    assert.deepEqual(sp([{ from: "08:00", to: "12:00", days: ["pon", "wt"] }, { from: "10:00", to: "14:00", days: ["wt"] }]), ["konflikt godzin: wt 10:00–12:00"]);
    assert.deepEqual(sp([{ from: "22:00", to: "06:00", days: ["pon"] }, { from: "03:00", to: "04:00", days: ["pon"] }]), []);
    assert.deepEqual(sp([{ from: "22:00", to: "06:00", days: ["pon"] }, { from: "05:00", to: "07:00", days: ["wt"] }]), ["konflikt godzin: wt 05:00–06:00"]);
    assert.deepEqual(sp([{ from: "22:00", to: "06:00", days: ["nd"] }, { from: "05:00", to: "07:00", days: ["pon"] }]), ["konflikt godzin: pon 05:00–06:00"], "Sunday night ends on Monday");
    assert.deepEqual(sp([{ from: "22:00", to: "06:00", days: DAYS }, { from: "06:00", to: "22:00", days: DAYS }]), []);
    assert.deepEqual(sp([{ from: "08:00", to: "", days: ["pon"] }]), ["uzupełnij godziny od–do"]);
    assert.deepEqual(sp([{ from: "10:00", to: "10:00", days: ["pon"] }]), ["godziny od–do nie mogą być identyczne (zakres 0 h)"]);
    assert.deepEqual(sp([{ from: "00:00", to: "00:00", days: [] }]), ["zaznacz dni tygodnia w każdym przedziale godzin"]);
    const r = scheduleProblems([{ from: "08:00", to: "12:00", days: ["pon"] }, { from: "11:00", to: "13:00", days: ["pon"] }, { from: "20:00", to: "21:00", days: ["pon"] }]);
    assert.deepEqual(r.flags.map((f) => f.conflict), [true, true, false]);
    assert.deepEqual(r.conflicts, [{ a: 0, b: 1, day: "pon", from: "11:00", to: "12:00" }]);
    const three = scheduleProblems([
        { from: "08:00", to: "12:00", days: ["pon", "wt"] },
        { from: "10:00", to: "14:00", days: ["wt", "śr"] },
        { from: "22:00", to: "09:00", days: ["pon"] },
    ]).conflicts;
    assert.deepEqual(three, [
        { a: 0, b: 1, day: "wt", from: "10:00", to: "12:00" },
        { a: 0, b: 2, day: "wt", from: "08:00", to: "09:00" },
    ]);
    assert.deepEqual(scheduleProblems([{ from: "08:00", to: "12:00", days: ["pon"] }]).conflicts, []);
});

test("device form: one message per broken field, a clean device when all is right", () => {
    const row = { from: "00:00", to: "00:00", days: DAYS };
    const good = checkDeviceForm({ name: " Pralka ", power: "2000", qty: "1", schedule: [row] });
    assert.deepEqual(good.device, { name: "Pralka", power: 2000, qty: 1, schedule: [{ from: "00:00", to: "00:00", days: DAYS }] });
    const bad = checkDeviceForm({ name: "", power: "-5", qty: "1.5", schedule: [] });
    assert.equal(bad.device, null);
    assert.equal(bad.fields.name, "Podaj nazwę urządzenia.");
    assert.equal(bad.fields.power, "Moc musi być liczbą od 0 do 1\xa0000\xa0000 W.");
    assert.equal(bad.fields.qty, "Ilość musi być liczbą całkowitą od 1 do 10\xa0000.");
    assert.deepEqual(bad.schedule.messages, ["Dodaj co najmniej jeden przedział godzin pracy."]);
    assert.equal(checkDeviceForm({ name: "x".repeat(121), power: 1, qty: 1, schedule: [row] }).fields.name, "Nazwa może mieć najwyżej 120 znaków.");
    assert.equal(checkDeviceForm({ name: "a", power: "1e3", qty: 1, schedule: [row] }).device, null, "no 1e3 in a form");
});

test("dates: real dates in 2000–2100, swapped into order", () => {
    assert.deepEqual(checkRange("2026-02-10", "2026-02-01").period, { type: "range", from: "2026-02-01", to: "2026-02-10" });
    assert.deepEqual(checkRange("2000-01-01", "2100-12-31").period, { type: "range", from: "2000-01-01", to: "2100-12-31" });
    assert.equal(checkRange("9999-12-31", "10000-01-01").error, "nieprawidłowa data", "the 5-digit year is not a date here");
    assert.equal(checkRange("2026-01-01", "2101-01-01").error, "daty muszą mieścić się w latach 2000–2100");
    assert.equal(checkRange("1999-12-31", "2026-01-01").error, "daty muszą mieścić się w latach 2000–2100");
    assert.equal(checkRange("0001-01-01", "0001-01-10").error, "daty muszą mieścić się w latach 2000–2100", "years 0–99 are not 19xx");
    assert.equal(checkRange("2026-13-45", "2027-02-28").error, "nieprawidłowa data", "not silently 2027-02-14");
    assert.deepEqual(checkRange("", "2026-01-01").fields, { from: true, to: false });
});

test("stored periods", () => {
    assert.deepEqual(normalizePeriod(null), { period: null });
    assert.deepEqual(normalizePeriod({ year: 2026, month: 0 }), { period: { year: 2026, month: 0 } });
    assert.deepEqual(normalizePeriod({ year: 2100, month: 11 }), { period: { year: 2100, month: 11 } });
    for (const bad of [{ year: 2026, month: 12 }, { year: 2026, month: -1 }, { year: 50, month: 1 }, { year: 2101, month: 0 }, { year: "2026", month: 1 }, { year: 2026.5, month: 1 }, { type: "range", from: 1, to: 2 }, { type: "range", year: 2026, month: 1 }, "x", []])
        assert.ok(normalizePeriod(bad).error, JSON.stringify(bad));
});

test("tariff: the active type must be valid; other types' values are kept only when valid", () => {
    assert.deepEqual(normalizeTariff({ type: "fixed", price: "1,20" }).tariff, { type: "fixed", price: 1.2 });
    assert.deepEqual(normalizeTariff(defaultTariff()).tariff, defaultTariff(), "the default tariff is valid, all three blocks");
    assert.throws(() => normalizeTariff({ type: "fixed", price: 1500 }), (e) => e instanceof RuleError && /Taryfa stała: Cena musi być liczbą od 0 do 1000 zł\/kWh \(jest 1500\)/.test(e.message));
    assert.throws(() => normalizeTariff({ type: "variable", zones: [{ from: "00:00", to: "00:00", price: -1 }] }), /Taryfa ze strefami, strefa 1: Cena/);
    assert.throws(() => normalizeTariff({ type: "G11" }), /Nieznany typ taryfy/);
    assert.throws(() => normalizeTariff({ type: "variableX", days: { pon: [{ from: "00:00", to: "00:00", price: 1 }] } }), (e) => e.day === "wt" && /dzień WT/.test(e.message));
    const r = normalizeTariff({ type: "fixed", price: 1, zones: [{ from: "x", to: "00:00", price: 1 }], days: null });
    assert.deepEqual(r.tariff, { type: "fixed", price: 1 });
    assert.equal(r.notes.length, 2, "the broken inactive blocks are named in notes");
    assert.match(r.notes[0], /Taryfa ze strefami, strefa 1/);
    assert.equal(normalizeTariff({ type: "variable" }, { policy: "lenient" }).tariff, null);
    assert.deepEqual(checkTariffBlock("fixed", { price: "0.95" }), { block: { price: 0.95 } });
});
