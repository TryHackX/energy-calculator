import { readRaw, writeAll, tryWrite } from "./storage.js";
import { formatMoney } from "./format.js";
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
    TARIFF_DEFAULTS,
} from "./rules.js";

export const KEYS = Object.freeze({
    tariff: "kwh_tariff",
    devices: "kwh_devices",
    period: "kwh_period",
    slots: "kwh_slots",
    active: "kwh_active_slot",
    backup: "kwh_backup",
    view: "kwh_view",
});

const DEFAULT_NOTE = `Przywrócono taryfę domyślną (stała ${formatMoney(TARIFF_DEFAULTS.price)}/kWh).`;

function parse(raw) {
    if (raw === null) return { missing: true };
    try {
        return { value: JSON.parse(raw) };
    } catch {
        return { broken: true };
    }
}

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
export function ensureFresh() {
    if (!isStale()) return true;
    staleHandler();
    return false;
}

export function commit(entries) {
    const saved = writeAll(entries);
    markSeen();
    return saved;
}

export const TariffState = {
    get() {
        return copy(read("tariff").value);
    },
    isConfigured() {
        return readRaw(KEYS.tariff) !== null;
    },
    save(tariff) {
        const r = normalizeTariff(tariff, { policy: "strict" });
        return commit([[KEYS.tariff, JSON.stringify(r.tariff)]]);
    },
};

export const DeviceState = {
    getAll() {
        return copy(read("devices").value);
    },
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

export const PeriodState = {
    get() {
        return copy(read("period").value);
    },
    set(ctx) {
        const r = normalizePeriod(ctx);
        if (r.error) throw new RuleError(sentence(r.error));
        return commit([[KEYS.period, r.period ? JSON.stringify(r.period) : null]]);
    },
};

export const SlotState = {
    getAll() {
        return copy(read("slots").value);
    },
    getActive() {
        const idx = read("active").value;
        return idx !== null && read("slots").value[idx] ? idx : null;
    },
};

const ORDERS = ["added", "cost", "name"];
export const ViewState = {
    get() {
        const { value } = parse(readRaw(KEYS.view));
        return { order: value && ORDERS.includes(value.order) ? value.order : "added" };
    },
    set(view) {
        tryWrite(KEYS.view, JSON.stringify(view));
    },
};

const sameData = (slot, tariff, devices, period) =>
    JSON.stringify([slot.tariff, slot.devices, slot.period ?? null]) === JSON.stringify([tariff, devices, period]);

function saveBackup(data) {
    let kept = [];
    try {
        const old = JSON.parse(readRaw(KEYS.backup));
        kept = Array.isArray(old) ? old : old && old.data ? [old] : [];
    } catch {
        kept = [];
    }
    const fresh = { savedAt: new Date().toISOString(), data };
    return tryWrite(KEYS.backup, JSON.stringify([fresh, ...kept].slice(0, 3))) || tryWrite(KEYS.backup, JSON.stringify([fresh]));
}

export function repairStoredData() {
    const names = ["tariff", "devices", "period", "slots", "active"],
        raws = {},
        results = {};
    for (const name of names) {
        raws[name] = readRaw(KEYS[name]);
        results[name] = readers[name](raws[name]);
        cache[name] = { raw: raws[name], result: results[name] };
        results[name].problems.forEach((m) => reported.add(m));
    }
    const messages = [],
        entries = [],
        backup = {},
        idx = results.active.value,
        slot = idx === null ? null : results.slots.value[idx],
        damaged = raws.tariff === null || raws.devices === null || ["tariff", "devices", "period"].some((name) => results[name].problems.length);
    if (slot && damaged && !sameData(slot, results.tariff.value, results.devices.value, results.period.value)) {
        results.active = { value: null, problems: [], notes: [] };
        cache.active.result = results.active;
        messages.push(`Profil „${slot.name}” odłączono od bieżącego wyliczenia, bo zapisane dane były uszkodzone. Kliknij go, aby wczytać wersję z profilu.`);
    }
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
    const backedUp = Object.keys(backup).length ? saveBackup(backup) : null;
    if (entries.length) commit(entries);
    return { messages, backedUp };
}
