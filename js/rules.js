// One set of rules for the whole calculator. The device and tariff forms, the JSON import, the data
// read back from localStorage and the engine's guards all use the checks below, so a value has the
// same limits and the same format everywhere.
//
// How each place reacts to a broken rule:
//   - forms: the value is refused with a message next to the field;
//   - stored data (written by an older version or edited by hand) and imported files (an export
//     of any version) are read the same way: what cannot be used is left out (a schedule row, a
//     device; for stored data the tariff -> default tariff and the period -> standard 30 days,
//     for a file the current tariff / devices / period stay), harmless oddities are repaired, and
//     the page lists every change. A file is refused only when it is not a calculator export or
//     nothing usable is left in it;
//   - engine: anything that does not pass is not billed (never billed as midnight, never NaN).
import { parseISODate, dayNumber } from "./calendar.js";
import { formatMinutes } from "./format.js";

export const DAYS = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"];
export const TARIFF_TYPES = ["fixed", "variable", "variableX"];

export const LIMITS = Object.freeze({
    priceMax: 1000, // zł/kWh, from 0
    powerMax: 1000000, // W, from 0
    qtyMax: 10000, // pieces, whole numbers from 1
    nameMax: 120, // characters of a device name
    slotNameMax: 24, // characters of a profile name
    devicesMax: 500,
    schedulesMax: 6, // time windows per device
    zonesMax: 8, // tariff zones (per day for ZmiennaX)
    yearMin: 2000,
    yearMax: 2100,
});

const WORK_ZONES = [
    { from: "22:00", to: "06:00", price: 1.05 },
    { from: "06:00", to: "13:00", price: 1.2 },
    { from: "13:00", to: "15:00", price: 1.05 },
    { from: "15:00", to: "22:00", price: 1.2 },
];
const WEEKEND_ZONES = [{ from: "00:00", to: "00:00", price: 1.05 }];
const clone = (v) => JSON.parse(JSON.stringify(v));

// Starting values of the tariff dialog.
export const TARIFF_DEFAULTS = Object.freeze({
    price: 1.18,
    varZones: WORK_ZONES,
    varX_Work: WORK_ZONES,
    varX_Weekend: WEEKEND_ZONES,
});

// The tariff of a first run and of "Przywróć Domyślne": fixed 1.18 zł/kWh, plus the starting zones
// of the other two types (so the dialog shows them when the type is switched).
export function defaultTariff() {
    return {
        type: "fixed",
        price: TARIFF_DEFAULTS.price,
        zones: clone(WORK_ZONES),
        days: Object.fromEntries(DAYS.map((d) => [d, clone(d === "sob" || d === "nd" ? WEEKEND_ZONES : WORK_ZONES)])),
    };
}

// ---------------------------------------------------------------------------------------------
// Messages. Kept lower-case without a full stop; sentence() turns them into a sentence and at()
// puts the place in front ("Urządzenie 2 „Pompa”: Moc musi być …").
// ---------------------------------------------------------------------------------------------
export const MSG = Object.freeze({
    price: `cena musi być liczbą od 0 do ${LIMITS.priceMax} zł/kWh`,
    power: "moc musi być liczbą od 0 do 1\xa0000\xa0000 W", // \xa0: no-break space
    qty: "ilość musi być liczbą całkowitą od 1 do 10\xa0000",
    nameEmpty: "podaj nazwę urządzenia",
    nameLong: `nazwa może mieć najwyżej ${LIMITS.nameMax} znaków`,
    timeEmpty: "uzupełnij godziny od–do",
    timeBad: "nieprawidłowa godzina, wymagany zapis GG:MM",
    zero: "godziny od–do nie mogą być identyczne (zakres 0 h)",
    noDays: "zaznacz dni tygodnia w każdym przedziale godzin",
    noSchedule: "dodaj co najmniej jeden przedział godzin pracy",
    schedulesMax: `maksymalnie ${LIMITS.schedulesMax} przedziałów godzin na urządzenie`,
    devicesMax: `maksymalnie ${LIMITS.devicesMax} urządzeń`,
    zonesNone: "brak zdefiniowanych stref",
    zonesMax: `maksymalnie ${LIMITS.zonesMax} stref`,
    typeUnknown: "nieznany typ taryfy",
    noConfig: "plik nie zawiera konfiguracji kalkulatora",
    nothingUsable: "w pliku nie ma poprawnej taryfy ani poprawnych urządzeń",
    rangeEmpty: "podaj obie daty",
    rangeBad: "nieprawidłowa data",
    rangeYears: `daty muszą mieścić się w latach ${LIMITS.yearMin}–${LIMITS.yearMax}`,
});
const conflictMsg = (day, from, to) => `konflikt godzin: ${day} ${from}–${to}`;
const overlapMsg = (list) => `strefy nakładają się (${list})`;
const gapMsg = (list) => `luka w pokryciu (${list})`;

