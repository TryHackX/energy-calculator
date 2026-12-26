import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { computeTotals } from "../js/calculator.js";
import { easter, holidaysOf, holidayCounts, dateFromDayNumber, dayNumber, isoDate } from "../js/calendar.js";
import { checkDeviceForm, checkTariffBlock, normalizeDevices, normalizeImport, normalizeTariff, normalizeSlots, defaultTariff, RuleError } from "../js/rules.js";
import { describeTariff } from "../js/tariff-text.js";
import { usageText } from "../js/device-text.js";
import { ZONE_PRESETS, DEVICE_PRESETS } from "../js/presets.js";
import { linkFor, readLink, hasLink } from "../js/link.js";
import { DAYS, approx, dev, sch, fixed, zone, variableX } from "./helpers.mjs";

const near = (a, b, text) => assert.ok(approx(a, b, 1e-6), `${text ?? ""} ${a} vs ${b}`);
const ALL = [sch("00:00", "00:00")];
const form = (x) => ({ name: "Lodówka", qty: "1", schedule: ALL, ...x });

test("a device that works part of the time uses that part of the energy", () => {
    const full = computeTotals(fixed(1), [dev(150, 2, ALL)]),
        part = computeTotals(fixed(1), [{ ...dev(150, 2, ALL), duty: 30 }]);
    near(part.monthKw, full.monthKw * 0.3);
    near(part.yearCost, full.yearCost * 0.3);
});

test("yearly use from the label: the year shows it, whatever the hours, and the price goes by the hours", () => {
    const fridge = { ...dev(25, 1, ALL), label: { kwh: 219, per: "year" } };
    near(computeTotals(fixed(1), [fridge], { year: 2026, month: 0 }).yearKw, 219);
    near(computeTotals(fixed(1), [{ ...fridge, qty: 3, schedule: [sch("22:00", "06:00")] }], { year: 2026, month: 0 }).yearKw, 657);
    const cheapNight = { type: "variable", zones: [zone("22:00", "06:00", 0.5), zone("06:00", "22:00", 1)] };
    near(computeTotals(cheapNight, [{ ...fridge, schedule: [sch("22:00", "06:00")] }], { year: 2026, month: 0 }).yearCost, 109.5);
});

test("use of one cycle times the number of cycles in a week", () => {
    const washer = { ...dev(2000, 1, [sch("16:00", "18:00")]), label: { kwh: 0.7, per: "cycle", cycles: 5 } };
    near(computeTotals(fixed(2), [washer]).monthKw, (0.7 * 5 * 30) / 7);
    near(computeTotals(fixed(2), [washer]).monthCost, (2 * 0.7 * 5 * 30) / 7);
});

test("a skipped device stays on the list and leaves the sum", () => {
    const a = dev(1000, 1, ALL),
        b = { ...dev(500, 1, ALL), off: true },
        both = computeTotals(fixed(1), [a, b]),
        alone = computeTotals(fixed(1), [a]);
    assert.equal(both.monthCost, alone.monthCost);
    near(both.devices[1].monthCost, 360);
});

test("monthly charges: one for a month, twelve for a year, by days for a range", () => {
    const t = { ...fixed(1), fees: 30 },
        fees = (period) => computeTotals(t, [], period).fees;
    assert.deepEqual(fees(null), { month: 30, year: 360 });
    assert.deepEqual(fees({ year: 2026, month: 1 }), { month: 30, year: 360 });
    near(fees({ type: "range", from: "2026-01-01", to: "2026-03-31" }).month, 90);
    near(fees({ type: "range", from: "2026-01-17", to: "2026-02-14" }).month, 30 * (15 / 31 + 14 / 28));
    assert.equal(computeTotals(fixed(1), []).fees.year, 0);
});

