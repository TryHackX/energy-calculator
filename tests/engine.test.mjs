import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTotals, calculateDeviceStats } from "../js/calculator.js";
import { DAYS, approx, refTotals, dev, sch, fixed, variable, zone, variableX } from "./helpers.mjs";

const THIS_YEAR = new Date().getFullYear();
const daysInYear = (y) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);
const KEYS = ["dayKw", "dayCost", "monthKw", "monthCost", "yearKw", "yearCost"];

function expectTotals(devices, tariff, period, hand = null, label = "") {
    const got = computeTotals(tariff, devices, period);
    const ref = refTotals(devices, tariff, period, THIS_YEAR);
    const where = `${label} ${JSON.stringify(period)}`;
    for (const k of KEYS) {
        assert.ok(approx(got[k], ref[k]), `${where} ${k}: engine ${got[k]} vs reference ${ref[k]}`);
        if (hand && hand[k] !== undefined) assert.ok(approx(got[k], hand[k]), `${where} ${k}: engine ${got[k]} vs hand ${hand[k]}`);
    }
    if (hand && hand.days !== undefined) assert.equal(got.days, hand.days, where);
    if (hand && hand.year !== undefined) assert.equal(got.year, hand.year, where);
    return got;
}

const D24 = [dev(1000, 1, [sch("00:00", "00:00")])];

test("fixed price, 24 h device: 30 days, months 28–31, leap years, year figure", () => {
    const Y = daysInYear(THIS_YEAR);
    expectTotals(D24, fixed(1), null, { dayKw: 24, dayCost: 24, monthKw: 720, monthCost: 720, yearKw: 24 * Y, yearCost: 24 * Y, days: 30, year: THIS_YEAR });
    expectTotals(D24, fixed(1), { year: 2026, month: 1 }, { monthKw: 672, dayKw: 24, yearKw: 8760, days: 28, year: 2026 });
    expectTotals(D24, fixed(1), { year: 2028, month: 1 }, { monthKw: 696, yearKw: 8784, days: 29 });
    expectTotals(D24, fixed(1), { year: 2026, month: 3 }, { monthKw: 720, days: 30 });
    expectTotals(D24, fixed(1), { year: 2026, month: 0 }, { monthKw: 744, days: 31 });
    expectTotals(D24, fixed(1), { year: 2100, month: 1 }, { monthKw: 672, yearKw: 8760, days: 28 }, "2100 is not a leap year");
    expectTotals(D24, fixed(1), { year: 2000, month: 1 }, { monthKw: 696, yearKw: 8784, days: 29 }, "2000 is");
});

test("custom ranges: inclusive end, across a year end, a whole leap year", () => {
    expectTotals(D24, fixed(1), { type: "range", from: "2026-07-01", to: "2026-09-15" }, { monthKw: 1848, dayKw: 24, days: 77 });
    expectTotals(D24, fixed(1), { type: "range", from: "2026-03-29", to: "2026-03-29" }, { monthKw: 24, days: 1 });
    expectTotals(D24, fixed(1), { type: "range", from: "2026-12-25", to: "2027-01-05" }, { monthKw: 288, yearKw: 8760, days: 12, year: 2026 });
    expectTotals(D24, fixed(1), { type: "range", from: "2028-01-01", to: "2028-12-31" }, { monthKw: 8784, days: 366 });
    expectTotals(D24, fixed(1), { type: "range", from: "2000-01-01", to: "2100-12-31" }, { monthKw: 24 * 36890, days: 36890 });
    const rev = computeTotals(fixed(1), D24, { type: "range", from: "2026-02-10", to: "2026-02-01" });
    assert.deepEqual([rev.monthKw, rev.days, rev.dayKw], [240, 10, 24]);
});

