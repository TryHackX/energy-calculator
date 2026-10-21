// Everything the page shows as a number, a date or a period length goes through this module:
// Polish decimal comma, digit grouping, half-up rounding and no exponent notation.
import { parseISODate, dayNumber, addMonthsClamped } from "./calendar.js";

export const MONTHS_PL = [
    "Styczeń",
    "Luty",
    "Marzec",
    "Kwiecień",
    "Maj",
    "Czerwiec",
    "Lipiec",
    "Sierpień",
    "Wrzesień",
    "Październik",
    "Listopad",
    "Grudzień",
];

const NBSP = "\xa0"; // no-break space: a number never breaks away from its unit

// Half-up rounding (away from zero) to `digits` decimals. The engine's sums carry binary noise
// (0.1 kWh × 1.15 zł = 0.11499999999999999), so the value is first cut to 15 significant digits
// (0.115), then rounded in decimal: 0.115 -> 0.12, 1.005 -> 1.01.
export function roundHalfUp(x, digits = 2) {
    if (!Number.isFinite(x)) return x;
    const a = Math.abs(x);
    if (a >= 1e15) return x; // already beyond the precision of cents
    const clean = Number(a.toPrecision(15));
    if (clean < 10 ** -(digits + 1)) return 0;
    const r = Number(Math.round(Number(`${clean}e${digits}`)) + `e-${digits}`);
    return x < 0 && r !== 0 ? -r : r;
}

const formatters = new Map();
function formatter(min, max) {
    const key = min + "/" + max;
    if (!formatters.has(key))
        formatters.set(key, new Intl.NumberFormat("pl-PL", { minimumFractionDigits: min, maximumFractionDigits: max }));
    return formatters.get(key);
}

// "1234,5" / "12 345,50" (pl-PL groups from five digits; the group separator is a no-break space).
export function formatNumber(x, { min = 0, max = 2 } = {}) {
    if (typeof x !== "number" || !Number.isFinite(x)) return "–";
    const r = roundHalfUp(x, max);
    return formatter(min, max).format(r === 0 ? 0 : r);
}

export const formatMoney = (x) => formatNumber(x, { min: 2, max: 2 }) + NBSP + "zł";
export const formatKwh = (x) => formatNumber(x, { min: 2, max: 2 }) + NBSP + "kWh";
export const formatPower = (w) => formatNumber(w, { min: 0, max: 2 }) + NBSP + "W";
export const formatInteger = (n) => formatNumber(n, { min: 0, max: 0 });

// "HH:MM" from minutes since midnight; 1440 (end of the day) prints as "00:00".
export function formatMinutes(min) {
    const m = ((min % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// "2026-02-01" -> "01.02.2026"
export function formatDatePl(iso) {
    const d = parseISODate(iso);
    return d ? `${String(d.d).padStart(2, "0")}.${String(d.m).padStart(2, "0")}.${String(d.y).padStart(4, "0")}` : "";
}

// Polish plural of a counted noun: plural(1, ["przedział", "przedziały", "przedziałów"]) ->
// "przedział"; 2–4, 22–24, … -> the second form; 0, 5–21, 25–31, … -> the third.
export function plural(n, [one, few, many]) {
    const a = Math.abs(n),
        m10 = a % 10,
        m100 = a % 100;
    if (a === 1) return one;
    return m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}

const plDays = (n) => (n === 1 ? "dzień" : "dni");
const plYears = (n) => plural(n, ["rok", "lata", "lat"]);

// Length of an inclusive date range: "77 dni ≈ 2 mies. 15 dni", "365 dni ≈ 1 rok", "1 dzień".
export function describeRangeDuration(fromIso, toIso) {
    const from = parseISODate(fromIso),
        to = parseISODate(toIso);
    if (!from || !to) return "";
    const start = dayNumber(from.y, from.m, from.d),
        endExclusive = dayNumber(to.y, to.m, to.d) + 1,
        totalDays = endExclusive - start;
    const at = (n) => {
        const t = addMonthsClamped(from, n);
        return dayNumber(t.y, t.m, t.d);
    };
    let months = 0;
    while (at(months + 1) <= endExclusive) months++;
    const restDays = endExclusive - at(months),
        years = Math.floor(months / 12),
        restMonths = months % 12,
        parts = [];
    if (years > 0) parts.push(`${years} ${plYears(years)}`);
    if (restMonths > 0) parts.push(`${restMonths} mies.`);
    if (restDays > 0) parts.push(`${restDays} ${plDays(restDays)}`);
    let text = `${formatInteger(totalDays)} ${plDays(totalDays)}`;
    if (months > 0 && parts.length > 0) text += ` ≈ ${parts.join(" ")}`;
    return text;
}

// Text for innerHTML: any value (also a number or null from old data) becomes escaped text.
export function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
