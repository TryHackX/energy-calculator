import { DAYS, TARIFF_TYPES, parseTime } from "./rules.js";
import { formatMoney, formatNumber, plural, windowText } from "./format.js";

const price = (p) => `${formatNumber(p, { min: 2, max: 4 })}\xa0zł/kWh`;
const startOf = (z) => (parseTime(z.from) === null ? 1440 : parseTime(z.from));
const zoneText = (zones) =>
    zones
        .slice()
        .sort((a, b) => startOf(a) - startOf(b))
        .map((z) => `${windowText(z.from, z.to)} — ${price(z.price)}`)
        .join("; ");

function priceRange(zones) {
    const ps = zones.map((z) => Number(z.price)).filter(Number.isFinite);
    if (!ps.length) return "";
    const lo = Math.min(...ps),
        hi = Math.max(...ps);
    return lo === hi ? price(lo) : `${formatNumber(lo, { min: 2, max: 4 })}–${price(hi)}`;
}

function dayGroups(days) {
    const groups = [];
    DAYS.forEach((d, k) => {
        const key = JSON.stringify(days[d] || []);
        const g = groups.find((x) => x.key === key);
        if (g) g.idx.push(k);
        else groups.push({ key, zones: days[d] || [], idx: [k] });
    });
    return groups.map((g) => {
        const runs = [];
        g.idx.forEach((k) => (runs.length && runs[runs.length - 1].at(-1) === k - 1 ? runs[runs.length - 1].push(k) : runs.push([k])));
        const name = (k) => DAYS[k].toUpperCase();
        const label = runs.map((r) => (r.length >= 3 ? `${name(r[0])}–${name(r.at(-1))}` : r.map(name).join(", "))).join(", ");
        return { label, zones: g.zones };
    });
}

function describePrices(t) {
    if (t.type === "fixed") return { short: `stała, ${price(t.price)}`, lines: [`stała, ${price(t.price)}`] };
    if (t.type === "variable") {
        const n = t.zones.length;
        return {
            short: `strefy codziennie te same, ${n} ${plural(n, ["strefa", "strefy", "stref"])}, ${priceRange(t.zones)}`,
            lines: [`strefy codziennie te same: ${zoneText(t.zones)}`],
        };
    }
    const all = DAYS.flatMap((d) => t.days[d] || []);
    return {
        short: `strefy osobne na każdy dzień, ${priceRange(all)}`,
        lines: ["strefy osobne na każdy dzień:", ...dayGroups(t.days).map((g) => `${g.label}: ${zoneText(g.zones)}`)],
    };
}

export function describeTariff(t) {
    if (!t || !TARIFF_TYPES.includes(t.type)) return { short: "nie ustawiono", lines: ["nie ustawiono"] };
    const { short, lines } = describePrices(t),
        extras = [];
    if (t.type === "variableX" && t.holidays) extras.push("święta jak niedziela");
    if (t.fees) extras.push(`opłaty stałe ${formatMoney(t.fees)} na miesiąc`);
    return { short: [short, ...extras].join(", "), lines: [...lines, ...extras.map((x) => x + ".")] };
}
