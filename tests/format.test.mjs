// Number, date and period formatting (js/format.js): Polish decimal comma, grouping, half-up
// rounding without binary surprises, no exponent notation.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    roundHalfUp,
    formatNumber,
    formatMoney,
    formatKwh,
    formatPower,
    formatInteger,
    formatMinutes,
    formatDatePl,
    describeRangeDuration,
    plural,
    escapeHtml,
} from "../js/format.js";

const NB = "\xa0"; // no-break space (unit separator and pl-PL digit grouping)

test("half-up rounding to cents, also for values with binary noise", () => {
    assert.equal(roundHalfUp(0.1 * 1.15), 0.12, "0.11499999999999999 -> 0.12");
    assert.equal(roundHalfUp(0.115), 0.12);
    assert.equal(roundHalfUp(1.005), 1.01);
    assert.equal(roundHalfUp(0.125), 0.13);
    assert.equal(roundHalfUp(0.095), 0.1);
    assert.equal(roundHalfUp(2.675), 2.68);
    assert.equal(roundHalfUp(0.114), 0.11);
    assert.equal(roundHalfUp(-0.115), -0.12, "away from zero");
    assert.equal(roundHalfUp(0.004), 0);
    assert.equal(roundHalfUp(1234.5), 1234.5);
    assert.equal(roundHalfUp(2.5, 0), 3);
    assert.equal(roundHalfUp(4.4e18), 4.4e18, "beyond cent precision: unchanged");
    assert.ok(Number.isNaN(roundHalfUp(NaN)));
});

test("money and energy in Polish format", () => {
    assert.equal(formatMoney(0.1 * 1.15), `0,12${NB}zł`);
    assert.equal(formatMoney(0), `0,00${NB}zł`);
    assert.equal(formatMoney(-0.001), `0,00${NB}zł`, "no -0,00");
    assert.equal(formatMoney(1234.5), `1234,50${NB}zł`, "pl-PL groups from five digits");
    assert.equal(formatMoney(12345.5), `12${NB}345,50${NB}zł`);
    assert.equal(formatMoney(86140005027.856), `86${NB}140${NB}005${NB}027,86${NB}zł`);
    assert.equal(formatKwh(7200000000), `7${NB}200${NB}000${NB}000,00${NB}kWh`);
    assert.equal(formatMoney(1e21), `1${NB}000${NB}000${NB}000${NB}000${NB}000${NB}000${NB}000,00${NB}zł`, "no 1e+21");
    assert.ok(!/e/i.test(formatMoney(4.4e18)));
    assert.equal(formatPower(150), `150${NB}W`);
    assert.equal(formatPower(1.5), `1,5${NB}W`);
    assert.equal(formatPower(1000000), `1${NB}000${NB}000${NB}W`);
    assert.equal(formatInteger(36890), `36${NB}890`);
    assert.equal(formatNumber(NaN), "–");
    assert.equal(formatNumber("12"), "–", "only numbers are formatted");
});

test("times and dates", () => {
    assert.equal(formatMinutes(0), "00:00");
    assert.equal(formatMinutes(1439), "23:59");
    assert.equal(formatMinutes(1440), "00:00", "end of the day");
    assert.equal(formatDatePl("2026-02-01"), "01.02.2026");
    assert.equal(formatDatePl("2026-02-30"), "");
});

test("length of a date range in Polish", () => {
    const cases = {
        "2026-07-01|2026-09-15": "77 dni ≈ 2 mies. 15 dni",
        "2026-01-01|2026-12-31": "365 dni ≈ 1 rok",
        "2028-01-01|2028-12-31": "366 dni ≈ 1 rok",
        "2026-01-31|2026-02-28": "29 dni ≈ 1 mies. 1 dzień",
        "2026-01-30|2026-02-27": "29 dni ≈ 1 mies.",
        "2026-03-29|2026-03-29": "1 dzień",
        "2026-10-25|2026-10-26": "2 dni",
        "2026-02-01|2026-02-28": "28 dni ≈ 1 mies.",
        "2026-01-01|2028-06-15": "897 dni ≈ 2 lata 5 mies. 15 dni",
        "2026-01-01|2031-01-01": "1827 dni ≈ 5 lat 1 dzień",
        "2026-01-01|2038-01-01": "4384 dni ≈ 12 lat 1 dzień",
        "2026-01-01|2048-01-01": "8036 dni ≈ 22 lata 1 dzień",
        "2026-12-25|2027-01-05": "12 dni",
        "2000-01-01|2100-12-31": `36${NB}890 dni ≈ 101 lat`,
    };
    for (const [k, want] of Object.entries(cases)) {
        const [a, b] = k.split("|");
        assert.equal(describeRangeDuration(a, b), want, k);
    }
});

test("Polish plural forms of a counted noun", () => {
    const forms = ["przedział", "przedziały", "przedziałów"];
    const want = { 0: 2, 1: 0, 2: 1, 3: 1, 4: 1, 5: 2, 11: 2, 12: 2, 13: 2, 14: 2, 21: 2, 22: 1, 24: 1, 25: 2, 101: 2, 102: 1, 112: 2, 122: 1 };
    for (const [n, i] of Object.entries(want)) assert.equal(plural(Number(n), forms), forms[i], n);
});

test("escapeHtml turns any value into text", () => {
    assert.equal(escapeHtml(`<img src=x onerror="a('1')">&`), "&lt;img src=x onerror=&quot;a(&#39;1&#39;)&quot;&gt;&amp;");
    assert.equal(escapeHtml(5), "5");
    assert.equal(escapeHtml(null), "");
});
