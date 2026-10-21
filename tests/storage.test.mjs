// Storage guards (js/storage.js, js/state.js) with a localStorage stand-in that throws, is full or
// holds junk: the calculator must keep working and say what happened.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initStorage, onStorageProblem, isPersistent, readRaw, writeAll } from "../js/storage.js";
import {
    KEYS,
    TariffState,
    DeviceState,
    PeriodState,
    SlotState,
    repairStoredData,
    markSeen,
    isStale,
    ensureFresh,
    onStale,
    onDataProblem,
} from "../js/state.js";
import { defaultTariff, RuleError } from "../js/rules.js";
import { MemoryStorage, quotaError, securityError, DAYS } from "./helpers.mjs";

let problems;
beforeEach(() => {
    problems = [];
    onStorageProblem((kind) => problems.push(kind));
});
const DEV = { id: "1", name: "Lodówka", power: 150, qty: 1, schedule: [{ from: "00:00", to: "00:00", days: [...DAYS] }] };

test("blocked storage (reading throws): the session runs in memory and it is reported", () => {
    initStorage(new MemoryStorage({ kwh_tariff: { type: "fixed", price: 1 } }, { throwOnGet: securityError }));
    assert.equal(isPersistent(), false);
    assert.deepEqual(problems, ["unavailable"]);
    assert.equal(TariffState.get(), null);
    TariffState.save({ type: "fixed", price: 0.9 });
    assert.deepEqual(TariffState.get(), { type: "fixed", price: 0.9 });
    // window.localStorage itself throwing (site data blocked)
    const desc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw securityError(); } });
    try {
        initStorage();
        assert.equal(isPersistent(), false);
    } finally {
        if (desc) Object.defineProperty(globalThis, "localStorage", desc);
        else delete globalThis.localStorage;
    }
});

test("every write fails (old Safari private mode): first write switches to memory, reported once", () => {
    const st = new MemoryStorage({}, { throwOnSet: quotaError });
    initStorage(st);
    assert.equal(isPersistent(), true);
    assert.equal(TariffState.save(defaultTariff()), false, "not persisted");
    assert.deepEqual(problems, ["write-failed"]);
    assert.equal(TariffState.get().price, 1.18, "but applied for this session");
    DeviceState.save(DEV);
    assert.equal(DeviceState.getAll().length, 1);
    assert.deepEqual(problems, ["write-failed"], "reported once");
    assert.equal(st.map.size, 0, "nothing half-written in the browser");
});

test("storage full in the middle of a change: earlier keys are put back, nothing is half-applied", () => {
    const st = new MemoryStorage({ kwh_tariff: { type: "fixed", price: 1 }, kwh_devices: [], "other-app": "keep" });
    initStorage(st);
    st.quota = st.getItem("kwh_tariff").length + 40 + "kwh_devices".length + "kwh_tariff".length + "other-app".length + 4;
    const big = JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ ...DEV, id: "x" + i })));
    const saved = writeAll([
        [KEYS.tariff, JSON.stringify({ type: "fixed", price: 0.5 })],
        [KEYS.devices, big],
    ]);
    assert.equal(saved, false);
    assert.deepEqual(problems, ["write-failed"]);
    assert.equal(st.writes, 2, "the first key was written, then put back");
    assert.equal(st.getItem("kwh_tariff"), '{"type":"fixed","price":1}', "the first key was restored");
    assert.equal(st.getItem("kwh_devices"), "[]");
    assert.equal(readRaw(KEYS.tariff), '{"type":"fixed","price":0.5}', "the session has the whole change");
    assert.equal(readRaw(KEYS.devices), big);
    assert.equal(readRaw("other-app"), null, "only this app's keys are copied to memory");
    assert.equal(st.getItem("other-app"), "keep");
});

test("junk in every key: repaired once on load, originals kept, page data valid", () => {
    const st = new MemoryStorage({
        kwh_tariff: "{not json",
        kwh_devices: '[{"id":"a","name":"Grzałka","power":"1000","qty":1,"schedule":[{"from":"08:00","to":"","days":["pon"]},{"from":"10:00","to":"11:00","days":"pon,wt"}]},{"id":"b","name":"Zła","power":-5,"qty":1,"schedule":[]},7]',
        kwh_period: '{"type":"range","from":"2026-01-01","to":"20260-01-01"}',
        kwh_slots: '[1,{"name":5,"devices":"x","tariff":{"type":"G11"}},null,null]',
        kwh_active_slot: "abc",
        "other-app": "keep",
    });
    initStorage(st);
    const messages = repairStoredData();
    assert.ok(messages.length >= 6, messages.join("\n"));
    assert.match(messages.join("\n"), /Zapisana taryfa była uszkodzona/);
    assert.match(messages.join("\n"), /przedział godzin 1: Uzupełnij godziny od–do/);
    assert.match(messages.join("\n"), /Zapisany okres był nieprawidłowy/);
    assert.deepEqual(TariffState.get(), defaultTariff());
    assert.deepEqual(DeviceState.getAll(), [{ id: "a", name: "Grzałka", power: 1000, qty: 1, schedule: [] }]);
    assert.equal(PeriodState.get(), null);
    assert.equal(st.getItem("kwh_period"), null);
    assert.deepEqual(SlotState.getAll().map((s) => s && s.name), [null, "Profil 2", null]);
    assert.equal(SlotState.getActive(), null);
    assert.equal(st.getItem("kwh_active_slot"), null);
    const backup = st.json("kwh_backup");
    assert.equal(backup.data.kwh_tariff, "{not json", "the original text is kept");
    assert.equal(st.getItem("other-app"), "keep");
    assert.deepEqual(repairStoredData(), [], "nothing left to repair on the next load");
});

