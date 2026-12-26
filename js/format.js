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

const NBSP = "\xa0";

export function roundHalfUp(x, digits = 2) {
    if (!Number.isFinite(x)) return x;
    const a = Math.abs(x);
    if (a >= 1e15) return x;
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

export function formatNumber(x, { min = 0, max = 2 } = {}) {
    if (typeof x !== "number" || !Number.isFinite(x)) return "–";
    const r = roundHalfUp(x, max);
    return formatter(min, max).format(r === 0 ? 0 : r);
}

export const formatMoney = (x) => formatNumber(x, { min: 2, max: 2 }) + NBSP + "zł";
export const formatKwh = (x) => formatNumber(x, { min: 2, max: 2 }) + NBSP + "kWh";
export const formatPower = (w) => formatNumber(w, { min: 0, max: 2 }) + NBSP + "W";
export const formatInteger = (n) => formatNumber(n, { min: 0, max: 0 });
export const formatPercent = (x) => formatNumber(x, { min: 0, max: 1 }) + "%";

export function formatMinutes(min) {
    const m = ((min % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export const windowText = (from, to) => (from === "00:00" && to === "00:00" ? "cała doba" : `${from}–${to}`);

export function formatDatePl(iso) {
    const d = parseISODate(iso);
    return d ? `${String(d.d).padStart(2, "0")}.${String(d.m).padStart(2, "0")}.${String(d.y).padStart(4, "0")}` : "";
}

export function plural(n, [one, few, many]) {
    const a = Math.abs(n),
        m10 = a % 10,
        m100 = a % 100;
    if (a === 1) return one;
    return m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}

const plDays = (n) => (n === 1 ? "dzień" : "dni");
const plYears = (n) => plural(n, ["rok", "lata", "lat"]);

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

export const decimalText = (v) => (typeof v === "number" ? String(v).replace(".", ",") : String(v ?? ""));

export function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
