// Cost engine. For every device it works out one value per weekday (kWh and zł of a Monday, a
// Tuesday, …) and multiplies them by how many of each weekday the period has. The weekday counts
// come from calendar arithmetic, so a refresh takes the same time for 30 days or for 100 years.
//
// Model (README, "Model obliczeń"):
//   - a schedule window crossing midnight (22:00–06:00) is billed on the day it starts, with that
//     day's tariff zones; "00:00" as an end time means 24:00; 00:00–00:00 is the whole day;
//   - windows of one device that overlap on a day are counted once (a device is on or off);
//   - every day has 24 hours (daylight saving time is not modelled).
// Guards: values are read with the rules of js/rules.js; a time, number, day or tariff that does
// not pass is not billed at all (an empty time is never taken as midnight).
import { DAYS, windowParts, cleanDays, checkPower, checkQty, normalizeTariff, normalizePeriod } from "./rules.js";
import { dayNumber, daysInMonth, daysInYear, weekdayCounts, parseISODate } from "./calendar.js";
import { TariffState, DeviceState } from "./state.js";

const ZERO = Object.freeze({ dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 });

// Priced parts of each weekday: 7 lists of { start, end, price } (minutes), or null for an invalid tariff.
function tariffDays(tariff) {
    let t;
    try {
        t = normalizeTariff(tariff, { policy: "lenient" }).tariff;
    } catch {
        t = null;
    }
    if (!t) return null;
    const parts = (zones) =>
        zones.flatMap((z) => windowParts(z.from, z.to).map(([start, end]) => ({ start, end, price: z.price })));
    if (t.type === "fixed") return DAYS.map(() => [{ start: 0, end: 1440, price: t.price }]);
    if (t.type === "variable") {
        const p = parts(t.zones);
        return DAYS.map(() => p);
    }
    return DAYS.map((d) => parts(t.days[d]));
}

// Merges [start, end) pairs into disjoint ones.
function union(parts) {
    const sorted = parts.slice().sort((a, b) => a[0] - b[0]),
        out = [];
    for (const [a, b] of sorted)
        if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
        else out.push([a, b]);
    return out;
}

// One device: kWh and cost of each weekday (index 0 = poniedziałek).
function deviceWeek(device, days) {
    const kwh = [0, 0, 0, 0, 0, 0, 0],
        cost = [0, 0, 0, 0, 0, 0, 0];
    if (!days || !device || typeof device !== "object" || !Array.isArray(device.schedule)) return { kwh, cost };
    const power = checkPower(device.power),
        qty = checkQty(device.qty);
    if (power.error || qty.error) return { kwh, cost };
    const kw = (power.value * qty.value) / 1000;
    const on = DAYS.map(() => []);
    for (const s of device.schedule) {
        if (!s || typeof s !== "object") continue;
        const w = windowParts(s.from, s.to),
            d = cleanDays(s.days);
        if (!w || !d) continue;
        for (const day of d.days) on[DAYS.indexOf(day)].push(...w.map((p) => p.slice()));
    }
    for (let k = 0; k < 7; k++) {
        let minutes = 0,
            priced = 0;
        for (const [a, b] of union(on[k])) {
            minutes += b - a;
            for (const z of days[k]) {
                const lo = Math.max(a, z.start),
                    hi = Math.min(b, z.end);
                if (hi > lo) priced += (hi - lo) * z.price;
            }
        }
        kwh[k] = (minutes / 60) * kw;
        cost[k] = (priced / 60) * kw;
    }
    return { kwh, cost };
}

// Weekday counts of a calendar year (index 0 = poniedziałek).
function getDayCountsForYear(y) {
    return weekdayCounts(dayNumber(y, 1, 1), daysInYear(y));
}

// { kind: "standard" | "month" | "range", first: day number, days, year } for a period; a period
// that does not pass the rules is taken as the standard 30 days.
function periodSpan(period) {
    const p = normalizePeriod(period).period;
    if (p && p.type === "range") {
        const a = parseISODate(p.from),
            b = parseISODate(p.to),
            first = dayNumber(a.y, a.m, a.d);
        return { kind: "range", first, days: dayNumber(b.y, b.m, b.d) - first + 1, year: a.y };
    }
    if (p) return { kind: "month", first: dayNumber(p.year, p.month + 1, 1), days: daysInMonth(p.year, p.month + 1), year: p.year };
    return { kind: "standard", first: null, days: 30, year: new Date().getFullYear() };
}

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const sum = (a) => a.reduce((s, x) => s + x, 0);

function statsOf(week, span, yearCounts) {
    const yearKw = dot(yearCounts, week.kwh),
        yearCost = dot(yearCounts, week.cost);
    if (span.kind === "standard") {
        const dailyKw = sum(week.kwh) / 7,
            dailyCost = sum(week.cost) / 7;
        return { dailyKw, dailyCost, monthKw: 30 * dailyKw, monthCost: 30 * dailyCost, yearKw, yearCost, days: 30, isExact: false };
    }
    const counts = weekdayCounts(span.first, span.days),
        monthKw = dot(counts, week.kwh),
        monthCost = dot(counts, week.cost);
    return {
        dailyKw: monthKw / span.days,
        dailyCost: monthCost / span.days,
        monthKw,
        monthCost,
        yearKw,
        yearCost,
        days: span.days,
        isExact: true,
    };
}

// Figures of one device for a period. "month*" = the whole period (30 days, the month or the
// range); "year*" = the calendar year of the period (see computeTotals).
export function calculateDeviceStats(device, tariff, period = null) {
    const span = periodSpan(period);
    return statsOf(deviceWeek(device, tariffDays(tariff)), span, getDayCountsForYear(span.year));
}

// Everything the dashboard shows, computed once per refresh: totals and the figures per device.
// year = the calendar year of "Rocznie": the current year (standard 30 days), the selected
// month's year, or the year the custom range starts in.
export function computeTotals(tariff, devices, period = null) {
    const span = periodSpan(period),
        days = tariffDays(tariff),
        list = Array.isArray(devices) ? devices : [];
    const out = { ...ZERO, year: span.year, days: span.days, kind: span.kind, devices: [] };
    if (!days) {
        out.devices = list.map(() => ({ dailyKw: 0, dailyCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0, days: span.days, isExact: span.kind !== "standard" }));
        return out;
    }
    const yc = getDayCountsForYear(span.year);
    for (const d of list) {
        const s = statsOf(deviceWeek(d, days), span, yc);
        out.devices.push(s);
        out.dayKw += s.dailyKw;
        out.dayCost += s.dailyCost;
        out.monthKw += s.monthKw;
        out.monthCost += s.monthCost;
        out.yearKw += s.yearKw;
        out.yearCost += s.yearCost;
    }
    return out;
}

// Totals for the stored tariff and devices.
export function calculateTotalCost(period = null) {
    return computeTotals(TariffState.get(), DeviceState.getAll(), period);
}
