export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(y, m) {
    return m === 2 && isLeapYear(y) ? 29 : MONTH_DAYS[m - 1];
}

export const daysInYear = (y) => (isLeapYear(y) ? 366 : 365);

export function dayNumber(y, m, d) {
    const yy = m <= 2 ? y - 1 : y;
    const era = Math.floor(yy / 400);
    const yoe = yy - era * 400;
    const doy = Math.floor((153 * ((m + 9) % 12) + 2) / 5) + d - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
}

export function dateFromDayNumber(n) {
    const z = n + 719468;
    const era = Math.floor(z / 146097);
    const doe = z - era * 146097;
    const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    const mp = Math.floor((5 * doy + 2) / 153);
    const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
    const m = mp < 10 ? mp + 3 : mp - 9;
    return { y: era * 400 + yoe + (m <= 2 ? 1 : 0), m, d };
}

const FIXED_HOLIDAYS = [
    [1, 1],
    [5, 1],
    [5, 3],
    [8, 15],
    [11, 1],
    [11, 11],
    [12, 25],
    [12, 26],
];

export function easter(y) {
    const a = y % 19,
        b = Math.floor(y / 100),
        c = y % 100,
        g = Math.floor((8 * b + 13) / 25),
        h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30,
        l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7,
        k = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    return { y, m: Math.floor(k / 31), d: (k % 31) + 1 };
}

export function holidaysOf(y) {
    const { m, d } = easter(y),
        sunday = dayNumber(y, m, d),
        days = FIXED_HOLIDAYS.map(([month, day]) => dayNumber(y, month, day));
    if (y >= 2011) days.push(dayNumber(y, 1, 6));
    if (y >= 2025) days.push(dayNumber(y, 12, 24));
    return [...days, sunday, sunday + 1, sunday + 49, sunday + 60].sort((a, b) => a - b);
}

export function holidayCounts(first, count) {
    const out = [0, 0, 0, 0, 0, 0, 0];
    if (!(count > 0)) return out;
    const last = first + count - 1;
    for (let y = dateFromDayNumber(first).y; y <= dateFromDayNumber(last).y; y++)
        for (const n of new Set(holidaysOf(y))) if (n >= first && n <= last) out[weekdayOf(n)]++;
    return out;
}

export const weekdayOf = (n) => (((n + 3) % 7) + 7) % 7;

export function weekdayCounts(first, count) {
    const out = [0, 0, 0, 0, 0, 0, 0];
    if (!(count > 0)) return out;
    const whole = Math.floor(count / 7),
        rest = count % 7,
        w0 = weekdayOf(first);
    for (let k = 0; k < 7; k++) out[k] = whole;
    for (let i = 0; i < rest; i++) out[(w0 + i) % 7]++;
    return out;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseISODate(s) {
    const r = typeof s === "string" ? ISO_DATE.exec(s) : null;
    if (!r) return null;
    const y = Number(r[1]),
        m = Number(r[2]),
        d = Number(r[3]);
    return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) ? { y, m, d } : null;
}

export const isoDate = ({ y, m, d }) =>
    `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function addMonthsClamped({ y, m, d }, months) {
    const total = y * 12 + (m - 1) + months,
        ty = Math.floor(total / 12),
        tm = total - ty * 12 + 1;
    return { y: ty, m: tm, d: Math.min(d, daysInMonth(ty, tm)) };
}
