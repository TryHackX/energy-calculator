import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initStorage } from "../js/storage.js";
import { DeviceState, SlotState, markSeen, onStale } from "../js/state.js";
import { initQuickSlots, renderSlotBar, askBeforeReplace, hasUnsavedWork } from "../js/slots.js";
import { MemoryStorage, DAYS } from "./helpers.mjs";
import { fakeDocument } from "./dom.mjs";

globalThis.document = fakeDocument();
initQuickSlots();
onStale(() => {
    renderSlotBar();
    markSeen();
});

const by = (id) => document.getElementById(id);
const chip = (i) => by("quick-slots").children[i].children[0];
const isOpen = (id) => !by("modal-container").classList.contains("hidden") && !by(id).classList.contains("hidden");
const device = (name) => ({ id: name, name, power: 100, qty: 1, schedule: [{ from: "00:00", to: "00:00", days: [...DAYS] }] });
const tariff = { type: "fixed", price: 1 };
const slot = (name) => ({ name, savedAt: null, tariff, devices: [device(name + "-1")], period: null });
const names = () => DeviceState.getAll().map((d) => d.name);
let store;

function open(data) {
    store = new MemoryStorage({ kwh_tariff: tariff, ...data });
    initStorage(store);
    by("modal-container").classList.add("hidden");
    by("slot-switch-modal").classList.add("hidden");
    renderSlotBar();
    markSeen();
}
beforeEach(() => open({ kwh_devices: [device("moje")], kwh_slots: [slot("Dom"), null, null] }));

test("switching away from unsaved work asks; cancelling changes nothing", () => {
    chip(0).fire("click");
    assert.ok(isOpen("slot-switch-modal"));
    assert.match(by("slot-switch-text").textContent, /profil „Dom”/);
    by("cancel-slot-switch-btn").fire("click");
    assert.deepEqual(names(), ["moje"]);
    assert.ok(hasUnsavedWork());
});

test("save and switch: the work lands in the free slot, then the profile is loaded", () => {
    chip(0).fire("click");
    by("save-slot-switch-btn").fire("click");
    assert.deepEqual(SlotState.getAll()[1].devices.map((d) => d.name), ["moje"]);
    assert.deepEqual(names(), ["Dom-1"]);
    assert.equal(SlotState.getActive(), 0);
});

test("a change from another tab: nothing is replaced when the save was refused", () => {
    chip(0).fire("click");
    store.setItem("kwh_period", JSON.stringify({ year: 2026, month: 1 }));
    by("save-slot-switch-btn").fire("click");
    assert.deepEqual(names(), ["moje"]);
    assert.equal(SlotState.getAll()[1], null);
});

test("no question when the work is in a profile, and no save button when all slots are taken", () => {
    open({ kwh_devices: slot("Dom").devices, kwh_slots: [slot("Dom"), slot("Praca"), slot("Lato")], kwh_active_slot: "0" });
    chip(1).fire("click");
    assert.ok(!isOpen("slot-switch-modal"));
    assert.deepEqual(names(), ["Praca-1"]);
    let ran = false;
    askBeforeReplace({ text: "x", save: "wczytaj", discard: "Wczytaj bez zapisu", run: () => (ran = true) });
    assert.ok(by("save-slot-switch-btn").classList.contains("hidden"));
    by("discard-slot-switch-btn").fire("click");
    assert.ok(ran);
});

test("an empty slot keeps a copy of the current work and becomes active", () => {
    chip(2).fire("click");
    assert.equal(SlotState.getActive(), 2);
    assert.equal(SlotState.getAll()[2].name, "Profil 3");
    assert.deepEqual(names(), ["moje"]);
});
