// The calculator's data in localStorage. Every read is checked with js/rules.js, so data written
// by an older version (or edited by hand) can never break the page or give NaN: what does not
// pass is left out or replaced by the default, and the reason is reported.
import { readRaw, writeAll, tryWrite } from "./storage.js";
import {
    normalizeTariff,
    normalizeDevices,
    normalizePeriod,
    normalizeSlots,
    defaultTariff,
    sentence,
    RuleError,
    LIMITS,
    MSG,
    SLOT_COUNT,
} from "./rules.js";

export const KEYS = Object.freeze({
    tariff: "kwh_tariff",
    devices: "kwh_devices",
    period: "kwh_period",
    slots: "kwh_slots",
    active: "kwh_active_slot",
    backup: "kwh_backup", // copy of stored values that had to be repaired on load
});

const DEFAULT_NOTE = "Przywrócono taryfę domyślną (stała 1,18 zł/kWh).";

function parse(raw) {
    if (raw === null) return { missing: true };
    try {
        return { value: JSON.parse(raw) };
    } catch {
        return { broken: true };
    }
}

// raw string -> { value, problems (parts left out), notes (automatic repairs) }
const readers = {
    tariff(raw) {
        const p = parse(raw);
        if (p.missing) return { value: null, problems: [], notes: [] };
        if (p.broken) return { value: defaultTariff(), problems: [`Zapisana taryfa była uszkodzona. ${DEFAULT_NOTE}`], notes: [] };
        const r = normalizeTariff(p.value, { policy: "lenient" });
        return r.tariff
            ? { value: r.tariff, problems: [], notes: r.notes }
            : { value: defaultTariff(), problems: [`${r.problem} ${DEFAULT_NOTE}`], notes: r.notes };
    },
    devices(raw) {
        const p = parse(raw);
        if (p.missing) return { value: [], problems: [], notes: [] };
        if (p.broken) return { value: [], problems: ["Zapisana lista urządzeń była uszkodzona — pominięto ją."], notes: [] };
        const r = normalizeDevices(p.value, { policy: "lenient" });
        return { value: r.devices, problems: r.problems, notes: r.notes };
    },
    period(raw) {
        const p = parse(raw);
        if (p.missing) return { value: null, problems: [], notes: [] };
        const r = p.broken ? { error: "nieprawidłowy zapis" } : normalizePeriod(p.value);
        return r.error
            ? { value: null, problems: [`Zapisany okres był nieprawidłowy (${r.error}) — przywrócono standardowe 30 dni.`], notes: [] }
            : { value: r.period, problems: [], notes: [] };
    },
    slots(raw) {
        const p = parse(raw);
        if (p.missing || p.broken)
            return {
                value: new Array(SLOT_COUNT).fill(null),
                problems: p.broken ? ["Zapisane profile były uszkodzone — pominięto je."] : [],
                notes: [],
            };
        const r = normalizeSlots(p.value);
        return { value: r.slots, problems: r.problems, notes: r.notes };
    },
    active(raw) {
        return { value: raw !== null && /^[0-2]$/.test(raw) ? Number(raw) : null, problems: [], notes: [] };
    },
};

const cache = {};
let problemHandler = null;
const reported = new Set();

// fn(messages): problems found in data read after the start (e.g. written by a tab that runs an
// older version of the page). Each message is reported once.
export function onDataProblem(fn) {
    problemHandler = fn;
}

function read(name) {
    const raw = readRaw(KEYS[name]);
    const c = cache[name];
    if (c && c.raw === raw) return c.result;
    const result = readers[name](raw);
    cache[name] = { raw, result };
    const fresh = result.problems.filter((m) => !reported.has(m));
    fresh.forEach((m) => reported.add(m));
    if (fresh.length && problemHandler) problemHandler(fresh);
    return result;
}

const copy = (v) => (v === null || v === undefined ? v : JSON.parse(JSON.stringify(v)));

// ---------------------------------------------------------------------------------------------
// Two tabs share one localStorage. Every render remembers what the stored data looked like; a
// change is written only if the data is still the same, so a tab showing stale data never
// writes it into a profile another tab has switched to (it refreshes instead).
// ---------------------------------------------------------------------------------------------
const WATCHED = [KEYS.tariff, KEYS.devices, KEYS.period, KEYS.active, KEYS.slots];
let seen = null;
let staleHandler = () => {};
const snapshot = () => JSON.stringify(WATCHED.map(readRaw));

