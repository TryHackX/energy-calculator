import { DeviceState, TariffState } from "./state.js";
export function calculateTotalCost(t = null) {
    const e = TariffState.get(),
        o = DeviceState.getAll();
    if (!e || !o.length)
        return { dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 };
    let a = 0,
        n = 0,
        r = 0,
        c = 0,
        s = 0,
        i = 0;
    const contextYear = t
        ? "range" === t.type
            ? parseISODate(t.from).getFullYear()
            : t.year
        : new Date().getFullYear();
    const l = getDayCountsForYear(contextYear);
    return (
        o.forEach((o) => {
            ["pon", "wt", "śr", "czw", "pt", "sob", "nd"].forEach((t, a) => {
                const n = calculateOneDayCost(o, e, t),
                    r = l[a];
                ((s += n.kwh * r), (i += n.cost * r));
            });
            const y = calculateDeviceStats(o, e, t);
            t && y.isExact
                ? ((r += y.monthKw), (c += y.monthCost), (a += y.dailyKw), (n += y.dailyCost))
                : ((a += y.dailyKw),
                  (n += y.dailyCost),
                  (r += 30 * y.dailyKw),
                  (c += 30 * y.dailyCost));
        }),
        { dayKw: a, dayCost: n, monthKw: r, monthCost: c, yearKw: s, yearCost: i }
    );
}
function getDayCountsForYear(t) {
    const e = [0, 0, 0, 0, 0, 0, 0],
        o = (t % 4 == 0 && t % 100 != 0) || t % 400 == 0 ? 366 : 365;
    let a = new Date(t, 0, 1).getDay();
    a = 0 === a ? 6 : a - 1;
    for (let t = 0; t < o; t++) (e[a]++, (a = (a + 1) % 7));
    return e;
}
function calculateOneDayCost(t, e, o) {
    const a = t.schedule.filter((t) => t.days.includes(o));
    if (0 === a.length) return { kwh: 0, cost: 0 };
    let n = [];
    "fixed" === e.type
        ? (n = [{ start: 0, end: 24, price: e.price }])
        : "variable" === e.type
          ? (n = normalizeZones(e.zones))
          : "variableX" === e.type && (n = normalizeZones(e.days[o] || []));
    let r = 0,
        c = 0;
    return (
        a.forEach((e) => {
            const o = calculateIntersection(e.from, e.to, n, t.power, t.qty);
            ((r += o.kwh), (c += o.cost));
        }),
        { kwh: r, cost: c }
    );
}
export function parseISODate(s) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
}
function zonesForDay(tariff, dayName) {
    return "fixed" === tariff.type
        ? [{ start: 0, end: 24, price: tariff.price }]
        : "variable" === tariff.type
          ? normalizeZones(tariff.zones)
          : "variableX" === tariff.type
            ? normalizeZones(tariff.days[dayName] || [])
            : [];
}
export function calculateDeviceStats(t, e, o = null) {
    if (!t || !e) return { dailyKw: 0, dailyCost: 0 };
    const a = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"],
        n = (t) => (0 === t ? 6 : t - 1);
    if (o && "range" === o.type) {
        const start = parseISODate(o.from),
            end = parseISODate(o.to);
        let kwh = 0,
            cost = 0,
            days = 0;
        for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            days++;
            const dayName = a[n(d.getDay())],
                matching = t.schedule.filter((s) => s.days.includes(dayName));
            if (0 === matching.length) continue;
            const zones = zonesForDay(e, dayName);
            matching.forEach((s) => {
                const r = calculateIntersection(s.from, s.to, zones, t.power, t.qty);
                kwh += r.kwh;
                cost += r.cost;
            });
        }
        if (0 === days)
            return { dailyKw: 0, dailyCost: 0, monthKw: 0, monthCost: 0, isExact: !0, days: 0 };
        return {
            dailyKw: kwh / days,
            dailyCost: cost / days,
            monthKw: kwh,
            monthCost: cost,
            isExact: !0,
            days: days,
        };
    }
    if (o) {
        const r = o.year,
            c = o.month,
            s = new Date(r, c + 1, 0).getDate();
        let i = 0,
            l = 0;
        for (let o = 1; o <= s; o++) {
            const s = a[n(new Date(r, c, o).getDay())],
                y = t.schedule.filter((t) => t.days.includes(s));
            if (0 === y.length) continue;
            let u = [];
            ("fixed" === e.type
                ? (u = [{ start: 0, end: 24, price: e.price }])
                : "variable" === e.type
                  ? (u = normalizeZones(e.zones))
                  : "variableX" === e.type && (u = normalizeZones(e.days[s] || [])),
                y.forEach((e) => {
                    const o = calculateIntersection(e.from, e.to, u, t.power, t.qty);
                    ((i += o.kwh), (l += o.cost));
                }));
        }
        return { dailyKw: i / s, dailyCost: l / s, monthKw: i, monthCost: l, isExact: !0 };
    }
    {
        let o = 0,
            n = 0;
        return (
            a.forEach((a) => {
                let r = [];
                ("fixed" === e.type
                    ? (r = [{ start: 0, end: 24, price: e.price }])
                    : "variable" === e.type
                      ? (r = normalizeZones(e.zones))
                      : "variableX" === e.type && (r = normalizeZones(e.days[a] || [])),
                    t.schedule.forEach((e) => {
                        if (e.days.includes(a)) {
                            const a = calculateIntersection(e.from, e.to, r, t.power, t.qty);
                            ((o += a.kwh), (n += a.cost));
                        }
                    }));
            }),
            { dailyKw: o / 7, dailyCost: n / 7, isExact: !1 }
        );
    }
}
function normalizeZones(t) {
    // Zones crossing midnight (e.g. 22:00-06:00) are split into two segments,
    // otherwise the intersection math would silently drop them.
    const out = [];
    return (
        t.forEach((z) => {
            const start = timeToDecimal(z.from),
                end = timeToDecimal(z.to, !0);
            if (end > start) out.push({ start: start, end: end, price: z.price });
            else if (end < start) {
                out.push({ start: start, end: 24, price: z.price });
                end > 0 && out.push({ start: 0, end: end, price: z.price });
            }
        }),
        out
    );
}
function timeToDecimal(t, e = !1) {
    if (!t) return 0;
    const [o, a] = t.split(":").map(Number);
    return e && 0 === o && 0 === a ? 24 : o + a / 60;
}
function calculateIntersection(t, e, o, a, n) {
    let r = timeToDecimal(t),
        c = timeToDecimal(e, !0),
        s = [];
    c < r ? (s.push({ s: r, e: 24 }), s.push({ s: 0, e: c })) : s.push({ s: r, e: c });
    let i = 0,
        l = 0;
    const y = (a * n) / 1e3;
    return (
        s.forEach((t) => {
            o.forEach((e) => {
                const o = Math.max(t.s, e.start),
                    a = Math.min(t.e, e.end);
                if (a > o) {
                    const t = (a - o) * y;
                    ((i += t), (l += t * e.price));
                }
            });
        }),
        { kwh: i, cost: l }
    );
}