export function sentence(msg) {
    const s = String(msg);
    const t = s.charAt(0).toUpperCase() + s.slice(1);
    return /[.!?]$/.test(t) ? t : t + ".";
}
export const at = (where, msg) => (where ? `${where}: ${sentence(msg)}` : sentence(msg));

// Error raised by the strict checks (forms, import). `day` names the ZmiennaX day it concerns.
export class RuleError extends Error {
    constructor(message, extra = {}) {
        super(message);
        this.name = "RuleError";
        Object.assign(this, extra);
    }
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
// Own properties only: "__proto__" / "constructor" keys from a file never reach a value.
const own = (o, k) => (isObject(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

// ---------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------
let segmenter = null;
function graphemes(s) {
    if (segmenter === null)
        segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("pl", { granularity: "grapheme" }) : false;
    return segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s);
}

// Removes control characters and halves of surrogate pairs (left by a cut in another program).
function dropBrokenChars(s) {
    let out = "";
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c < 0x20 || (c >= 0x7f && c < 0xa0)) continue;
        if (c >= 0xd800 && c <= 0xdbff) {
            const n = s.charCodeAt(i + 1);
            if (n >= 0xdc00 && n <= 0xdfff) out += s[i] + s[++i];
            continue;
        }
        if (c >= 0xdc00 && c <= 0xdfff) continue;
        out += s[i];
    }
    return out;
}

// Whitespace and invisible characters (zero-width spaces, bidi marks, BOM): a name made only of
// these is blank.
const INVISIBLE = /[\s\xad\u{34f}\u{61c}\u{180e}\u{200b}-\u{200f}\u{202a}-\u{202e}\u{2060}-\u{2064}\u{2066}-\u{206f}\u{feff}]/gu;
export const isBlank = (s) => s.replace(INVISIBLE, "") === "";

// Cuts a text to `max` characters without splitting an emoji or a letter with its accents.
export function cutText(s, max) {
    const g = graphemes(s);
    return g.length > max ? { text: g.slice(0, max).join(""), cut: true } : { text: s, cut: false };
}

// Short form of a name for messages.
function short(s, max = 40) {
    const r = cutText(String(s), max);
    return r.cut ? r.text + "…" : r.text;
}

function shown(v) {
    if (typeof v === "string") return `„${short(v, 20)}”`;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    return Array.isArray(v) ? "lista" : "obiekt";
}
// "… (jest 1500)": the value found in a file or in old data; nothing is added for a missing value.
const withValue = (msg, v) => (v === undefined || v === null || v === "" ? msg : `${msg} (jest ${shown(v)})`);

// A name for a device ("Lodówka") or a profile: trimmed, without control characters, not blank,
// at most `max` characters. { value, cut } or { error }.
export function checkName(value, max = LIMITS.nameMax) {
    if (typeof value !== "string") return { error: MSG.nameEmpty };
    // a very long text is shortened before the character-by-character work
    const long = value.length > max * 16;
    const clean = dropBrokenChars(long ? value.slice(0, max * 16) : value).trim();
    if (isBlank(clean)) return { error: MSG.nameEmpty };
    const r = cutText(clean, max);
    return { value: r.cut ? r.text.trimEnd() : r.text, cut: r.cut || long };
}

// ---------------------------------------------------------------------------------------------
// Numbers. Plain decimal notation only, with a dot or a Polish comma: "1,5" = 1.5. Exponents,
// hex, "Infinity" or empty text are not numbers here (no silent 1e3 -> 1, "0x10" -> 16).
// ---------------------------------------------------------------------------------------------
const DECIMAL = /^-?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;

