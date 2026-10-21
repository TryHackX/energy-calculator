import { TariffState, DeviceState, PeriodState, SlotState, KEYS, commit, ensureFresh } from "./state.js";
import { checkName, defaultTariff, LIMITS, SLOT_COUNT } from "./rules.js";
import { escapeHtml } from "./format.js";
import { openDialog, closeDialog, redrawKeepingFocus } from "./dialog.js";
import { putMessage } from "./ui.js";

// Quick save slots: 3 profiles (tariff + devices + selected period) stored in localStorage. The
// active slot follows every change automatically. Switching away from work that is in no profile
// asks first, so nothing is replaced without a warning.

const content = () => ({ tariff: TariffState.get(), devices: DeviceState.getAll(), period: PeriodState.get() });
const sameContent = (slot, c) =>
    JSON.stringify([slot.tariff, slot.devices, "period" in slot ? slot.period : null]) === JSON.stringify([c.tariff, c.devices, c.period]);

function snapshot(name, c = content()) {
    return { name, savedAt: new Date().toISOString(), tariff: c.tariff, devices: c.devices, period: c.period };
}

export function getActiveSlot() {
    return SlotState.getActive();
}

// Saves the current working state into the active slot, only if it changed: "Zapisano" in the
// slot's tooltip is then the time of the last real change, not of the last page load.
export function syncActiveSlot() {
    const idx = getActiveSlot();
    if (null === idx) return false;
    const slots = SlotState.getAll(),
        c = content();
    if (sameContent(slots[idx], c)) return false;
    slots[idx] = snapshot(slots[idx].name, c);
    commit([[KEYS.slots, JSON.stringify(slots)]]);
    renderSlotBar();
    return true;
}

// Is the current work worth asking about? Not when it is the starting state or already in a slot.
function unsavedWork(slots) {
    const c = content();
    const isDefault = !c.devices.length && JSON.stringify(c.tariff) === JSON.stringify(defaultTariff());
    return !isDefault && !slots.some((s) => s && sameContent(s, c));
}

function loadSlot(idx, { force = false } = {}) {
    if (!ensureFresh()) return;
    const slots = SlotState.getAll(),
        slot = slots[idx];
    if (!slot) return;
    if (!force && null === getActiveSlot() && unsavedWork(slots)) return void askBeforeSwitch(idx, slots);
    syncActiveSlot();
    const entries = [[KEYS.devices, JSON.stringify(slot.devices || [])]];
    slot.tariff && entries.unshift([KEYS.tariff, JSON.stringify(slot.tariff)]);
    // Restore the profile's own period; snapshots from older versions
    // (without a period field) keep the currently selected one.
    "period" in slot && entries.push([KEYS.period, slot.period ? JSON.stringify(slot.period) : null]);
    entries.push([KEYS.active, String(idx)]);
    commit(entries);
    renderSlotBar();
    document.dispatchEvent(new CustomEvent("kwh-update"));
    flash(idx);
}

function saveToSlot(idx) {
    if (!ensureFresh()) return;
    const slots = SlotState.getAll(),
        name = slots[idx] ? slots[idx].name : `Profil ${idx + 1}`;
    slots[idx] = snapshot(name);
    commit([
        [KEYS.slots, JSON.stringify(slots)],
        [KEYS.active, String(idx)],
    ]);
    renderSlotBar();
    flash(idx);
}

// Slot dialogs (no native confirm/prompt). A confirmation opens with the focus on "Anuluj".
let pendingSlotIdx = null;

function closeSlotModal() {
    closeDialog();
    pendingSlotIdx = null;
}

function askBeforeSwitch(idx, slots) {
    pendingSlotIdx = idx;
    const free = slots.findIndex((s) => !s);
    document.getElementById("slot-switch-target").textContent = slots[idx].name;
    const save = document.getElementById("save-slot-switch-btn");
    save.dataset.slot = free >= 0 ? String(free) : "";
    save.textContent = free >= 0 ? `Zapisz w slocie ${free + 1} i przełącz` : "Zapisz i przełącz";
    save.classList.toggle("hidden", free < 0);
    document.getElementById("slot-switch-full").classList.toggle("hidden", free >= 0);
    openDialog("slot-switch-modal", { initial: "#cancel-slot-switch-btn" });
}

function clearSlot(idx) {
    const slot = SlotState.getAll()[idx];
    if (!slot) return;
    pendingSlotIdx = idx;
    document.getElementById("slot-clear-name").textContent = slot.name;
    openDialog("slot-clear-modal", { initial: "#cancel-slot-clear-btn" });
}

function setNameError(text) {
    const input = document.getElementById("slot-name-input");
    input.classList.toggle("input-error", !!text);
    if (text) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
    putMessage(document.getElementById("slot-name-input-error"), text);
}

function renameSlot(idx) {
    const slot = SlotState.getAll()[idx];
    if (!slot) return;
    pendingSlotIdx = idx;
    document.getElementById("slot-name-input").value = slot.name;
    setNameError("");
    openDialog("slot-rename-modal", { initial: "#slot-name-input", select: true });
}