test("data written by 1.0.0 / 1.0.1 loads unchanged and is not rewritten", () => {
    const T = { type: "fixed", price: 1.18, zones: defaultTariff().zones, days: defaultTariff().days };
    const st = new MemoryStorage({
        kwh_tariff: T,
        kwh_devices: [DEV],
        kwh_period: { year: 2026, month: 9 },
        kwh_slots: [{ name: "Dom", savedAt: "2026-10-01T10:00:00.000Z", tariff: T, devices: [DEV] }, null, null], // no "period": older snapshot
        kwh_active_slot: "0",
    });
    initStorage(st);
    assert.deepEqual(repairStoredData(), []);
    assert.equal(st.writes, 0);
    assert.deepEqual(SlotState.getAll()[0].devices, [DEV]);
    assert.equal("period" in SlotState.getAll()[0], false);
    assert.equal(SlotState.getActive(), 0);
});

test("saving goes through the same rules as the forms", () => {
    initStorage(new MemoryStorage({}));
    assert.throws(() => TariffState.save({ type: "fixed", price: 1500 }), RuleError);
    assert.throws(() => TariffState.save({ type: "variable", zones: [{ from: "00:00", to: "00:00", price: -1 }] }), RuleError);
    assert.throws(() => DeviceState.save({ ...DEV, qty: 1.5 }), RuleError);
    assert.throws(() => PeriodState.set({ type: "range", from: "2026-01-01", to: "20260-01-01" }), RuleError);
    PeriodState.set({ type: "range", from: "2026-02-10", to: "2026-02-01" });
    assert.deepEqual(PeriodState.get(), { type: "range", from: "2026-02-01", to: "2026-02-10" });
    DeviceState.save(DEV);
    DeviceState.save({ ...DEV, name: "Lodówka 2" });
    assert.deepEqual(DeviceState.getAll().map((d) => d.name), ["Lodówka 2"], "same id replaces");
    DeviceState.save({ ...DEV, id: "2" });
    DeviceState.delete("1");
    assert.deepEqual(DeviceState.getAll().map((d) => d.id), ["2"]);
    initStorage(new MemoryStorage({ kwh_devices: Array.from({ length: 500 }, (_, i) => ({ ...DEV, id: "d" + i })) }));
    assert.throws(() => DeviceState.save({ ...DEV, id: "new" }), /500 urządzeń/);
});

test("two tabs: a write is refused when the stored data changed since this tab drew it", () => {
    const st = new MemoryStorage({ kwh_tariff: { type: "fixed", price: 1 }, kwh_devices: [DEV] });
    initStorage(st);
    let refreshed = 0;
    onStale(() => refreshed++);
    markSeen();
    assert.equal(isStale(), false);
    assert.equal(ensureFresh(), true);
    st.setItem("kwh_active_slot", "1"); // the other tab switched profiles
    assert.equal(isStale(), true);
    assert.equal(ensureFresh(), false);
    assert.equal(refreshed, 1);
    markSeen(); // the tab redrew
    assert.equal(ensureFresh(), true);
    DeviceState.save({ ...DEV, name: "Nowa" }); // own writes keep the tab fresh
    assert.equal(isStale(), false);
});

test("bad data written later (e.g. by a tab with an older version) is reported once", () => {
    const st = new MemoryStorage({ kwh_tariff: { type: "fixed", price: 1 } });
    initStorage(st);
    const seen = [];
    onDataProblem((list) => seen.push(...list));
    assert.equal(DeviceState.getAll().length, 0);
    st.setItem("kwh_devices", JSON.stringify([{ ...DEV, name: "Stara", power: "abc" }]));
    assert.equal(DeviceState.getAll().length, 0);
    DeviceState.getAll();
    assert.equal(seen.length, 1, seen.join("\n"));
    assert.match(seen[0], /Urządzenie 1 „Stara”: Moc musi być liczbą/);
});
