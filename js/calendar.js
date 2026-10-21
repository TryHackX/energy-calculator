// Calendar arithmetic on whole days (proleptic Gregorian calendar). Nothing here uses Date objects,
// so periods never depend on the browser's time zone or on daylight saving time, and years below
// 100 are not turned into 19xx.

export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// m: 1..12
export function daysInMonth(y, m) {
    return m === 2 && isLeapYear(y) ? 29 : MONTH_DAYS[m - 1];
}

export const daysInYear = (y) => (isLeapYear(y) ? 366 : 365);

// Number of days since 1970-01-01 (H. Hinnant's days_from_civil). m: 1..12.
export function dayNumber(y, m, d) {
    const yy = m <= 2 ? y - 1 : y;
    const era = Math.floor(yy / 400);
    const yoe = yy - era * 400;
    const doy = Math.floor((153 * ((m + 9) % 12) + 2) / 5) + d - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
}

// Inverse of dayNumber: { y, m: 1..12, d }.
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

// Weekday of a day number: 0 = poniedziałek … 6 = niedziela (1970-01-01 was a Thursday).
export const weekdayOf = (n) => (((n + 3) % 7) + 7) % 7;

// How many of each weekday (index 0 = poniedziałek) fall into `count` consecutive days starting at day number `first`.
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

// "YYYY-MM-DD" -> { y, m, d } for a real calendar date, otherwise null ("2026-13-45" is rejected,
// not moved to another day).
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

// The same day `months` later, clamped to the end of a shorter month (31 Jan + 1 -> 28/29 Feb).
export function addMonthsClamped({ y, m, d }, months) {
    const total = y * 12 + (m - 1) + months,
        ty = Math.floor(total / 12),
        tm = total - ty * 12 + 1;
    return { y: ty, m: tm, d: Math.min(d, daysInMonth(ty, tm)) };
}