function setupSlotModals() {
    document.getElementById("cancel-slot-clear-btn").addEventListener("click", closeSlotModal);
    document.getElementById("confirm-slot-clear-btn").addEventListener("click", () => {
        if (null === pendingSlotIdx) return;
        const idx = pendingSlotIdx;
        if (!ensureFresh()) return void (pendingSlotIdx = null);
        const slots = SlotState.getAll(),
            entries = [];
        slots[idx] = null;
        entries.push([KEYS.slots, JSON.stringify(slots)]);
        getActiveSlot() === idx && entries.push([KEYS.active, null]);
        commit(entries);
        closeSlotModal();
        renderSlotBar();
    });
    document.getElementById("cancel-slot-rename-btn").addEventListener("click", closeSlotModal);
    document.getElementById("slot-name-input").addEventListener("input", (e) => {
        if (!checkName(e.target.value, LIMITS.slotNameMax).error) setNameError("");
    });
    document.getElementById("confirm-slot-rename-btn").addEventListener("click", () => {
        if (null === pendingSlotIdx) return;
        const input = document.getElementById("slot-name-input"),
            // whole characters only: an emoji at the limit is kept or dropped, never split
            name = checkName(input.value, LIMITS.slotNameMax);
        if (name.error) {
            setNameError("Podaj nazwę profilu.");
            input.focus();
            return;
        }
        const idx = pendingSlotIdx;
        if (!ensureFresh()) return void (pendingSlotIdx = null);
        const slots = SlotState.getAll();
        if (!slots[idx]) return void closeSlotModal();
        slots[idx].name = name.value;
        commit([[KEYS.slots, JSON.stringify(slots)]]);
        closeSlotModal();
        renderSlotBar();
    });
    // unsaved work before switching profiles
    document.getElementById("cancel-slot-switch-btn").addEventListener("click", closeSlotModal);
    document.getElementById("discard-slot-switch-btn").addEventListener("click", () => {
        const idx = pendingSlotIdx;
        closeSlotModal();
        null !== idx && loadSlot(idx, { force: true });
    });
    document.getElementById("save-slot-switch-btn").addEventListener("click", (e) => {
        const idx = pendingSlotIdx,
            free = e.currentTarget.dataset.slot;
        closeSlotModal();
        if (null === idx || "" === free) return;
        saveToSlot(Number(free));
        loadSlot(idx, { force: true });
    });
}

function flash(idx) {
    const chip = document.querySelectorAll("#quick-slots .slot-chip")[idx];
    if (!chip) return;
    chip.classList.add("flash");
    setTimeout(() => chip.classList.remove("flash"), 600);
}

function savedAtText(slot) {
    const t = slot.savedAt ? new Date(slot.savedAt) : null;
    return t && !Number.isNaN(t.getTime()) ? `\nZapisano: ${t.toLocaleString("pl-PL")}` : "";
}

function smallButton(cls, glyph, label, key, fallback) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `slot-act ${cls}`;
    b.setAttribute("aria-label", label);
    b.title = label;
    b.dataset.focusKey = key;
    b.dataset.focusFallback = fallback;
    const g = document.createElement("span");
    g.setAttribute("aria-hidden", "true");
    g.textContent = glyph;
    b.append(g);
    return b;
}

// One group per slot: the slot button (save / switch; double click: rename) and, for a saved
// profile, separate "Zmień nazwę" and "Usuń" buttons — reachable by keyboard and by touch.
export function renderSlotBar() {
    const bar = document.getElementById("quick-slots");
    if (bar) redrawKeepingFocus(bar, () => drawSlots(bar));
}

function drawSlots(bar) {
    const slots = SlotState.getAll(),
        active = getActiveSlot();
    bar.replaceChildren();
    slots.slice(0, SLOT_COUNT).forEach((slot, idx) => {
        const isActive = active === idx;
        const group = document.createElement("div");
        group.className = "slot" + (slot ? "" : " empty") + (isActive ? " active" : "");
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "slot-chip" + (slot ? "" : " empty") + (isActive ? " active" : "");
        chip.dataset.focusKey = `slot:${idx}`;
        if (isActive) chip.setAttribute("aria-current", "true");
        chip.title = !slot
            ? `Zapisz bieżące wyliczenie w slocie ${idx + 1}`
            : isActive
              ? `Aktywny profil „${slot.name}” — zmiany zapisują się w nim same (kliknięcie: zapisz teraz, dwuklik: zmień nazwę)${savedAtText(slot)}`
              : `Przełącz na profil „${slot.name}” (dwuklik: zmień nazwę)${savedAtText(slot)}`;
        // read as "Slot 1: Dom" / "Slot 3: pusty"
        chip.innerHTML = `<span class="sr-only">Slot </span><span class="slot-num">${idx + 1}</span><span class="sr-only">: </span><span class="slot-name">${
            slot ? escapeHtml(slot.name) : '<span aria-hidden="true">— </span>pusty<span aria-hidden="true"> —</span>'
        }</span>`;
        chip.addEventListener("click", () => {
            if (!slot) return void saveToSlot(idx);
            if (isActive) {
                if (!ensureFresh()) return;
                syncActiveSlot();
                flash(idx);
                return;
            }
            loadSlot(idx);
        });
        chip.addEventListener("dblclick", () => slot && renameSlot(idx));
        group.append(chip);
        if (slot) {
            const rename = smallButton("slot-rename", "✎", `Zmień nazwę profilu ${slot.name}`, `slot-rename:${idx}`, `slot:${idx}`);
            rename.addEventListener("click", () => renameSlot(idx));
            const del = smallButton("slot-del", "✕", `Usuń profil ${slot.name}`, `slot-del:${idx}`, `slot:${idx}`);
            del.addEventListener("click", () => clearSlot(idx));
            group.append(rename, del);
        }
        bar.append(group);
    });
}

// Wires the slot dialogs; the bar itself is drawn with the dashboard (renderSlotBar).
export function initQuickSlots() {
    setupSlotModals();
}