test("Easter and the days off that move with it", () => {
    assert.deepEqual(
        [2000, 2024, 2025, 2026, 2027, 2038, 2100].map((y) => isoDate(easter(y))),
        ["2000-04-23", "2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2038-04-25", "2100-03-28"],
    );
    const days = holidaysOf(2026).map((n) => isoDate(dateFromDayNumber(n)));
    assert.deepEqual(days, [
        "2026-01-01", "2026-01-06", "2026-04-05", "2026-04-06", "2026-05-01", "2026-05-03", "2026-05-24",
        "2026-06-04", "2026-08-15", "2026-11-01", "2026-11-11", "2026-12-24", "2026-12-25", "2026-12-26",
    ]);
    assert.equal(holidaysOf(2024).length, 13);
    assert.equal(holidaysOf(2010).length, 12);
    assert.deepEqual(holidayCounts(dayNumber(2026, 12, 1), 31), [0, 0, 0, 1, 1, 1, 0]);
    assert.deepEqual(holidayCounts(dayNumber(2026, 12, 25), 0), [0, 0, 0, 0, 0, 0, 0]);
});

test("holidays priced like a Sunday, the hours of work stay those of the day", () => {
    const plain = variableX((d) => [zone("00:00", "00:00", d === "nd" ? 0.5 : 1)]),
        feast = { ...plain, holidays: true },
        december = { year: 2026, month: 11 },
        device = [dev(1000, 1, [sch("10:00", "12:00", ["pt"])])];
    near(computeTotals(plain, device, december).monthCost, 8);
    near(computeTotals(feast, device, december).monthCost, 7, "Friday the 25th");
    near(computeTotals(feast, device, december).monthKw, 8);
    near(computeTotals(feast, device).monthCost, computeTotals(plain, device).monthCost, "30 days have no dates");
    assert.deepEqual(computeTotals({ ...fixed(1), holidays: true }, device, december).monthCost, 8);
});

test("the device form: three ways to say how much it uses", () => {
    const ok = (x) => checkDeviceForm(form(x)).device,
        bad = (x) => Object.entries(checkDeviceForm(form(x)).fields).filter(([, v]) => v).map(([k]) => k);
    assert.deepEqual(ok({ power: "150" }), { name: "Lodówka", power: 150, qty: 1, schedule: ALL });
    assert.equal(ok({ mode: "duty", power: "150", duty: "33,3" }).duty, 33.3);
    assert.ok(!("duty" in ok({ mode: "duty", power: "150", duty: "100" })));
    const label = ok({ mode: "label", power: "nieważne", energy: "219", per: "year" });
    assert.deepEqual(label.label, { kwh: 219, per: "year" });
    assert.equal(label.power, 25, "older versions see the average power");
    assert.deepEqual(ok({ mode: "label", energy: "0,7", per: "cycle", cycles: "4" }).label, { kwh: 0.7, per: "cycle", cycles: 4 });
    assert.deepEqual(bad({ mode: "duty", power: "", duty: "0" }), ["power", "duty"]);
    assert.deepEqual(bad({ mode: "duty", power: "10", duty: "101" }), ["duty"]);
    assert.deepEqual(bad({ mode: "label", energy: "0", per: "year", cycles: "x" }), ["energy"]);
    assert.deepEqual(bad({ mode: "label", energy: "1", per: "cycle", cycles: "0" }), ["cycles"]);
});

test("new fields of a device survive saving; broken ones are named and left out", () => {
    const raw = { id: "a", name: "X", power: 10, qty: 1, schedule: ALL },
        read = (x) => normalizeDevices([{ ...raw, ...x }], { policy: "lenient" });
    for (const x of [{ duty: 30 }, { label: { kwh: 200, per: "year" } }, { label: { kwh: 1, per: "cycle", cycles: 2.5 } }, { off: true }]) assert.deepEqual(read(x).devices[0], { ...raw, ...x });
    assert.deepEqual(read({ off: false, duty: 100 }).devices[0], raw);
    for (const x of [{ duty: 0 }, { duty: "dużo" }, { label: 5 }, { label: { kwh: 1, per: "day" } }, { label: { kwh: 1, per: "cycle" } }]) {
        const r = read(x);
        assert.deepEqual([r.devices[0], r.notes.length], [raw, 1], JSON.stringify(x));
        assert.throws(() => normalizeDevices([{ ...raw, ...x }]), RuleError);
    }
});

