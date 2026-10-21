// Test helpers: an independent reference calculation (shares no code with js/) and a stand-in
// for window.localStorage with failure modes.

export const DAYS = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"];

export const approx = (a, b, rel = 1e-9) =>
    typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));

// ------------------------------------------------------------------------------------------
// Reference model: a 1440-minute grid per weekday. A window "from–to" covers [from, to) of its
// start day; "00:00" as the end is 24:00; from > to wraps to the start of the SAME day (the
// documented start-day model); 00:00–00:00 is the whole day; other equal pairs are empty.
// A device's windows are united (a minute counts once). Calendar days come from Date.UTC.
// ------------------------------------------------------------------------------------------
const minutes = (s) => {
    const m = /^(\d\d):(\d\d)$/.exec(s);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

function covered(from, to) {
    const a = minutes(from),
        b0 = minutes(to);
    const on = new Uint8Array(1440);
    if (a === null || b0 === null) return on;
    const b = b0 === 0 ? 1440 : b0;
    if (a === b) return on;
    for (let m = 0; m < 1440; m++) if (a < b ? m >= a && m < b : m >= a || m < b) on[m] = 1;
    return on;
}

function priceGrid(tariff, day) {
    const g = new Float64Array(1440).fill(NaN);
    const zones =
        tariff.type === "fixed"
            ? [{ from: "00:00", to: "00:00", price: tariff.price }]
            : tariff.type === "variable"
              ? tariff.zones
              : tariff.days[day];
    for (const z of zones) {
        const on = covered(z.from, z.to);
        for (let m = 0; m < 1440; m++) if (on[m]) g[m] = Number(z.price);
    }
    return g;
}

// kWh and cost of one device on each weekday (index 0 = poniedziałek)
export function refWeek(device, tariff) {
    const kw = (Number(device.power) * Number(device.qty)) / 1000;
    const kwh = [],
        cost = [];
    DAYS.forEach((day) => {
        const on = new Uint8Array(1440);
        for (const s of device.schedule)
            if (s.days.includes(day)) {
                const c = covered(s.from, s.to);
                for (let m = 0; m < 1440; m++) on[m] |= c[m];
            }
        const g = priceGrid(tariff, day);
        let mins = 0,
            money = 0;
        for (let m = 0; m < 1440; m++)
            if (on[m]) {
                mins++;
                money += g[m];
            }
        kwh.push((kw * mins) / 60);
        cost.push((kw * money) / 60);
    });
    return { kwh, cost };
}

const DAY_MS = 86400000;
function utc(y, m0, d) {
    const t = new Date(0);
    t.setUTCFullYear(y, m0, d);
    return t.getTime();
}
const isoUtc = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return utc(y, m - 1, d);
};
const weekday = (t) => (new Date(t).getUTCDay() + 6) % 7;

function sumDates(weeks, t0, t1) {
    let kwh = 0,
        cost = 0,
        days = 0;
    for (let t = t0; t <= t1; t += DAY_MS) {
        const k = weekday(t);
        for (const w of weeks) {
            kwh += w.kwh[k];
            cost += w.cost[k];
        }
        days++;
    }
    return { kwh, cost, days };
}

// Same shape as computeTotals(): dayKw … yearCost for a period (null = standard 30 days).
export function refTotals(devices, tariff, period, thisYear = new Date().getFullYear()) {
    const weeks = devices.map((d) => refWeek(d, tariff));
    let r;
    if (!period) {
        const wk = weeks.reduce((s, w) => s + w.kwh.reduce((a, b) => a + b, 0), 0),
            wc = weeks.reduce((s, w) => s + w.cost.reduce((a, b) => a + b, 0), 0);
        r = { dayKw: wk / 7, dayCost: wc / 7, monthKw: (30 * wk) / 7, monthCost: (30 * wc) / 7, days: 30 };
    } else {
        const s =
            period.type === "range"
                ? sumDates(weeks, isoUtc(period.from), isoUtc(period.to))
                : sumDates(weeks, utc(period.year, period.month, 1), utc(period.year, period.month + 1, 0));
        r = { dayKw: s.kwh / s.days, dayCost: s.cost / s.days, monthKw: s.kwh, monthCost: s.cost, days: s.days };
    }
    const year = period ? (period.type === "range" ? Number(period.from.slice(0, 4)) : period.year) : thisYear;
    const y = sumDates(weeks, utc(year, 0, 1), utc(year, 11, 31));
    return { ...r, yearKw: y.kwh, yearCost: y.cost, year };
}

// ------------------------------------------------------------------------------------------
// localStorage stand-in: quota in UTF-16 units of keys + values, optional throwing operations.
// ------------------------------------------------------------------------------------------
export const quotaError = () => Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
export const securityError = () => Object.assign(new Error("Access is denied for this document."), { name: "SecurityError" });

export class MemoryStorage {
    constructor(init = {}, { quota = Infinity, throwOnGet = null, throwOnSet = null } = {}) {
        this.map = new Map(Object.entries(init).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
        this.quota = quota;
        this.throwOnGet = throwOnGet;
        this.throwOnSet = throwOnSet;
        this.writes = 0;
    }
    get length() {
        return this.map.size;
    }
    key(i) {
        return [...this.map.keys()][i] ?? null;
    }
    getItem(k) {
        if (this.throwOnGet) throw this.throwOnGet();
        return this.map.has(String(k)) ? this.map.get(String(k)) : null;
    }
    setItem(k, v) {
        if (this.throwOnSet) throw this.throwOnSet();
        k = String(k);
        v = String(v);
        let size = k.length + v.length;
        for (const [kk, vv] of this.map) if (kk !== k) size += kk.length + vv.length;
        if (size > this.quota) throw quotaError();
        this.map.set(k, v);
        this.writes++;
    }
    removeItem(k) {
        this.map.delete(String(k));
        this.writes++;
    }
    json(k) {
        const v = this.map.get(k);
        return v === undefined ? undefined : JSON.parse(v);
    }
}

// Builders
export const dev = (power, qty, schedule, extra = {}) => ({ id: "d1", name: "Urządzenie", power, qty, schedule, ...extra });
export const sch = (from, to, days = DAYS) => ({ from, to, days });
export const fixed = (price) => ({ type: "fixed", price });
export const variable = (zones) => ({ type: "variable", zones });
export const zone = (from, to, price) => ({ from, to, price });
export const variableX = (byDay) => ({ type: "variableX", days: Object.fromEntries(DAYS.map((d) => [d, byDay(d)])) });