test("DST weeks and days: whole calendar days in any time zone", () => {
    const sunday = [dev(1000, 1, [sch("00:00", "00:00", ["nd"])])];
    expectTotals(sunday, fixed(1), { year: 2026, month: 2 }, { monthKw: 120 }, "March 2026: 5 Sundays, the 29th starts DST");
    expectTotals(sunday, fixed(1), { year: 2026, month: 9 }, { monthKw: 96 }, "October 2026: 4 Sundays, the 25th ends DST");
    expectTotals(D24, fixed(1), { type: "range", from: "2026-03-23", to: "2026-03-29" }, { monthKw: 168, days: 7 });
    expectTotals(D24, fixed(1), { type: "range", from: "2026-10-19", to: "2026-10-25" }, { monthKw: 168, days: 7 });
    expectTotals(sunday, fixed(1), { type: "range", from: "2026-03-29", to: "2026-04-04" }, { monthKw: 24 });
    expectTotals(sunday, fixed(1), { type: "range", from: "2026-10-25", to: "2026-10-31" }, { monthKw: 24 });
    assert.equal(calculateDeviceStats(D24[0], fixed(1), { type: "range", from: "2026-03-01", to: "2026-10-31" }).days, 245);
    for (let y = 2018; y <= 2030; y++)
        for (const m of [3, 10]) {
            const last = new Date(Date.UTC(y, m, 0));
            const d = last.getUTCDate() - last.getUTCDay();
            const iso = (dd) => `${y}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
            const s = calculateDeviceStats(D24[0], fixed(1), { type: "range", from: iso(d - 6), to: iso(d) });
            assert.equal(s.days, 7);
            assert.equal(s.monthKw, 168);
        }
});

test("zones and schedules crossing midnight", () => {
    const g12 = variable([zone("22:00", "06:00", 0.5), zone("06:00", "22:00", 1.0)]);
    expectTotals([dev(1000, 1, [sch("22:00", "06:00")])], g12, null, { dayKw: 8, dayCost: 4, monthKw: 240, monthCost: 120 });
    expectTotals([dev(1000, 1, [sch("21:00", "07:00")])], g12, null, { dayKw: 10, dayCost: 6 });
    const def = variable([zone("22:00", "06:00", 1.05), zone("06:00", "13:00", 1.2), zone("13:00", "15:00", 1.05), zone("15:00", "22:00", 1.2)]);
    expectTotals([dev(2000, 1, [sch("12:00", "16:00")])], def, null, { dayKw: 8, dayCost: 9 }, "1 h @1.2 + 2 h @1.05 + 1 h @1.2, 2 kW");
});

test("minutes and end times", () => {
    expectTotals([dev(100, 3, [sch("07:30", "23:59")])], fixed(0.8), null, { dayKw: 4.945, dayCost: 3.956, monthKw: 148.35 }, "989 min × 0.3 kW");
    expectTotals([dev(6000, 1, [sch("23:59", "00:00")])], fixed(1), null, { dayKw: 0.1 }, "1 minute");
    expectTotals([dev(60000, 1, [sch("00:00", "23:59")])], fixed(1), null, { dayKw: 1439 });
});

test("weekdays", () => {
    const mwf = [dev(2000, 1, [sch("08:00", "16:00", ["pon", "śr", "pt"])])];
    expectTotals(mwf, fixed(1), null, { dayKw: 48 / 7, monthKw: (30 * 48) / 7 });
    expectTotals(mwf, fixed(1), { year: 2026, month: 9 }, { monthKw: 208, yearKw: 2496 }, "Oct 2026: 4 + 4 + 5 days");
    const tue = [dev(1000, 1, [sch("10:00", "11:00", ["wt"])])];
    expectTotals(tue, fixed(1), { year: 2028, month: 1 }, { monthKw: 5 });
    expectTotals(tue, fixed(1), { year: 2026, month: 1 }, { monthKw: 4 });
});

test("ZmiennaX: each day's own zones; the part of a night window after midnight belongs to the next day", () => {
    const week = variableX((d) => [zone("00:00", "00:00", d === "sob" || d === "nd" ? 0.5 : 1.0)]);
    expectTotals(D24, week, null, { dayCost: (5 * 24 + 2 * 12) / 7 });
    const fridayNight = [dev(1000, 1, [sch("22:00", "06:00", ["pt"])])];
    expectTotals(fridayNight, week, null, { dayKw: 8 / 7, dayCost: 5 / 7 }, "2 h at Friday's 1.00, 6 h at Saturday's 0.50");
    const sundayNight = [dev(1000, 1, [sch("22:00", "06:00", ["nd"])])];
    expectTotals(sundayNight, week, null, { dayCost: 7 / 7 }, "2 h at Sunday's 0.50, 6 h at Monday's 1.00");
});

test("a night window at the edges of a period: only the hours inside it count", () => {
    const saturdays = [dev(1000, 1, [sch("22:00", "06:00", ["sob"])])];
    expectTotals(saturdays, fixed(1), { year: 2026, month: 9 }, { monthKw: 34 }, "October 2026 ends on a Saturday: 4 × 8 h + 2 h");
    expectTotals(saturdays, fixed(1), { year: 2026, month: 10 }, { monthKw: 38 }, "November 2026 starts with the 6 h of that night");
    expectTotals(saturdays, fixed(1), { type: "range", from: "2026-10-31", to: "2026-11-01" }, { monthKw: 8 });
    expectTotals([dev(1000, 1, [sch("22:00", "06:00")])], fixed(1), { year: 2026, month: 9 }, { monthKw: 248 }, "every day: unchanged");
});

test("overlapping windows of one device are counted once", () => {
    expectTotals([dev(1000, 1, [sch("08:00", "12:00"), sch("10:00", "14:00")])], fixed(1), null, { dayKw: 6 });
    expectTotals([dev(1000, 1, [sch("00:00", "00:00"), sch("22:00", "06:00")])], fixed(1), null, { dayKw: 24 });
});

test("what the rules refuse is not billed: no midnight for an empty time, no NaN, no negative totals", () => {
    const zero = { dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 };
    const pick = (r) => Object.fromEntries(KEYS.map((k) => [k, r[k]]));
    for (const devices of [
        [dev(1000, 1, [sch("08:00", "")])],
        [dev(1000, 1, [sch("", "10:00")])],
        [dev(1000, 1, [sch("10:00", "10:00")])],
        [dev(1000, 1, [{ from: "00:00", to: "00:00" }])],
        [dev(1000, 1, [{ from: "00:00", to: "00:00", days: "pon,wt" }])],
        [dev(-500, 1, [sch("00:00", "00:00")])],
        [dev("abc", 1, [sch("00:00", "00:00")])],
        [dev(1000, 1.5, [sch("00:00", "00:00")])],
        [dev(2e6, 1, [sch("00:00", "00:00")])],
        [dev(1000, 1, null)],
        [null, "x", 5],
    ])
        assert.deepEqual(pick(computeTotals(fixed(1), devices, null)), zero, JSON.stringify(devices));
    for (const tariff of [null, { type: "G11" }, fixed(-1), fixed("abc"), variable([zone("00:00", "12:00", 1)]), { type: "variableX", days: { pon: [zone("00:00", "00:00", 1)] } }])
        assert.deepEqual(pick(computeTotals(tariff, D24, null)), zero, JSON.stringify(tariff));
    expectTotals([dev("100", "2", [sch("00:00", "00:00")])], fixed("1.5"), null, { dayKw: 4.8, dayCost: 7.2 });
    for (const p of [{ year: 50, month: 1 }, { year: 2026, month: 99 }, { type: "range", from: "2026-13-45", to: "2027-02-28" }, { type: "range", from: "2026-01-01", to: "20260-01-01" }])
        assert.equal(computeTotals(fixed(1), D24, p).kind, "standard", JSON.stringify(p));
});

test("figures per device equal calculateDeviceStats and add up to the totals", () => {
    const devices = [dev(100, 2, [sch("06:00", "08:00", ["pon", "wt"])], { id: "a" }), dev(2500, 1, [sch("22:00", "02:00", ["sob"])], { id: "b" })];
    const tariff = variable([zone("22:00", "06:00", 0.6), zone("06:00", "22:00", 1.1)]);
    for (const period of [null, { year: 2026, month: 9 }, { type: "range", from: "2026-01-01", to: "2026-03-15" }]) {
        const t = computeTotals(tariff, devices, period);
        devices.forEach((d, i) => assert.deepEqual(t.devices[i], calculateDeviceStats(d, tariff, period)));
        for (const [k, dk] of [["dayKw", "dailyKw"], ["monthCost", "monthCost"], ["yearKw", "yearKw"]])
            assert.ok(approx(t[k], t.devices.reduce((s, x) => s + x[dk], 0)));
    }
});

test("random tariffs, devices and periods match the minute-grid reference", () => {
    let seed = 20261021;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pickInt = (n) => Math.floor(rnd() * n);
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const price = () => Math.round((0.2 + rnd() * 1.8) * 100) / 100;
    function zones() {
        const k = 1 + pickInt(8);
        if (k === 1) return [zone("00:00", "00:00", price())];
        const cuts = [...new Set(Array.from({ length: k }, () => pickInt(96) * 15))].sort((a, b) => a - b);
        if (cuts.length === 1) return [zone("00:00", "00:00", price())];
        return cuts.map((c, i) => zone(hhmm(c), hhmm(cuts[(i + 1) % cuts.length]), price()));
    }
    function tariff() {
        const t = pickInt(3);
        return t === 0 ? fixed(price()) : t === 1 ? variable(zones()) : variableX(() => zones());
    }
    function device(i) {
        const rows = Array.from({ length: 1 + pickInt(6) }, () => {
            let a = pickInt(96) * 15,
                b = pickInt(96) * 15;
            if (a === b) [a, b] = [0, 0];
            const days = DAYS.filter(() => rnd() < 0.6);
            return sch(hhmm(a), hhmm(b), days.length ? days : ["pon"]);
        });
        return dev(1 + pickInt(3000), 1 + pickInt(5), rows, { id: "r" + i });
    }
    function period() {
        const t = pickInt(3);
        if (t === 0) return null;
        if (t === 1) return { year: 2000 + pickInt(101), month: pickInt(12) };
        const start = Date.UTC(2000, 0, 1) + pickInt(36000) * 86400000,
            end = Math.min(start + pickInt(900) * 86400000, Date.UTC(2100, 11, 31));
        const iso = (t) => new Date(t).toISOString().slice(0, 10);
        return { type: "range", from: iso(start), to: iso(end) };
    }
    for (let i = 0; i < 150; i++) expectTotals(Array.from({ length: 1 + pickInt(4) }, (_, j) => device(j)), tariff(), period());
});

test("a refresh takes the same short time for any range length", () => {
    const tariff = variableX(() => [zone("22:00", "06:00", 1.05), zone("06:00", "13:00", 1.2), zone("13:00", "15:00", 1.05), zone("15:00", "22:00", 1.2)]);
    const devices = Array.from({ length: 500 }, (_, i) =>
        dev(100 + i, 1, [sch("06:00", "08:00", ["pon", "wt", "śr", "czw", "pt"]), sch("17:00", "23:00"), sch("22:00", "02:00", ["sob"])], { id: "p" + i }),
    );
    computeTotals(tariff, devices, null);
    const t0 = performance.now();
    const r = computeTotals(tariff, devices, { type: "range", from: "2000-01-01", to: "2100-12-31" });
    const ms = performance.now() - t0;
    assert.equal(r.days, 36890);
    assert.ok(ms < 500, `500 devices × 101 years took ${ms.toFixed(1)} ms`);
});