test("monthly charges and holidays are kept with the tariff", () => {
    const t = { type: "fixed", price: 1, fees: 24.5, holidays: true };
    assert.deepEqual(normalizeTariff(t).tariff, t);
    assert.deepEqual(normalizeTariff({ ...t, fees: 0, holidays: "tak" }).tariff, { type: "fixed", price: 1 });
    assert.throws(() => normalizeTariff({ ...t, fees: -1 }), RuleError);
    const r = normalizeTariff({ ...t, fees: "x" }, { policy: "lenient" });
    assert.deepEqual([r.tariff.fees, r.notes.length], [undefined, 1]);
    assert.match(describeTariff(t).short, /opłaty stałe 24,50\szł na miesiąc$/);
    assert.match(describeTariff({ ...defaultTariff(), type: "variableX", holidays: true }).short, /święta jak niedziela$/);
    assert.doesNotMatch(describeTariff(t).short, /święta/);
});

test("a copy with profiles: read with them, and a file with nothing but profiles is enough", () => {
    const slot = { name: "Dom", savedAt: null, tariff: fixed(1), devices: [], period: null },
        file = { format: "kwh-backup", version: 1, tariff: fixed(2), devices: [], period: null, slots: [slot, null, null] };
    assert.deepEqual(normalizeImport(file).slots, normalizeSlots(file.slots).slots);
    assert.deepEqual(normalizeImport(file).tariff, fixed(2));
    assert.equal(normalizeImport({ slots: [null, slot, null] }).slots[1].name, "Dom");
    assert.throws(() => normalizeImport({ slots: [null, null, null] }), RuleError);
    assert.ok(!("slots" in normalizeImport({ tariff: fixed(1) })));
});

test("ready hours and typical devices pass the same rules as typed ones", () => {
    for (const make of Object.values(ZONE_PRESETS)) {
        const { type, block } = make({ low: 0.6, high: 1.2 });
        assert.ok(checkTariffBlock(type, block).block, type);
    }
    assert.ok(ZONE_PRESETS.g12w({ low: 1, high: 2 }).block.days.sob.every((x) => x.price === 1));
    const { devices } = normalizeDevices(DEVICE_PRESETS.map((d, i) => ({ power: 1, qty: 1, ...d, id: `p${i}` })));
    assert.equal(devices.length, DEVICE_PRESETS.length);
    assert.equal(new Set(DEVICE_PRESETS.map((d) => d.name)).size, DEVICE_PRESETS.length);
});

test("how a device's use is said", () => {
    const say = (x) => usageText(x).replace(/\xa0/g, " ");
    assert.equal(say({ power: 150 }), "150 W");
    assert.equal(say({ power: 150, duty: 30 }), "150 W, pracuje 30% czasu");
    assert.equal(say({ power: 25, label: { kwh: 220, per: "year" } }), "220 kWh na rok");
    assert.equal(say({ power: 9, label: { kwh: 0.8, per: "cycle", cycles: 5 } }), "0,8 kWh na cykl, 5 cykli w tygodniu");
    assert.equal(say({ power: 9, label: { kwh: 1, per: "cycle", cycles: 1 } }), "1 kWh na cykl, 1 cykl w tygodniu");
});

test("a link carries the whole calculation and says when it is broken or too big", async () => {
    const data = { tariff: fixed(1.18), devices: [{ id: "a", ...dev(150, 1, ALL), name: "Żarówka „łazienka” 💡" }], period: null },
        link = await linkFor(data, "https://example.org/kwh/?x=1#stary");
    assert.ok(link.startsWith("https://example.org/kwh/?x=1#w="));
    const hash = new URL(link).hash;
    assert.ok(hasLink(hash) && !hasLink("#coś"));
    assert.deepEqual(await readLink(hash), data);
    assert.deepEqual(await readLink("#j=" + Buffer.from(JSON.stringify(data)).toString("base64url")), data);
    for (const broken of [hash.slice(0, -9), "#w=", "#w=%%%", "#j=bm8"]) await assert.rejects(readLink(broken), RuleError, broken);
    const noise = Array.from({ length: 400 }, (_, i) => ({ id: `d${i}`, ...dev(i * 7.13, 1, ALL), name: createHash("sha256").update(String(i)).digest("hex") }));
    await assert.rejects(linkFor({ ...data, devices: noise }, "https://example.org/"), /za duże na link/);
    await assert.rejects(readLink(new URL(await linkFor({ x: "a".repeat(1100000) }, "https://example.org/")).hash), /za duże/);
});
