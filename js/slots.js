import { TariffState, DeviceState, PeriodState, SlotState, KEYS, commit, ensureFresh } from "./state.js";
import { checkName, defaultTariff, LIMITS, SLOT_COUNT } from "./rules.js";
import { escapeHtml } from "./format.js";
import { closeAllModals } from "./ui.js";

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

// Modal-based slot actions (no native confirm/prompt).
let pendingSlotIdx = null;

function openSlotModal(id) {
    document.getElementById("modal-container").classList.remove("hidden");
    document.getElementById(id).classList.remove("hidden");
}

function closeSlotModal() {
    closeAllModals();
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
    openSlotModal("slot-switch-modal");
}

function clearSlot(idx) {
    const slot = SlotState.getAll()[idx];
    if (!slot) return;
    pendingSlotIdx = idx;
    document.getElementById("slot-clear-name").textContent = slot.name;
    openSlotModal("slot-clear-modal");
}

function renameSlot(idx) {
    const slot = SlotState.getAll()[idx];
    if (!slot) return;
    pendingSlotIdx = idx;
    const input = document.getElementById("slot-name-input");
    input.value = slot.name;
    input.classList.remove("input-error");
    openSlotModal("slot-rename-modal");
    setTimeout(() => input.select(), 50);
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
    document.getElementById("confirm-slot-rename-btn").addEventListener("click", () => {
        if (null === pendingSlotIdx) return;
        const input = document.getElementById("slot-name-input"),
            // whole characters only: an emoji at the limit is kept or dropped, never split
            name = checkName(input.value, LIMITS.slotNameMax);
        if (name.error) {
            input.classList.add("input-error");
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

export function renderSlotBar() {
    const bar = document.getElementById("quick-slots");
    if (!bar) return;
    const slots = SlotState.getAll(),
        active = getActiveSlot();
    bar.innerHTML = "";
    slots.slice(0, SLOT_COUNT).forEach((slot, idx) => {
        const chip = document.createElement("div");
        chip.className = "slot-chip" + (slot ? "" : " empty") + (active === idx ? " active" : "");
        chip.title = slot
            ? `Kliknij, aby przełączyć na "${slot.name}" (dwuklik: zmień nazwę)${savedAtText(slot)}`
            : "Kliknij, aby zapisać bieżące wyliczenie w tym slocie";
        chip.innerHTML = `
            <span class="slot-num">${idx + 1}</span>
            <span class="slot-name">${slot ? escapeHtml(slot.name) : "— pusty —"}</span>
            ${slot ? '<button type="button" class="slot-del" title="Usuń profil">✕</button>' : ""}
        `;
        chip.addEventListener("click", (e) => {
            if (e.target.classList.contains("slot-del")) return void clearSlot(idx);
            if (!slot) return void saveToSlot(idx);
            if (active === idx) {
                if (!ensureFresh()) return;
                syncActiveSlot();
                flash(idx);
                return;
            }
            loadSlot(idx);
        });
        chip.addEventListener("dblclick", (e) => {
            slot && !e.target.classList.contains("slot-del") && renameSlot(idx);
        });
        bar.appendChild(chip);
    });
}

// Wires the slot dialogs; the bar itself is drawn with the dashboard (renderSlotBar).
export function initQuickSlots() {
    setupSlotModals();
}
