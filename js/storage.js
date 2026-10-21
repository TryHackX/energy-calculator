// localStorage access that never throws. When the browser blocks storage (site data disabled,
// some private modes) or a write fails (storage full), the calculator keeps working on an
// in-memory copy for the rest of the session and reports it once through onStorageProblem().
// Only this app's keys ("kwh_…") are ever touched.

export const PREFIX = "kwh_";

let mode = null; // "local" | "memory"
let ls = null;
const memory = new Map();
let handler = null;
const pending = [];

// fn(kind, error); kind: "unavailable" (storage cannot be read) | "write-failed" (cannot be written)
export function onStorageProblem(fn) {
    handler = fn;
    for (const p of pending.splice(0)) fn(p.kind, p.error);
}
function report(kind, error) {
    if (handler) handler(kind, error);
    else pending.push({ kind, error });
}

// (Re)connects to a storage object: window.localStorage by default (tests pass a stand-in).
export function initStorage(backend) {
    memory.clear();
    ls = null;
    mode = "local";
    try {
        const s = backend === undefined ? globalThis.localStorage : backend;
        if (!s) throw new Error("localStorage is not available");
        s.getItem(PREFIX + "tariff"); // blocked storage throws here (SecurityError)
        ls = s;
    } catch (e) {
        mode = "memory";
        report("unavailable", e);
    }
}
function ready() {
    if (mode === null) initStorage();
}

// true while changes are saved in the browser; false after a fallback to memory
export function isPersistent() {
    ready();
    return mode === "local";
}

function toMemory(kind, error) {
    if (mode === "memory") return;
    try {
        for (let i = 0; i < ls.length; i++) {
            const k = ls.key(i);
            if (typeof k === "string" && k.startsWith(PREFIX)) {
                const v = ls.getItem(k);
                if (v !== null) memory.set(k, v);
            }
        }
    } catch {
        // nothing more can be read; the session continues with what was copied
    }
    mode = "memory";
    report(kind, error);
}

export function readRaw(key) {
    ready();
    if (mode === "local") {
        try {
            const v = ls.getItem(key);
            return v === null || v === undefined ? null : String(v);
        } catch (e) {
            toMemory("unavailable", e);
        }
    }
    return memory.has(key) ? memory.get(key) : null;
}

// Writes several keys as one change: [[key, string | null (= remove)], …]. If any write fails,
// the keys already written are put back, so the browser never keeps half of a change, and the
// session continues in memory with the whole change applied. Returns true if it was saved.
export function writeAll(entries) {
    ready();
    if (mode === "local") {
        const before = []; // keys written so far, with their previous values
        try {
            for (const [k, v] of entries) {
                const previous = ls.getItem(k);
                if (v === null) ls.removeItem(k);
                else ls.setItem(k, v);
                before.push([k, previous]);
            }
            return true;
        } catch (e) {
            for (const [k, v] of before.reverse())
                try {
                    if (v === null) ls.removeItem(k);
                    else ls.setItem(k, v);
                } catch {
                    // best effort
                }
            toMemory("write-failed", e);
        }
    }
    for (const [k, v] of entries) {
        if (v === null) memory.delete(k);
        else memory.set(k, v);
    }
    return false;
}

// A write that may fail without consequences (the backup copy of repaired data).
export function tryWrite(key, value) {
    ready();
    if (mode !== "local") return false;
    try {
        ls.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}
