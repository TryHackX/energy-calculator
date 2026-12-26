import { DAYS, windowParts, cleanDays, checkPower, checkQty, checkDuty, normalizeTariff, normalizePeriod, labelWeekKwh } from "./rules.js";
import { dayNumber, dateFromDayNumber, daysInMonth, daysInYear, weekdayCounts, holidayCounts, parseISODate } from "./calendar.js";

const SUNDAY = 6;

function tariffDays(tariff) {
    const t = normalizeTariff(tariff, { policy: "lenient" }).tariff;
    if (!t) return null;
    const parts = (zones) =>
        zones.flatMap((z) => windowParts(z.from, z.to).map(([start, end]) => ({ start, end, price: z.price })));
    const fees = t.fees || 0;
    if (t.type === "fixed") return { days: DAYS.map(() => [{ start: 0, end: 1440, price: t.price }]), holidays: false, fees };
    if (t.type === "variable") {
        const p = parts(t.zones);
        return { days: DAYS.map(() => p), holidays: false, fees };
    }
    return { days: DAYS.map((d) => parts(t.days[d])), holidays: t.holidays === true, fees };
}

function union(parts) {
    const sorted = parts.slice().sort((a, b) => a[0] - b[0]),
        out = [];
    for (const [a, b] of sorted)
        if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
        else out.push([a, b]);
    return out;
}

function workingHours(device) {
    const on = DAYS.map(() => []);
    for (const s of device.schedule) {
        if (!s || typeof s !== "object") continue;
        const w = windowParts(s.from, s.to),
            d = cleanDays(s.days);
        if (!w || !d) continue;
        for (const day of d.days) w.forEach((p, i) => on[(DAYS.indexOf(day) + i) % 7].push(p.slice()));
    }
    return on.map(union);
}

const minutesOf = (parts) => parts.reduce((sum, [a, b]) => sum + b - a, 0);

function pricedMinutes(parts, zones) {
    let priced = 0;
    for (const [a, b] of parts)
        for (const z of zones) {
            const lo = Math.max(a, z.start),
                hi = Math.min(b, z.end);
            if (hi > lo) priced += (hi - lo) * z.price;
        }
    return priced;
}

function kilowatts(device, hours) {
    const power = checkPower(device.power),
        qty = checkQty(device.qty);
    if (power.error || qty.error) return 0;
    if (device.label) {
        const minutes = hours.reduce((sum, parts) => sum + minutesOf(parts), 0);
        return minutes ? (labelWeekKwh(device.label) * 60 * qty.value) / minutes : 0;
    }
    const duty = device.duty === undefined ? { value: 100 } : checkDuty(device.duty);
    return (power.value * qty.value * (duty.value ?? 100)) / 100000;
}

function deviceWeek(device, tariff) {
    const week = { kwh: DAYS.map(() => 0), cost: DAYS.map(() => 0), extra: DAYS.map(() => 0) };
    if (!device || typeof device !== "object" || !Array.isArray(device.schedule)) return week;
    const hours = workingHours(device),
        kw = kilowatts(device, hours);
    hours.forEach((parts, k) => {
        week.kwh[k] = (minutesOf(parts) / 60) * kw;
        week.cost[k] = (pricedMinutes(parts, tariff.days[k]) / 60) * kw;
        if (tariff.holidays) week.extra[k] = (pricedMinutes(parts, tariff.days[SUNDAY]) / 60) * kw - week.cost[k];
    });
    return week;
}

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
const countDays = (first, days) => ({ week: weekdayCounts(first, days), holidays: holidayCounts(first, days) });

function calendarOf(period) {
    const span = periodSpan(period);
    return {
        ...span,
        counts: span.kind === "standard" ? null : countDays(span.first, span.days),
        yearCounts: countDays(dayNumber(span.year, 1, 1), daysInYear(span.year)),
    };
}

const costOf = (week, counts) => dot(counts.week, week.cost) + dot(counts.holidays, week.extra);

function statsOf(week, calendar) {
    const yearKw = dot(calendar.yearCounts.week, week.kwh),
        yearCost = costOf(week, calendar.yearCounts);
    if (!calendar.counts) {
        const dailyKw = sum(week.kwh) / 7,
            dailyCost = sum(week.cost) / 7;
        return { dailyKw, dailyCost, monthKw: 30 * dailyKw, monthCost: 30 * dailyCost, yearKw, yearCost, days: 30, isExact: false };
    }
    const monthKw = dot(calendar.counts.week, week.kwh),
        monthCost = costOf(week, calendar.counts);
    return {
        dailyKw: monthKw / calendar.days,
        dailyCost: monthCost / calendar.days,
        monthKw,
        monthCost,
        yearKw,
        yearCost,
        days: calendar.days,
        isExact: true,
    };
}

function monthsIn(calendar) {
    if (calendar.kind !== "range") return 1;
    let months = 0;
    for (let n = calendar.first, left = calendar.days; left > 0; ) {
        const { y, m, d } = dateFromDayNumber(n),
            all = daysInMonth(y, m),
            take = Math.min(left, all - d + 1);
        months += take / all;
        n += take;
        left -= take;
    }
    return months;
}

const NO_TARIFF = { days: DAYS.map(() => []), holidays: false, fees: 0 };

export function calculateDeviceStats(device, tariff, period = null) {
    return statsOf(deviceWeek(device, tariffDays(tariff) || NO_TARIFF), calendarOf(period));
}

export function computeTotals(tariff, devices, period = null) {
    const calendar = calendarOf(period),
        days = tariffDays(tariff),
        list = Array.isArray(devices) ? devices : [];
    const out = { dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 };
    const stats = list.map((d) => {
        const s = statsOf(days ? deviceWeek(d, days) : deviceWeek(null), calendar);
        if (d && d.off === true) return s;
        out.dayKw += s.dailyKw;
        out.dayCost += s.dailyCost;
        out.monthKw += s.monthKw;
        out.monthCost += s.monthCost;
        out.yearKw += s.yearKw;
        out.yearCost += s.yearCost;
        return s;
    });
    const fees = days ? days.fees : 0;
    return {
        ...out,
        year: calendar.year,
        days: calendar.days,
        kind: calendar.kind,
        fees: { month: fees * monthsIn(calendar), year: fees * 12 },
        devices: stats,
    };
}