export function parseDecimal(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v + 0 : NaN; // + 0 turns -0 into 0
    if (typeof v !== "string") return NaN;
    const s = v.trim();
    return DECIMAL.test(s) ? Number(s.replace(",", ".")) + 0 : NaN;
}

function checkNumber(v, min, max, msg, integer = false) {
    const n = parseDecimal(v);
    return Number.isNaN(n) || n < min || n > max || (integer && !Number.isInteger(n)) ? { error: msg } : { value: n };
}
export const checkPrice = (v) => checkNumber(v, 0, LIMITS.priceMax, MSG.price);
export const checkPower = (v) => checkNumber(v, 0, LIMITS.powerMax, MSG.power);
export const checkQty = (v) => checkNumber(v, 1, LIMITS.qtyMax, MSG.qty, true);

// ---------------------------------------------------------------------------------------------
// Times and time windows. "HH:MM", 00:00–23:59. As an end time "00:00" means 24:00.
// ---------------------------------------------------------------------------------------------
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Minutes since midnight, or null (empty, half-typed or malformed time).
export function parseTime(v) {
    const m = typeof v === "string" ? TIME.exec(v) : null;
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const timeMsg = (from, to) =>
    (typeof from === "string" && from !== "" && parseTime(from) === null) || (typeof to === "string" && to !== "" && parseTime(to) === null)
        ? MSG.timeBad
        : MSG.timeEmpty;

// The part of the day a window covers, as [start, end) minute pairs on that same day:
//   from < to  -> one part; from > to (crosses midnight) -> [from, 24:00) + [00:00, to);
//   00:00–00:00 -> the whole day; any other equal pair -> [] (0 h).
// The same geometry is used for tariff zones and for device schedules: a schedule crossing
// midnight is billed on the day it starts, with that day's zones (README, "Model obliczeń").
export function windowParts(from, to) {
    const a = parseTime(from),
        b0 = parseTime(to);
    if (a === null || b0 === null) return null;
    const b = b0 === 0 ? 1440 : b0;
    if (a < b) return [[a, b]];
    if (a > b) return [
        [a, 1440],
        [0, b],
    ];
    return [];
}

// ---------------------------------------------------------------------------------------------
// Days of the week
// ---------------------------------------------------------------------------------------------

// Known day names in week order without repeats; `changed` = something was dropped. null if not a list.
export function cleanDays(list) {
    if (!Array.isArray(list)) return null;
    const given = new Set();
    for (const d of list) if (typeof d === "string") given.add(d);
    const days = DAYS.filter((d) => given.has(d));
    return { days, changed: list.length !== days.length };
}

// ---------------------------------------------------------------------------------------------
// Tariff zones: one list must cover the whole day exactly once, with a price for every zone.
// rows: [{ from, to, price }] with raw values (strings from the form or values from a file).
// ---------------------------------------------------------------------------------------------
const span = ([x, y]) => `${formatMinutes(x)}–${formatMinutes(y)}`;

export function zoneProblems(rows) {
    const flags = rows.map(() => ({ time: false, zero: false, price: false, overlap: false }));
    const messages = [];
    const add = (m) => messages.includes(m) || messages.push(m);
    if (!rows.length) add(MSG.zonesNone);
    if (rows.length > LIMITS.zonesMax) add(MSG.zonesMax);
    const parts = [];
    rows.forEach((z, i) => {
        const w = windowParts(own(z, "from"), own(z, "to"));
        if (w === null) {
            flags[i].time = true;
            add(timeMsg(own(z, "from"), own(z, "to")));
        } else if (!w.length) {
            flags[i].zero = true;
            add(MSG.zero);
        } else w.forEach(([x, y]) => parts.push({ x, y, i }));
        if (checkPrice(own(z, "price")).error) {
            flags[i].price = true;
            add(MSG.price);
        }
    });
    for (let p = 0; p < parts.length; p++)
        for (let q = p + 1; q < parts.length; q++)
            if (parts[p].i !== parts[q].i && parts[p].x < parts[q].y && parts[q].x < parts[p].y)
                flags[parts[p].i].overlap = flags[parts[q].i].overlap = true;
    if (parts.length) {
        const gaps = [],
            overlaps = [];
        let reach = 0;
        for (const s of [...parts].sort((p, q) => p.x - q.x || p.y - q.y)) {
            if (s.x > reach) gaps.push([reach, s.x]);
            else if (s.x < reach) overlaps.push([s.x, Math.min(s.y, reach)]);
            reach = Math.max(reach, s.y);
        }
        if (reach < 1440) gaps.push([reach, 1440]);
        if (overlaps.length) add(overlapMsg(overlaps.map(span).join(", ")));
        if (gaps.length) add(gapMsg(gaps.map(span).join(", ")));
    }
    return {
        flags,
        messages,
        zones: messages.length
            ? null
            : rows.map((z) => ({ from: own(z, "from"), to: own(z, "to"), price: checkPrice(own(z, "price")).value })),
    };
}

// ---------------------------------------------------------------------------------------------
// Device schedules. rows: [{ from, to, days }]. A window needs valid times, a length above 0 h
// and at least one day; two windows of one device must not overlap on a shared day.
// conflicts: one entry per pair of overlapping windows, { a, b (row indexes, a < b), day, from, to }
// with the first shared day and time, so the form can tell each row which other row it hits.
// ---------------------------------------------------------------------------------------------
export function scheduleProblems(rows) {
    const flags = rows.map(() => ({ time: false, zero: false, days: false, conflict: false }));
    const messages = [];
    const add = (m) => messages.includes(m) || messages.push(m);
    const perDay = DAYS.map(() => []);
    rows.forEach((s, i) => {
        const days = (cleanDays(own(s, "days")) || { days: [] }).days;
        if (!days.length) {
            flags[i].days = true;
            add(MSG.noDays);
        }
        const w = windowParts(own(s, "from"), own(s, "to"));
        if (w === null) {
            flags[i].time = true;
            add(timeMsg(own(s, "from"), own(s, "to")));
            return;
        }
        if (!w.length) {
            flags[i].zero = true;
            add(MSG.zero);
            return;
        }
        for (const d of days) for (const [x, y] of w) perDay[DAYS.indexOf(d)].push({ x, y, i });
    });
    let first = null;
    const conflicts = [];
    perDay.forEach((list, k) => {
        for (let p = 0; p < list.length; p++)
            for (let q = p + 1; q < list.length; q++) {
                const a = list[p],
                    b = list[q];
                if (a.i === b.i || !(a.x < b.y && b.x < a.y)) continue;
                flags[a.i].conflict = flags[b.i].conflict = true;
                const c = { day: DAYS[k], x: Math.max(a.x, b.x), y: Math.min(a.y, b.y) };
                first = first || c;
                const lo = Math.min(a.i, b.i),
                    hi = Math.max(a.i, b.i);
                if (!conflicts.some((o) => o.a === lo && o.b === hi))
                    conflicts.push({ a: lo, b: hi, day: c.day, from: formatMinutes(c.x), to: formatMinutes(c.y) });
            }
    });
    if (first) add(conflictMsg(first.day, formatMinutes(first.x), formatMinutes(first.y)));
    return { flags, messages, conflicts };
}

// ---------------------------------------------------------------------------------------------
// Device form: name, power, quantity and the schedule rows as typed.
// Returns { device | null, fields: { name, power, qty } (messages), schedule: scheduleProblems }.
// ---------------------------------------------------------------------------------------------
export function checkDeviceForm({ name, power, qty, schedule }) {
    const n = checkName(name),
        p = checkPower(power),
        q = checkQty(qty);
    const fields = {
        name: n.error ? sentence(n.error) : n.cut ? sentence(MSG.nameLong) : null,
        power: p.error ? sentence(p.error) : null,
        qty: q.error ? sentence(q.error) : null,
    };
    const rows = Array.isArray(schedule) ? schedule : [];
    const sched = scheduleProblems(rows);
    if (!rows.length) sched.messages.push(MSG.noSchedule);
    if (rows.length > LIMITS.schedulesMax) sched.messages.push(MSG.schedulesMax);
    sched.messages = sched.messages.map(sentence);
    const ok = !fields.name && !fields.power && !fields.qty && !sched.messages.length;
    return {
        fields,
        schedule: sched,
        device: ok
            ? {
                  name: n.value,
                  power: p.value,
                  qty: q.value,
                  schedule: rows.map((s) => ({ from: s.from, to: s.to, days: cleanDays(s.days).days })),
              }
            : null,
    };
}

// ---------------------------------------------------------------------------------------------
// Tariff. The active type must be valid. A tariff can also keep the values of the other two types
// (what the dialog shows after switching the type); those are kept only when they are valid.
// ---------------------------------------------------------------------------------------------
export const TARIFF_LABELS = Object.freeze({ fixed: "Taryfa stała", variable: "Taryfa Zmienna", variableX: "Taryfa ZmiennaX" });
const dayLabel = (d) => `${TARIFF_LABELS.variableX}, dzień ${d.toUpperCase()}`;

function zonesError(list, where) {
    if (!Array.isArray(list)) return { message: at(where, MSG.zonesNone) };
    if (list.length > LIMITS.zonesMax) return { message: at(where, MSG.zonesMax) };
    const broken = list.findIndex((z) => !isObject(z));
    if (broken >= 0) return { message: at(`${where}, strefa ${broken + 1}`, "nieprawidłowy zapis") };
    const r = zoneProblems(list);
    if (!r.messages.length) return { zones: r.zones };
    const i = r.flags.findIndex((f) => f.time || f.zero || f.price);
    const msg = r.messages[0];
    // name the zone when the problem is in one zone
    if (i >= 0 && (msg === MSG.price || msg === MSG.timeBad || msg === MSG.timeEmpty || msg === MSG.zero)) {
        const z = list[i];
        const v = msg === MSG.price ? own(z, "price") : parseTime(own(z, "from")) === null ? own(z, "from") : own(z, "to");
        return { message: at(`${where}, strefa ${i + 1}`, msg === MSG.zero ? msg : withValue(msg, v)) };
    }
    return { message: at(where, msg) };
}

// Checks one block of a tariff: "fixed" -> { price }, "variable" -> { zones }, "variableX" -> { days }.
// Returns { block } or { message, day }.
export function checkTariffBlock(type, src) {
    if (type === "fixed") {
        const p = checkPrice(own(src, "price"));
        return p.error ? { message: at(TARIFF_LABELS.fixed, withValue(p.error, own(src, "price"))) } : { block: { price: p.value } };
    }
    if (type === "variable") {
        const r = zonesError(own(src, "zones"), TARIFF_LABELS.variable);
        return r.message ? r : { block: { zones: r.zones } };
    }
    if (type === "variableX") {
        const days = own(src, "days");
        if (!isObject(days)) return { message: at(TARIFF_LABELS.variableX, MSG.zonesNone), day: "pon" };
        const out = {};
        for (const d of DAYS) {
            const r = zonesError(own(days, d), dayLabel(d));
            if (r.message) return { message: r.message, day: d };
            out[d] = r.zones;
        }
        return { block: { days: out } };
    }
    return { message: sentence(MSG.typeUnknown) };
}

// Keys of each type's block, in the order a tariff is written.
const BLOCK_KEY = { fixed: "price", variable: "zones", variableX: "days" };

// policy "strict": throws RuleError if the active type is invalid (forms, import);
// policy "lenient": returns { tariff: null, problem } instead (stored data).
// Values of the inactive types that are present but invalid are dropped and noted.
export function normalizeTariff(raw, { policy = "strict" } = {}) {
    const notes = [];
    const fail = (message, extra) => {
        if (policy === "strict") throw new RuleError(message, extra);
        return { tariff: null, notes, problem: message };
    };
    if (!isObject(raw)) return fail(at("Taryfa", "nieprawidłowy zapis"));
    const type = own(raw, "type");
    if (!TARIFF_TYPES.includes(type)) return fail(sentence(MSG.typeUnknown));
    const active = checkTariffBlock(type, raw);
    if (active.message) return fail(active.message, { day: active.day });
    const tariff = { type };
    for (const t of TARIFF_TYPES) {
        const key = BLOCK_KEY[t];
        if (t === type) tariff[key] = active.block[key];
        else if (own(raw, key) !== undefined) {
            const r = checkTariffBlock(t, raw);
            if (r.block) tariff[key] = r.block[key];
            else notes.push(`Pominięto nieprawidłowe ustawienia nieaktywnego typu taryfy — ${r.message}`);
        }
    }
    // canonical key order: type, price, zones, days
    const ordered = { type };
    for (const key of ["price", "zones", "days"]) if (tariff[key] !== undefined) ordered[key] = tariff[key];
    return { tariff: ordered, notes, problem: null };
}

// ---------------------------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------------------------
const ID = /^[A-Za-z0-9_-]{1,40}$/;

// policy "strict" (saving from the form): any broken value refuses the device (RuleError);
// policy "lenient" (stored data, imported files): the broken row / device is left out and
// reported in `problems`; repairs are listed in `notes`.
// newId(i) gives an id for device i when its own is missing, malformed or repeated.
export function normalizeDevices(list, { policy = "strict", newId = (i) => `d${i + 1}` } = {}) {
    const notes = [],
        problems = [];
    const strict = policy === "strict";
    const fail = (msg) => {
        if (strict) throw new RuleError(msg);
        problems.push(msg);
    };
    if (!Array.isArray(list)) {
        fail(sentence("lista urządzeń ma nieprawidłowy zapis") + (strict ? "" : " Pominięto ją."));
        return { devices: [], notes, problems };
    }
    let items = list;
    if (items.length > LIMITS.devicesMax) {
        fail(at("Urządzenia", MSG.devicesMax) + (strict ? "" : " Pominięto dalsze."));
        items = items.slice(0, LIMITS.devicesMax);
    }
    const devices = [],
        rawIds = [];
    items.forEach((raw, i) => {
        const num = `Urządzenie ${i + 1}`;
        if (!isObject(raw)) return fail(at(num, "nieprawidłowy zapis") + (strict ? "" : " Pominięto je."));
        const n = checkName(own(raw, "name"));
        if (n.error) return fail(at(num, n.error) + (strict ? "" : " Pominięto je."));
        const where = `${num} „${short(n.value)}”`;
        if (n.cut) notes.push(at(where, `nazwę skrócono do ${LIMITS.nameMax} znaków`));
        const p = checkPower(own(raw, "power"));
        if (p.error) return fail(at(where, withValue(p.error, own(raw, "power"))) + (strict ? "" : " Pominięto je."));
        const q = checkQty(own(raw, "qty"));
        if (q.error) return fail(at(where, withValue(q.error, own(raw, "qty"))) + (strict ? "" : " Pominięto je."));
        let rows = own(raw, "schedule");
        if (!Array.isArray(rows)) {
            fail(at(where, "godziny pracy mają nieprawidłowy zapis") + (strict ? "" : " Usunięto je."));
            rows = [];
        }
        if (rows.length > LIMITS.schedulesMax) {
            fail(at(where, MSG.schedulesMax) + (strict ? "" : " Usunięto nadmiarowe."));
            rows = rows.slice(0, LIMITS.schedulesMax);
        }
        const schedule = [];
        let daysChanged = false;
        rows.forEach((s, j) => {
            const rw = `${where}, przedział godzin ${j + 1}`;
            const days = cleanDays(own(s, "days"));
            if (!isObject(s) || !days) return fail(at(rw, "nieprawidłowy zapis") + (strict ? "" : " Usunięto go."));
            const w = windowParts(own(s, "from"), own(s, "to"));
            if (w === null) {
                const bad = parseTime(own(s, "from")) === null ? own(s, "from") : own(s, "to");
                return fail(at(rw, withValue(timeMsg(own(s, "from"), own(s, "to")), bad)) + (strict ? "" : " Usunięto go."));
            }
            // never billed anyway: 0 h or no days -> the form refuses it, a file is refused, old data loses the row
            if (!w.length) return strict ? fail(at(rw, MSG.zero)) : void notes.push(at(rw, `${MSG.zero} — usunięto go`));
            if (!days.days.length)
                return strict ? fail(at(rw, MSG.noDays)) : void notes.push(at(rw, "brak dni tygodnia — usunięto go"));
            daysChanged = daysChanged || days.changed;
            schedule.push({ from: own(s, "from"), to: own(s, "to"), days: days.days });
        });
        if (daysChanged) notes.push(at(where, "usunięto nieznane lub powtórzone nazwy dni tygodnia"));
        // a device saved from the form must not overlap itself; read data keeps overlaps (counted once)
        if (strict) {
            const sp = scheduleProblems(schedule);
            if (sp.messages.length) fail(at(where, sp.messages[0]));
        }
        rawIds.push(own(raw, "id"));
        devices.push({ id: null, name: n.value, power: p.value, qty: q.value, schedule });
    });
    // ids: the first device keeps a valid id; a missing, malformed or repeated one gets a new id
    // (two devices with one id would be edited and deleted together)
    const valid = rawIds.map((v) => (typeof v === "string" || typeof v === "number") && ID.test(String(v)));
    const taken = new Set(rawIds.filter((v, i) => valid[i]).map(String));
    const used = new Set();
    devices.forEach((d, i) => {
        const id = valid[i] ? String(rawIds[i]) : null;
        if (id !== null && !used.has(id)) d.id = id;
        else {
            let fresh = String(newId(i)),
                k = 1;
            while (taken.has(fresh) || used.has(fresh)) fresh = `${newId(i)}_${k++}`;
            d.id = fresh;
        }
        used.add(d.id);
    });
    return { devices, notes, problems };
}

// ---------------------------------------------------------------------------------------------
// Period: null (standard 30 days), { year, month: 0..11 } or { type: "range", from, to } with
// real dates "YYYY-MM-DD" in LIMITS.yearMin..yearMax, from <= to.
// ---------------------------------------------------------------------------------------------
export const yearInRange = (y) => Number.isInteger(y) && y >= LIMITS.yearMin && y <= LIMITS.yearMax;

export function normalizePeriod(raw) {
    if (raw === null || raw === undefined) return { period: null };
    if (!isObject(raw)) return { period: null, error: "nieprawidłowy zapis okresu" };
    if (own(raw, "type") === "range") {
        const r = checkRange(own(raw, "from"), own(raw, "to"));
        return r.error ? { period: null, error: r.error } : { period: r.period };
    }
    const year = own(raw, "year"),
        month = own(raw, "month");
    if (!Number.isInteger(month) || month < 0 || month > 11 || !Number.isInteger(year))
        return { period: null, error: "nieprawidłowy miesiąc" };
    if (!yearInRange(year)) return { period: null, error: MSG.rangeYears };
    return { period: { year, month } };
}

// The custom range as typed (or stored): { period } with the dates in order, or { error, fields }.
export function checkRange(from, to) {
    const fields = { from: !from, to: !to };
    if (!from || !to) return { error: MSG.rangeEmpty, fields };
    const a = parseISODate(from),
        b = parseISODate(to);
    if (!a || !b) return { error: MSG.rangeBad, fields: { from: !a, to: !b } };
    if (!yearInRange(a.y) || !yearInRange(b.y)) return { error: MSG.rangeYears, fields: { from: !yearInRange(a.y), to: !yearInRange(b.y) } };
    const swap = dayNumber(a.y, a.m, a.d) > dayNumber(b.y, b.m, b.d);
    return { period: { type: "range", from: swap ? to : from, to: swap ? from : to } };
}

// ---------------------------------------------------------------------------------------------
// Quick-save profiles (3 slots): null or { name, savedAt, tariff, devices[, period] }.
// Snapshots from versions before the period was saved have no "period" key; that is kept.
// ---------------------------------------------------------------------------------------------
export const SLOT_COUNT = 3;

export function normalizeSlots(raw) {
    const problems = [],
        notes = [];
    if (!Array.isArray(raw)) {
        if (raw !== null && raw !== undefined) problems.push("Zapisane profile miały nieprawidłowy zapis — pominięto je.");
        return { slots: new Array(SLOT_COUNT).fill(null), problems, notes };
    }
    const slots = [];
    for (let idx = 0; idx < SLOT_COUNT; idx++) {
        const e = raw[idx];
        if (e === null || e === undefined) {
            slots.push(null);
            continue;
        }
        if (!isObject(e)) {
            problems.push(`Profil ${idx + 1}: nieprawidłowy zapis — pominięto go.`);
            slots.push(null);
            continue;
        }
        const n = checkName(own(e, "name"), LIMITS.slotNameMax);
        const name = n.error ? `Profil ${idx + 1}` : n.value;
        const where = `Profil ${idx + 1} „${name}”`;
        const savedAt = own(e, "savedAt");
        const slot = {
            name,
            savedAt: typeof savedAt === "string" && !Number.isNaN(Date.parse(savedAt)) ? savedAt : null,
            tariff: null,
            devices: [],
        };
        const t = own(e, "tariff");
        if (t !== null && t !== undefined) {
            const r = normalizeTariff(t, { policy: "lenient" });
            slot.tariff = r.tariff;
            if (r.problem) problems.push(`${where}: ${r.problem} Profil użyje bieżącej taryfy.`);
        }
        const d = own(e, "devices");
        if (d !== null && d !== undefined) {
            const r = normalizeDevices(d, { policy: "lenient" });
            slot.devices = r.devices;
            problems.push(...r.problems.map((m) => `${where} — ${m}`));
            notes.push(...r.notes.map((m) => `${where} — ${m}`));
        }
        if (Object.prototype.hasOwnProperty.call(e, "period")) {
            const r = normalizePeriod(e.period);
            slot.period = r.period;
            if (r.error) problems.push(`${where}: ${sentence(r.error)} Profil użyje standardowych 30 dni.`);
        }
        slots.push(slot);
    }
    if (raw.length > SLOT_COUNT && raw.slice(SLOT_COUNT).some((e) => e !== null)) notes.push("Pominięto profile ponad trzy sloty.");
    return { slots, problems, notes };
}

// ---------------------------------------------------------------------------------------------
// Import of an exported file { tariff?, devices?, period? } of any version (1.0.0, 1.0.1, 1.1.0).
// It is read exactly like stored data (the "lenient" checks above): what cannot be used is left
// out and listed in `problems`, harmless repairs are listed in `notes`. A part that is missing or
// unusable is absent from the result, so the current tariff / devices / period stay.
// Throws RuleError only when the file is not a calculator export at all, or when neither a
// tariff nor any device is left (`problems` of the error says why).
// ---------------------------------------------------------------------------------------------
export function normalizeImport(data, { stamp = Date.now() } = {}) {
    if (!isObject(data)) throw new RuleError(sentence(MSG.noConfig));
    const rawTariff = own(data, "tariff"),
        rawDevices = own(data, "devices");
    const hasTariff = rawTariff !== undefined && rawTariff !== null,
        hasDevices = rawDevices !== undefined && rawDevices !== null;
    if (!hasTariff && !hasDevices) throw new RuleError(sentence(MSG.noConfig));
    const out = { problems: [], notes: [], hasPeriod: false };
    if (hasTariff) {
        const r = normalizeTariff(rawTariff, { policy: "lenient" });
        out.notes.push(...r.notes);
        if (r.tariff) out.tariff = r.tariff;
        else out.problems.push(`${r.problem} Pominięto taryfę z pliku (bieżąca zostaje).`);
    }
    if (hasDevices) {
        const r = normalizeDevices(rawDevices, { policy: "lenient", newId: (i) => `${stamp}${i}` });
        out.problems.push(...r.problems);
        out.notes.push(...r.notes);
        // an empty list in the file is an empty list; a list of only broken devices changes nothing
        if (Array.isArray(rawDevices) && (r.devices.length || !rawDevices.length)) out.devices = r.devices;
        else if (Array.isArray(rawDevices))
            out.problems.push("Żadne urządzenie z pliku nie nadawało się do wczytania (bieżące zostają).");
    }
    if (Object.prototype.hasOwnProperty.call(data, "period")) {
        const r = normalizePeriod(data.period);
        if (r.error) out.problems.push(`Okres z pliku był nieprawidłowy (${r.error}) — pominięto go (bieżący zostaje).`);
        else {
            out.hasPeriod = true;
            out.period = r.period;
        }
    }
    if (!out.tariff && !out.devices)
        throw new RuleError(sentence(MSG.nothingUsable), { problems: [...out.problems, ...out.notes] });
    return out;
}
