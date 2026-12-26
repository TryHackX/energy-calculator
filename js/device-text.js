import { formatNumber, formatPower, formatPercent, plural, windowText } from "./format.js";

const CYCLES = ["cykl", "cykle", "cykli"];
const amount = (kwh) => `${formatNumber(kwh, { max: 2 })}\xa0kWh`;

export function usageText({ power, duty, label }) {
    if (label && label.per === "year") return `${amount(label.kwh)} na rok`;
    if (label) return `${amount(label.kwh)} na cykl, ${formatNumber(label.cycles)} ${plural(label.cycles, CYCLES)} w tygodniu`;
    return duty === undefined ? formatPower(power) : `${formatPower(power)}, pracuje ${formatPercent(duty)} czasu`;
}

export function scheduleLine(s) {
    const days = s.days.length === 7 ? "Codziennie" : s.days.map((d) => d.toUpperCase()).join(", ");
    return `${days}: ${windowText(s.from, s.to)}`;
}
