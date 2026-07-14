import { TariffState, DeviceState, PeriodState } from "./state.js";

// Quick save slots: 3 profiles (tariff + devices + selected period) stored in
// localStorage. The active slot is kept in sync automatically, so switching
// never loses work and each profile remembers its own period.
const SLOTS_KEY = "kwh_slots";
const ACTIVE_KEY = "kwh_active_slot";
const SLOT_COUNT = 3;

function getSlots() {
    try {
        const raw = localStorage.getItem(SLOTS_KEY),
            arr = raw ? JSON.parse(raw) : [];
        while (arr.length < SLOT_COUNT) arr.push(null);
        return arr.slice(0, SLOT_COUNT);
    } catch {
        return new Array(SLOT_COUNT).fill(null);
    }
}

function saveSlots(slots) {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
}

export function getActiveSlot() {
    const v = localStorage.getItem(ACTIVE_KEY);
    if (null === v) return null;
    const idx = parseInt(v, 10);
    return isNaN(idx) || idx < 0 || idx >= SLOT_COUNT ? null : idx;
}

function setActiveSlot(idx) {
    null === idx
        ? localStorage.removeItem(ACTIVE_KEY)
        : localStorage.setItem(ACTIVE_KEY, String(idx));
}

function snapshotCurrent(name) {
    return {
        name: name,
        savedAt: new Date().toISOString(),
        tariff: TariffState.get(),
        devices: DeviceState.getAll(),
        period: PeriodState.get(),
    };
}

// Persist the current working state into the active slot (if any).
export function syncActiveSlot() {
    const idx = getActiveSlot();
    if (null === idx) return;
    const slots = getSlots();
    if (!slots[idx]) {
        setActiveSlot(null);
        return;
    }
    slots[idx] = snapshotCurrent(slots[idx].name);
    saveSlots(slots);
}

function loadSlot(idx) {
    const slot = getSlots()[idx];
    if (!slot) return;
    syncActiveSlot();
    slot.tariff && TariffState.save(slot.tariff);
    localStorage.setItem(DeviceState.getKey(), JSON.stringify(slot.devices || []));
    // Restore the profile's own period; snapshots from older versions
    // (without a period field) keep the currently selected one.
    "period" in slot && PeriodState.set(slot.period);
    setActiveSlot(idx);
    renderSlotBar();
    document.dispatchEvent(new CustomEvent("kwh-update"));
    flash(idx);
}

function saveToSlot(idx) {
    const slots = getSlots(),
        name = slots[idx] ? slots[idx].name : `Profil ${idx + 1}`;
    slots[idx] = snapshotCurrent(name);
    saveSlots(slots);
    setActiveSlot(idx);
    renderSlotBar();
    flash(idx);
}

// Modal-based slot actions (no native confirm/prompt).
let pendingSlotIdx = null;

function openSlotModal(id) {
    document.getElementById("modal-container").classList.remove("hidden");
    document.getElementById(id).classList.remove("hidden");
}

function closeSlotModal(id) {
    document.getElementById("modal-container").classList.add("hidden");
    document.getElementById(id).classList.add("hidden");
    pendingSlotIdx = null;
}

function clearSlot(idx) {
    const slot = getSlots()[idx];
    if (!slot) return;
    pendingSlotIdx = idx;
    document.getElementById("slot-clear-name").textContent = slot.name;
    openSlotModal("slot-clear-modal");
}

function renameSlot(idx) {
    const slot = getSlots()[idx];
    if (!slot) return;
    pendingSlotIdx = idx;
    const input = document.getElementById("slot-name-input");
    input.value = slot.name;
    input.classList.remove("input-error");
    openSlotModal("slot-rename-modal");
    setTimeout(() => input.select(), 50);
}

function setupSlotModals() {
    document.getElementById("cancel-slot-clear-btn").addEventListener("click", () => {
        closeSlotModal("slot-clear-modal");
    });
    document.getElementById("confirm-slot-clear-btn").addEventListener("click", () => {
        if (null === pendingSlotIdx) return;
        const slots = getSlots();
        slots[pendingSlotIdx] = null;
        saveSlots(slots);
        getActiveSlot() === pendingSlotIdx && setActiveSlot(null);
        closeSlotModal("slot-clear-modal");
        renderSlotBar();
    });
    document.getElementById("cancel-slot-rename-btn").addEventListener("click", () => {
        closeSlotModal("slot-rename-modal");
    });
    document.getElementById("confirm-slot-rename-btn").addEventListener("click", () => {
        if (null === pendingSlotIdx) return;
        const input = document.getElementById("slot-name-input"),
            name = input.value.trim();
        if (!name) {
            input.classList.add("input-error");
            return;
        }
        const slots = getSlots();
        if (!slots[pendingSlotIdx]) return void closeSlotModal("slot-rename-modal");
        slots[pendingSlotIdx].name = name.slice(0, 24);
        saveSlots(slots);
        closeSlotModal("slot-rename-modal");
        renderSlotBar();
    });
}

function flash(idx) {
    const chip = document.querySelectorAll("#quick-slots .slot-chip")[idx];
    if (!chip) return;
    chip.classList.add("flash");
    setTimeout(() => chip.classList.remove("flash"), 600);
}

function escapeHtml(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function renderSlotBar() {
    const bar = document.getElementById("quick-slots");
    if (!bar) return;
    const slots = getSlots(),
        active = getActiveSlot();
    bar.innerHTML = "";
    slots.forEach((slot, idx) => {
        const chip = document.createElement("div");
        chip.className = "slot-chip" + (slot ? "" : " empty") + (active === idx ? " active" : "");
        chip.title = slot
            ? `Kliknij, aby przełączyć na "${slot.name}" (dwuklik: zmień nazwę)\nZapisano: ${new Date(slot.savedAt).toLocaleString("pl-PL")}`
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

export function initQuickSlots() {
    setupSlotModals();
    renderSlotBar();
}
