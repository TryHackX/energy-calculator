// Calendar arithmetic (js/calendar.js) against Date in UTC: day numbers, weekdays, leap years,
// month lengths, weekday counts and the strict ISO date parser.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    isLeapYear,
    daysInMonth,
    daysInYear,
    dayNumber,
    dateFromDayNumber,
    weekdayOf,
    weekdayCounts,
    parseISODate,
    isoDate,
    addMonthsClamped,
} from "../js/calendar.js";

const utcDay = (y, m, d) => {
    const t = new Date(0);
    t.setUTCFullYear(y, m - 1, d); // proleptic, no 0..99 -> 19xx mapping
    return Math.round(t.getTime() / 86400000);
};

test(`runs in time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone}`, () => {
    // the calendar never uses local time; this only names the time zone in the report
    assert.equal(dayNumber(2026, 3, 29) - dayNumber(2026, 3, 28), 1);
});

test("day numbers and weekdays match Date for years 1600..2400", () => {
    for (let y = 1600; y <= 2400; y++)
        for (const [m, d] of [[1, 1], [2, 28], [3, 1], [6, 15], [10, 25], [12, 31]]) {
            const n = dayNumber(y, m, d);
            assert.equal(n, utcDay(y, m, d), `${y}-${m}-${d}`);
            assert.deepEqual(dateFromDayNumber(n), { y, m, d });
            const t = new Date(0);
            t.setUTCFullYear(y, m - 1, d);
            assert.equal(weekdayOf(n), (t.getUTCDay() + 6) % 7);
        }
    assert.equal(dayNumber(1970, 1, 1), 0);
    assert.equal(weekdayOf(0), 3, "1970-01-01 was a Thursday (index 3 = czwartek)");
});

test("leap years and month lengths", () => {
    assert.ok(isLeapYear(2000) && isLeapYear(2028) && isLeapYear(2400));
    assert.ok(!isLeapYear(2100) && !isLeapYear(1900) && !isLeapYear(2026));
    assert.deepEqual(
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => daysInMonth(2026, m)),
        [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
    );
    assert.equal(daysInMonth(2028, 2), 29);
    assert.equal(daysInMonth(2100, 2), 28);
    assert.equal(daysInMonth(2000, 2), 29);
    assert.equal(daysInYear(2028), 366);
    assert.equal(daysInYear(2026), 365);
});

test("weekday counts equal a day-by-day count", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 3000; i++) {
        const first = Math.floor(rnd() * 80000) - 10000,
            count = Math.floor(rnd() * 1000);
        const loop = [0, 0, 0, 0, 0, 0, 0];
        for (let k = 0; k < count; k++) loop[weekdayOf(first + k)]++;
        assert.deepEqual(weekdayCounts(first, count), loop);
    }
    assert.deepEqual(weekdayCounts(0, 0), [0, 0, 0, 0, 0, 0, 0]);
    // October 2026: Thursday 1st .. Saturday 31st -> five Thu, Fri, Sat
    assert.deepEqual(weekdayCounts(dayNumber(2026, 10, 1), 31), [4, 4, 4, 5, 5, 5, 4]);
});

test("ISO dates: only real dates in YYYY-MM-DD", () => {
    assert.deepEqual(parseISODate("2028-02-29"), { y: 2028, m: 2, d: 29 });
    assert.deepEqual(parseISODate("0099-03-01"), { y: 99, m: 3, d: 1 }, "year 99 stays 99");
    for (const bad of ["2026-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "2026-1-01", "20260-01-01", "2026-01-01 ", "", null, 20260101])
        assert.equal(parseISODate(bad), null, String(bad));
    assert.equal(isoDate({ y: 2026, m: 3, d: 9 }), "2026-03-09");
});

test("months are added with the day clamped to the month end", () => {
    assert.deepEqual(addMonthsClamped({ y: 2026, m: 1, d: 31 }, 1), { y: 2026, m: 2, d: 28 });
    assert.deepEqual(addMonthsClamped({ y: 2028, m: 1, d: 31 }, 1), { y: 2028, m: 2, d: 29 });
    assert.deepEqual(addMonthsClamped({ y: 2026, m: 12, d: 15 }, 2), { y: 2027, m: 2, d: 15 });
    assert.deepEqual(addMonthsClamped({ y: 2026, m: 3, d: 31 }, -1), { y: 2026, m: 2, d: 28 });
});
