import { DAYS } from "./rules.js";

const WEEKEND = ["sob", "nd"];
const NIGHT_AND_NOON = [
    ["22:00", "06:00", "low"],
    ["06:00", "13:00", "high"],
    ["13:00", "15:00", "low"],
    ["15:00", "22:00", "high"],
];
const ALL_DAY = [["00:00", "00:00", "low"]];

const zones = (layout, prices) => layout.map(([from, to, kind]) => ({ from, to, price: prices[kind] }));

export const ZONE_PRESETS = {
    g12: (prices) => ({ type: "variable", block: { zones: zones(NIGHT_AND_NOON, prices) }, holidays: false }),
    g12w: (prices) => ({
        type: "variableX",
        block: { days: Object.fromEntries(DAYS.map((d) => [d, zones(WEEKEND.includes(d) ? ALL_DAY : NIGHT_AND_NOON, prices)])) },
        holidays: true,
    }),
};

const daily = (from, to) => [{ from, to, days: [...DAYS] }];
const on = (days, from, to) => [{ from, to, days }];
const allDay = daily("00:00", "00:00");
const perYear = (kwh) => ({ kwh, per: "year" });
const perCycle = (kwh, cycles) => ({ kwh, per: "cycle", cycles });

export const DEVICE_PRESETS = [
    { group: "Kuchnia", name: "Lodówka z zamrażarką", label: perYear(220), schedule: allDay },
    { group: "Kuchnia", name: "Zamrażarka", label: perYear(200), schedule: allDay },
    { group: "Kuchnia", name: "Zmywarka", label: perCycle(0.8, 5), schedule: daily("20:00", "23:00") },
    { group: "Kuchnia", name: "Płyta indukcyjna", power: 3500, duty: 40, schedule: daily("15:00", "16:00") },
    { group: "Kuchnia", name: "Piekarnik", power: 2500, duty: 50, schedule: on(WEEKEND, "13:00", "14:30") },
    { group: "Kuchnia", name: "Czajnik elektryczny", power: 2000, schedule: daily("07:00", "07:15") },
    { group: "Kuchnia", name: "Kuchenka mikrofalowa", power: 1200, schedule: daily("16:00", "16:10") },
    { group: "Pranie i sprzątanie", name: "Pralka", label: perCycle(0.6, 4), schedule: daily("16:00", "18:00") },
    { group: "Pranie i sprzątanie", name: "Suszarka do ubrań", label: perCycle(1.5, 3), schedule: daily("18:00", "20:00") },
    { group: "Pranie i sprzątanie", name: "Żelazko", power: 2200, duty: 50, schedule: on(["nd"], "18:00", "19:00") },
    { group: "Pranie i sprzątanie", name: "Odkurzacz", power: 700, schedule: on(["sob"], "10:00", "11:00") },
    { group: "Światło i elektronika", name: "Żarówki LED", power: 9, qty: 6, schedule: daily("17:00", "23:00") },
    { group: "Światło i elektronika", name: "Telewizor", power: 90, schedule: daily("18:00", "23:00") },
    { group: "Światło i elektronika", name: "Komputer stacjonarny", power: 200, schedule: daily("16:00", "22:00") },
    { group: "Światło i elektronika", name: "Laptop", power: 45, schedule: daily("08:00", "16:00") },
    { group: "Światło i elektronika", name: "Router", power: 10, schedule: allDay },
    { group: "Ciepło i chłód", name: "Bojler", power: 1500, duty: 15, schedule: allDay },
    { group: "Ciepło i chłód", name: "Grzejnik elektryczny", power: 1500, duty: 60, schedule: daily("16:00", "22:00") },
    { group: "Ciepło i chłód", name: "Pompa obiegowa", power: 25, schedule: allDay },
    { group: "Ciepło i chłód", name: "Klimatyzator", power: 900, duty: 60, schedule: daily("12:00", "20:00") },
    { group: "Ciepło i chłód", name: "Wentylator", power: 45, schedule: daily("20:00", "06:00") },
];