export function markSeen() {
    seen = snapshot();
}
export function isStale() {
    return seen !== null && snapshot() !== seen;
}
export function onStale(fn) {
    staleHandler = fn;
}
// true if this tab may write; otherwise the view is refreshed and false is returned.
export function ensureFresh() {
    if (!isStale()) return true;
    staleHandler();
    return false;
}

// Writes one user change (several keys at once). Returns true if it was saved in the browser,
// false if the session had to continue in memory (the change is applied either way).
export function commit(entries) {
    const saved = writeAll(entries);
    markSeen();
    return saved;
}

// ---------------------------------------------------------------------------------------------
export const TariffState = {
    getKey: () => KEYS.tariff,
    // null if no tariff was saved yet (first run)
    get() {
        return copy(read("tariff").value);
    },
    isConfigured() {
        return readRaw(KEYS.tariff) !== null;
    },
    // throws RuleError with a message for the user if the tariff is not valid
    save(tariff) {
        const r = normalizeTariff(tariff, { policy: "strict" });
        return commit([[KEYS.tariff, JSON.stringify(r.tariff)]]);
    },
};

export const DeviceState = {
    getKey: () => KEYS.devices,
    getAll() {
        return copy(read("devices").value);
    },
    // adds or replaces (same id) one device; throws RuleError if it breaks a rule
    save(device) {
        const [clean] = normalizeDevices([device], { policy: "strict", newId: () => String(Date.now()) }).devices;
        const list = this.getAll(),
            i = list.findIndex((d) => d.id === clean.id);
        if (i >= 0) list[i] = clean;
        else if (list.length >= LIMITS.devicesMax) throw new RuleError(sentence(MSG.devicesMax));
        else list.push(clean);
        return commit([[KEYS.devices, JSON.stringify(list)]]);
    },
    delete(id) {
        return commit([[KEYS.devices, JSON.stringify(this.getAll().filter((d) => d.id !== id))]]);
    },
};

// Selected billing period: null (standard 30 days), { year, month } or { type: "range", from, to }.
export const PeriodState = {
    getKey: () => KEYS.period,
    get() {
        return copy(read("period").value);
    },
    set(ctx) {
        const r = normalizePeriod(ctx);
        if (r.error) throw new RuleError(sentence(r.error));
        return commit([[KEYS.period, r.period ? JSON.stringify(r.period) : null]]);
    },
};

// Quick-save profiles: an array of SLOT_COUNT entries (null or a snapshot).
export const SlotState = {
    getAll() {
        return copy(read("slots").value);
    },
    // index of the active profile, or null (no profile, or it points at an empty slot)
    getActive() {
        const idx = read("active").value;
        return idx !== null && read("slots").value[idx] ? idx : null;
    },
};

// Start of the page: reads every key, writes back the repaired values (once) and keeps a copy of
// the originals under KEYS.backup. Returns the messages to show (empty when all data was fine).
export function repairStoredData() {
    const names = ["tariff", "devices", "period", "slots", "active"],
        raws = {},
        results = {};
    for (const name of names) {
        raws[name] = readRaw(KEYS[name]);
        results[name] = readers[name](raws[name]);
        cache[name] = { raw: raws[name], result: results[name] };
        results[name].problems.forEach((m) => reported.add(m)); // shown below, not again by read()
    }
    const messages = [],
        entries = [],
        backup = {};
    for (const name of names) {
        const raw = raws[name],
            result = results[name];
        if (raw === null) continue;
        let value = result.value;
        if (name === "active" && value !== null && !results.slots.value[value]) value = null;
        const canonical = value === null ? null : name === "active" ? String(value) : JSON.stringify(value);
        if (canonical !== raw) {
            entries.push([KEYS[name], canonical]);
            if (result.problems.length || result.notes.length) backup[KEYS[name]] = raw;
        }
        messages.push(...result.problems, ...result.notes);
    }
    if (Object.keys(backup).length) tryWrite(KEYS.backup, JSON.stringify({ savedAt: new Date().toISOString(), data: backup }));
    if (entries.length) commit(entries);
    return messages;
}
