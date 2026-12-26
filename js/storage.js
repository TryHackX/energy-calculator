export const PREFIX = "kwh_";

let mode = null;
let ls = null;
const memory = new Map();
let handler = null;
const pending = [];

export function onStorageProblem(fn) {
    handler = fn;
    for (const p of pending.splice(0)) fn(p.kind, p.error);
}
function report(kind, error) {
    if (handler) handler(kind, error);
    else pending.push({ kind, error });
}

export function initStorage(backend) {
    memory.clear();
    ls = null;
    mode = "local";
    try {
        const s = backend === undefined ? globalThis.localStorage : backend;
        if (!s) throw new Error("localStorage is not available");
        s.getItem(PREFIX + "tariff");
        ls = s;
    } catch (e) {
        mode = "memory";
        report("unavailable", e);
    }
}
function ready() {
    if (mode === null) initStorage();
}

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

export function writeAll(entries) {
    ready();
    if (mode === "local") {
        const before = [];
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
