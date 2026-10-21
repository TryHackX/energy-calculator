// The page's forms and lists: the tariff and device dialogs (with their live validation), the
// device list and the cost summary. Dialogs open and close through js/dialog.js.
import { DeviceState, ensureFresh } from "./state.js";
import {
    DAYS,
    LIMITS,
    MSG,
    TARIFF_TYPES,
    TARIFF_DEFAULTS,
    zoneProblems,
    scheduleProblems,
    checkDeviceForm,
    checkPrice,
    checkTariffBlock,
    parseTime,
    sentence,
} from "./rules.js";
import { formatMoney, formatKwh, formatPower, formatInteger, formatNumber, plural, escapeHtml } from "./format.js";
import { openDialog, closeDialog, setupDialogs, redrawKeepingFocus } from "./dialog.js";

// closeAllModals(): kept under its old name for the other modules.
export { closeDialog as closeAllModals };

const byId = (id) => document.getElementById(id);
const isElement = (x) => !!x && x.nodeType === 1;

const DAY_NAMES = {
    pon: "Poniedziałek",
    wt: "Wtorek",
    śr: "Środa",
    czw: "Czwartek",
    pt: "Piątek",
    sob: "Sobota",
    nd: "Niedziela",
};
const EMPTY_LIST = "Brak urządzeń. Dodaj pierwsze urządzenie!";

let pendingDeleteId = null;

export function setupModalHandlers() {
    setupDialogs();
    setupValidation();
    document.querySelectorAll(".tariff-opt").forEach((b) => b.addEventListener("click", () => switchTariffType(b.dataset.type)));
    byId("cancel-tariff-btn").addEventListener("click", () => closeDialog());
    byId("cancel-delete-btn").addEventListener("click", () => {
        pendingDeleteId = null;
        closeDialog();
    });
    byId("confirm-delete-btn").addEventListener("click", () => {
        const id = pendingDeleteId;
        pendingDeleteId = null;
        if (!ensureFresh()) return;
        if (id) {
            DeviceState.delete(id);
            document.dispatchEvent(new CustomEvent("kwh-update"));
        }
        closeDialog();
    });
    byId("add-device-btn").addEventListener("click", () => openDeviceModal());
    byId("cancel-device-btn").addEventListener("click", () => closeDialog());
    byId("add-schedule-btn").addEventListener("click", () => {
        const row = addScheduleRow();
        row && row.querySelector(".s-from").focus();
    });
    byId("schedule-list").addEventListener("click", (e) => {
        const del = isElement(e.target) && e.target.closest(".schedule-del-btn");
        if (del) removeRow(del.closest(".schedule-row"));
    });
    // the tariff form is redrawn on every type switch: its buttons are handled here, once
    const area = byId("tariff-config-area");
    area.addEventListener("click", onTariffAreaClick);
    area.addEventListener("keydown", onDayTabKey);
}

// ---------------------------------------------------------------------------------------------
// Tariff dialog. Each type keeps what was typed while switching between the types (drafts);
// a type not touched yet shows its saved values, and only then the defaults.
// ---------------------------------------------------------------------------------------------
let tariffDialog = { saved: null, drafts: {}, type: "fixed" };
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function weekDefaults() {
    return Object.fromEntries(DAYS.map((d) => [d, d === "sob" || d === "nd" ? TARIFF_DEFAULTS.varX_Weekend : TARIFF_DEFAULTS.varX_Work]));
}

function valuesFor(type) {
    if (tariffDialog.drafts[type]) return tariffDialog.drafts[type];
    const s = tariffDialog.saved || {};
    if (type === "fixed") return { price: s.price ?? TARIFF_DEFAULTS.price };
    if (type === "variable") return { zones: Array.isArray(s.zones) ? s.zones : TARIFF_DEFAULTS.varZones };
    const days = weekDefaults();
    if (isObj(s.days)) for (const d of DAYS) if (Array.isArray(s.days[d])) days[d] = s.days[d];
    return { days };
}

const rowsOf = (list) =>
    list ? Array.from(list.children).filter((c) => c.classList.contains("zone-row") || c.classList.contains("schedule-row")) : [];

function readZoneRow(r) {
    return { from: r.querySelector(".z-from").value, to: r.querySelector(".z-to").value, price: r.querySelector(".z-price").value };
}

function readZones(listId) {
    return rowsOf(byId(listId)).map(readZoneRow);
}

// The values of one type as they are in the dialog now (raw text, checked on save).
function readTariffBlock(type) {
    if (type === "fixed") {
        const p = byId("fixed-price");
        return { price: p ? p.value : "" };
    }
    if (type === "variable") return { zones: readZones("zones-list") };
    return { days: Object.fromEntries(DAYS.map((d) => [d, readZones(`zones-list-${d}`)])) };
}

function setActiveTypeButton(type) {
    document.querySelectorAll(".tariff-opt").forEach((b) => {
        const on = b.dataset.type === type;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
    });
}

function switchTariffType(type) {
    if (!TARIFF_TYPES.includes(type) || type === tariffDialog.type) return;
    tariffDialog.drafts[tariffDialog.type] = readTariffBlock(tariffDialog.type);
    tariffDialog.type = type;
    hideTariffError(); // the other type's form is drawn anew and starts without messages
    setActiveTypeButton(type);
    populateTariffConfig(type, valuesFor(type));
}

// { type, blocks: { fixed?, variable?, variableX? } }: the active type from the form, the others
// as typed earlier in this dialog (absent if not touched).
export function tariffDialogValues() {
    const blocks = { ...tariffDialog.drafts };
    blocks[tariffDialog.type] = readTariffBlock(tariffDialog.type);
    return { type: tariffDialog.type, blocks };
}

function hideTariffError() {
    const box = byId("modal-error-box");
    if (box) {
        box.style.display = "none";
        box.textContent = "";
    }
}

// The reason a save was refused, at the end of the form (read out at once: role="alert"). Every
// message of the form is shown from now on; for ZmiennaX the tab of the day it concerns opens.
export function showTariffError(message, day = null) {
    const area = byId("tariff-config-area");
    let box = byId("modal-error-box");
    if (!box) {
        box = document.createElement("div");
        box.id = "modal-error-box";
        box.className = "form-error";
        box.setAttribute("role", "alert");
        area.insertAdjacentElement("afterend", box);
    }
    revealAll(area);
    if (day && tariffDialog.type === "variableX") selectDayTab(day);
    quietly(validateTariffForm);
    box.replaceChildren(warnIcon(), document.createTextNode(message));
    box.style.display = "";
    focusFirstInvalid(byId("tariff-modal"));
}

const ADD = '<span aria-hidden="true">+</span>';

function zoneFieldset(listId, legend, button) {
    return `
        <fieldset class="zone-fieldset">
            <legend>${legend}</legend>
            <div id="${listId}" class="zone-list"></div>
            <p class="list-error field-error hidden" id="${listId}-error"></p>
            <button type="button" class="btn btn-sm btn-secondary add-zone-btn" data-zone-list="${listId}">${ADD} ${button}</button>
        </fieldset>`;
}

export function populateTariffConfig(type, values = valuesFor(type)) {
    const area = byId("tariff-config-area");
    if (type === "fixed") {
        area.innerHTML = `
            <div class="form-group">
                <label for="fixed-price">Średnia cena za kWh (zł)</label>
                <input type="number" id="fixed-price" min="0" max="${LIMITS.priceMax}" step="any" value="${escapeHtml(values.price)}" placeholder="np. 1,18" aria-describedby="fixed-price-error">
                <p class="field-error hidden" id="fixed-price-error"></p>
            </div>`;
        validateTariffForm();
        return;
    }
    if (type === "variable") {
        area.innerHTML = zoneFieldset("zones-list", `Strefy czasowe (maks. ${LIMITS.zonesMax})`, "Dodaj strefę");
        values.zones.forEach((z) => addZoneRow("zones-list", z));
        validateList("zones-list");
        return;
    }
    // ZmiennaX: one tab per day and a tab for editing several days at once
    const tab = (day, label, extra = "") =>
        `<button type="button" role="tab" class="day-tab${extra}" id="day-tab-${day}" data-day="${day}" aria-controls="varx-${day}" aria-selected="false" tabindex="-1"${
            DAY_NAMES[day] ? ` title="${DAY_NAMES[day]}"` : ""
        }>${label}<span class="sr-only tab-state"></span></button>`;
    const dayPanel = (d) => `
        <section class="varx-day-group hidden" id="varx-${d}" role="tabpanel" aria-labelledby="day-tab-${d}" data-day="${d}">
            <h3 class="varx-title">${DAY_NAMES[d]}</h3>
            ${zoneFieldset(`zones-list-${d}`, `Strefy czasowe (maks. ${LIMITS.zonesMax})`, `Dodaj strefę (${d.toUpperCase()})`)}
        </section>`;
    const bulkDays = DAYS.map(
        (d, k) =>
            `<span class="bulk-day"><input type="checkbox" id="bulk-d-${k}" class="bulk-day-check" value="${d}" checked><label for="bulk-d-${k}">${d.toUpperCase()}</label></span>`,
    ).join("");
    area.innerHTML = `
        <div class="day-tabs-nav" role="tablist" aria-label="Dzień tygodnia">
            ${DAYS.map((d) => tab(d, d.toUpperCase())).join("")}
            ${tab("bulk", "Wszystkie dni", " day-tab-bulk")}
        </div>
        <div id="varx-content">
            ${DAYS.map(dayPanel).join("")}
            <section class="varx-day-group hidden" id="varx-bulk" role="tabpanel" aria-labelledby="day-tab-bulk" data-day="bulk" data-submit="apply-bulk-btn">
                <div class="bulk-panel">
                    <h3 class="varx-title">Edycja zbiorcza</h3>
                    <fieldset class="bulk-days">
                        <legend>Zastosuj do dni:</legend>
                        <div class="bulk-day-list">${bulkDays}</div>
                    </fieldset>
                    ${zoneFieldset("zones-list-bulk", `Strefy dla zaznaczonych dni (maks. ${LIMITS.zonesMax})`, "Dodaj strefę")}
                    <div class="bulk-actions">
                        <p id="bulk-msg" class="bulk-msg" role="status"></p>
                        <button type="button" id="apply-bulk-btn" class="btn btn-primary">Zastosuj zmiany</button>
                    </div>
                </div>
            </section>
        </div>`;
    DAYS.forEach((d) => {
        (values.days[d] || []).forEach((z) => addZoneRow(`zones-list-${d}`, z));
        validateList(`zones-list-${d}`);
    });
    addZoneRow("zones-list-bulk");
    selectDayTab("pon");
}

// Tabs of ZmiennaX: click, or the arrow keys / Home / End on the focused tab (the tab is opened
// as soon as it gets the focus).
function selectDayTab(day, focus = false) {
    const area = byId("tariff-config-area");
    area.querySelectorAll(".day-tab").forEach((t) => {
        const on = t.dataset.day === day;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
    });
    area.querySelectorAll(".varx-day-group").forEach((g) => g.classList.toggle("hidden", g.dataset.day !== day));
}

function onDayTabKey(e) {
    const tab = isElement(e.target) && e.target.closest(".day-tab");
    if (!tab) return;
    const tabs = Array.from(byId("tariff-config-area").querySelectorAll(".day-tab")),
        i = tabs.indexOf(tab);
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    selectDayTab(tabs[(to + tabs.length) % tabs.length].dataset.day, true);
}

function onTariffAreaClick(e) {
    const t = isElement(e.target) ? e.target : null;
    if (!t) return;
    const add = t.closest(".add-zone-btn");
    if (add) {
        const row = addZoneRow(add.dataset.zoneList);
        row && row.querySelector(".z-from").focus();
        return;
    }
    const del = t.closest(".zone-del-btn");
    if (del) return void removeRow(del.closest(".zone-row"));
    const tab = t.closest(".day-tab");
    if (tab) return void selectDayTab(tab.dataset.day);
    if (t.closest("#apply-bulk-btn")) applyBulkZones();
}

function bulkMessage(text, ok) {
    const el = byId("bulk-msg");
    el.textContent = text;
    el.classList.toggle("ok", ok);
    el.classList.toggle("error", !ok);
}

// "Zastosuj zmiany" of the ZmiennaX bulk tab: the common zones are copied to the chosen days only
// if they are valid (whole day covered, no 0 h zone, every price set).
function applyBulkZones() {
    const list = byId("zones-list-bulk");
    const zones = readZones("zones-list-bulk"),
        problems = zoneProblems(zones).messages;
    if (problems.length) {
        list.dataset.shown = "1";
        rowsOf(list).forEach((r) => (r.dataset.shown = "1"));
        quietly(() => validateList("zones-list-bulk"));
        bulkMessage(`Nie zastosowano: ${sentence(problems[0])}`, false);
        return;
    }
    const days = Array.from(document.querySelectorAll(".bulk-day-check:checked")).map((c) => c.value);
    if (!days.length) return void bulkMessage("Wybierz przynajmniej jeden dzień.", false);
    days.forEach((d) => {
        byId(`zones-list-${d}`).replaceChildren();
        zones.forEach((z) => addZoneRow(`zones-list-${d}`, z));
        validateList(`zones-list-${d}`);
    });
    bulkMessage(`Zaktualizowano dni: ${days.map((d) => d.toUpperCase()).join(", ")}`, true);
}

// Accessible names of the rows of a list: "Strefa 2: od", "Usuń strefę 2", "Przedział 1: do", …
function rowLabels(listId, n) {
    if (listId === "schedule-list") return { name: `Przedział ${n}`, del: `Usuń przedział ${n}`, days: `Dni tygodnia — przedział ${n}` };
    if (listId === "zones-list-bulk") return { name: `Wspólna strefa ${n}`, del: `Usuń wspólną strefę ${n}` };
    const day = listId.slice("zones-list-".length);
    return DAY_NAMES[day]
        ? { name: `${day.toUpperCase()}, strefa ${n}`, del: `Usuń strefę ${n} (${day.toUpperCase()})` }
        : { name: `Strefa ${n}`, del: `Usuń strefę ${n}` };
}

function renumberRows(list) {
    rowsOf(list).forEach((row, i) => {
        const l = rowLabels(list.id, i + 1);
        const set = (sel, label) => row.querySelector(sel) && row.querySelector(sel).setAttribute("aria-label", label);
        set(".z-from, .s-from", `${l.name}: od`);
        set(".z-to, .s-to", `${l.name}: do`);
        set(".z-price", `${l.name}: cena (zł/kWh)`);
        set(".row-del", l.del);
        const legend = row.querySelector(".day-selector legend");
        if (legend) legend.textContent = l.days;
    });
}

let zoneSeq = 0;
// A zone row; a new empty list starts with the whole day (00:00–00:00), further new rows start
// empty, so they do not overlap the zones already there.
function addZoneRow(listId, zone = null) {
    const list = byId(listId);
    if (!list || rowsOf(list).length >= LIMITS.zonesMax) return null;
    const first = rowsOf(list).length === 0;
    const v = zone || { from: first ? "00:00" : "", to: first ? "00:00" : "", price: "" };
    const err = `zone-err-${++zoneSeq}`;
    const row = document.createElement("div");
    row.className = "variable-zone-row zone-row";
    row.innerHTML = `
        <div class="row-fields">
            <input type="time" class="z-from" value="${escapeHtml(v.from)}" aria-describedby="${err}">
            <span class="row-dash" aria-hidden="true">–</span>
            <input type="time" class="z-to" value="${escapeHtml(v.to)}" aria-describedby="${err}">
            <span class="price-field">
                <input type="number" class="z-price" min="0" max="${LIMITS.priceMax}" step="any" value="${escapeHtml(v.price)}" placeholder="cena" aria-describedby="${err}">
                <span class="unit" aria-hidden="true">zł/kWh</span>
            </span>
            <button type="button" class="row-del zone-del-btn"><span aria-hidden="true">✕</span></button>
        </div>
        <p class="row-error field-error hidden" id="${err}"></p>`;
    list.append(row);
    renumberRows(list);
    validateList(listId);
    return row;
}

// Removes a zone or schedule row; the focus moves to the row that took its place (or the add button).
function removeRow(row) {
    if (!row || !row.parentElement) return;
    const list = row.parentElement,
        before = rowsOf(list),
        i = before.indexOf(row),
        hadFocus = row.contains(document.activeElement);
    row.remove();
    list.dataset.shown = "1"; // removing a row is a change of the list
    renumberRows(list);
    validateForList(list.id);
    if (!hadFocus) return;
    const rest = rowsOf(list),
        next = rest[i] || rest[i - 1];
    const add = list.id === "schedule-list" ? byId("add-schedule-btn") : document.querySelector(`[data-zone-list="${list.id}"]`);
    (next ? next.querySelector(".row-del") : add).focus();
}

export function openTariffModal(saved = null, { firstRun = false } = {}) {
    const type = saved && TARIFF_TYPES.includes(saved.type) ? saved.type : "fixed";
    tariffDialog = { saved, drafts: {}, type };
    const dlg = byId("tariff-modal");
    // first run: the default tariff is already in use; closing the dialog in any way keeps it
    byId("tariff-first-run").classList.toggle("hidden", !firstRun);
    dlg.setAttribute("aria-describedby", firstRun ? "tariff-modal-desc tariff-first-run" : "tariff-modal-desc");
    byId("cancel-tariff-btn").textContent = firstRun ? "Zostaw domyślną" : "Anuluj";
    byId("save-tariff-btn").textContent = firstRun ? "Zapisz i przejdź dalej" : "Zapisz";
    hideTariffError();
    setActiveTypeButton(type);
    populateTariffConfig(type);
    openDialog("tariff-modal", {
        initial: () => document.querySelector('.tariff-opt[aria-pressed="true"]'),
        returnTo: () => byId("edit-tariff-btn"),
    });
}

// ---------------------------------------------------------------------------------------------
// Device dialog
// ---------------------------------------------------------------------------------------------
const DEVICE_FIELDS = ["dev-name", "dev-power", "dev-qty"];

export function openDeviceModal(device = null) {
    byId("device-modal-title").textContent = device ? "Edytuj urządzenie" : "Dodaj urządzenie";
    byId("save-device-btn").dataset.editId = device ? device.id : "";
    byId("dev-name").value = device ? device.name : "";
    byId("dev-power").value = device ? device.power : "";
    byId("dev-qty").value = device ? device.qty : 1;
    DEVICE_FIELDS.forEach((id) => resetHost(byId(id)));
    const list = byId("schedule-list");
    list.replaceChildren();
    resetHost(list);
    hideDeviceError();
    if (device) device.schedule.forEach((s) => addScheduleRow(s));
    else addScheduleRow();
    validateDeviceForm();
    openDialog("device-modal", { initial: "#dev-name" });
}

function readScheduleRow(row) {
    return {
        from: row.querySelector(".s-from").value,
        to: row.querySelector(".s-to").value,
        days: Array.from(row.querySelectorAll(".day-check:checked")).map((c) => c.value),
    };
}

// The device form as typed: { name, power, qty, schedule: [{ from, to, days }] }.
export function collectDeviceForm() {
    return {
        name: byId("dev-name").value,
        power: byId("dev-power").value,
        qty: byId("dev-qty").value,
        schedule: rowsOf(byId("schedule-list")).map(readScheduleRow),
    };
}

// Checks the device form with the shared rules and updates the messages. submit: a save attempt —
// every message is shown and the focus moves to the first field to correct. Returns true if valid.
export function validateDeviceForm({ submit = false } = {}) {
    const dlg = byId("device-modal");
    if (submit) revealAll(dlg);
    const run = () => {
        const r = checkDeviceForm(collectDeviceForm());
        fieldMessage(byId("dev-name"), r.fields.name);
        fieldMessage(byId("dev-power"), r.fields.power);
        fieldMessage(byId("dev-qty"), r.fields.qty);
        validateList("schedule-list");
        return r.device !== null;
    };
    const ok = submit ? quietly(run) : run();
    if (submit && !ok) focusFirstInvalid(dlg);
    return ok;
}

function hideDeviceError() {
    const box = byId("device-form-error");
    box.replaceChildren();
    box.classList.add("hidden");
}

// A save error that is not about a single field (e.g. too many devices, storage), above the buttons.
export function showDeviceError(message) {
    const box = byId("device-form-error");
    box.replaceChildren(warnIcon(), document.createTextNode(message));
    box.classList.remove("hidden");
}

let rowSeq = 0; // unique ids for the weekday checkboxes of every schedule row
// A schedule row; the first row of a new device covers the whole week all day, further new rows
// start empty (no times, no days), so they do not collide with the rows already there.
function addScheduleRow(s = null) {
    const list = byId("schedule-list");
    const count = rowsOf(list).length;
    if (count >= LIMITS.schedulesMax) return null;
    const id = ++rowSeq,
        err = `sch-err-${id}`,
        days = s ? s.days : count > 0 ? [] : DAYS,
        from = s ? s.from : count > 0 ? "" : "00:00",
        to = s ? s.to : count > 0 ? "" : "00:00";
    const chips = DAYS.map(
        (d, k) =>
            `<span class="day-chip"><input type="checkbox" id="cb-${id}-${k}" class="day-check" value="${d}"${days.includes(d) ? " checked" : ""} aria-describedby="${err}"><label for="cb-${id}-${k}" class="day-label">${d}</label></span>`,
    ).join("");
    const row = document.createElement("div");
    row.className = "schedule-row";
    row.innerHTML = `
        <div class="row-fields">
            <input type="time" class="s-from" value="${escapeHtml(from)}" aria-describedby="${err}">
            <span class="row-dash" aria-hidden="true">–</span>
            <input type="time" class="s-to" value="${escapeHtml(to)}" aria-describedby="${err}">
            <button type="button" class="row-del schedule-del-btn"><span aria-hidden="true">✕</span></button>
        </div>
        <fieldset class="day-selector"><legend class="sr-only"></legend>${chips}</fieldset>
        <p class="row-error field-error hidden" id="${err}"></p>`;
    list.append(row);
    renumberRows(list);
    validateList("schedule-list");
    return row;
}

// ---------------------------------------------------------------------------------------------
// Validation messages. Each message sits next to what it is about: under its field, inside its
// row, or under its list (gaps between zones, no time window). A message appears once the field
// or row was changed and left, or after a save attempt, and goes away as soon as the value is
// fixed. While a mouse button is held down nothing new appears, so a button being clicked never
// moves from under the pointer. Messages shown while editing are also read out by screen readers
// (the dialog's live region); the fields carry aria-invalid and aria-describedby.
// ---------------------------------------------------------------------------------------------
const ROW_MESSAGES = new Set([MSG.timeEmpty, MSG.timeBad, MSG.zero, MSG.price]);
const FIELD_IDS = new Set([...DEVICE_FIELDS, "fixed-price"]);

let quiet = false; // a save attempt: the focus moves to the first problem instead of announcements
function quietly(fn) {
    const was = quiet;
    quiet = true;
    try {
        return fn();
    } finally {
        quiet = was;
    }
}

function warnIcon() {
    const i = document.createElement("span");
    i.className = "msg-icon";
    i.setAttribute("aria-hidden", "true");
    i.textContent = "⚠";
    return i;
}

// A message element of another dialog (period, profile name): the text with the warning sign, or
// hidden when the text is empty.
export function putMessage(el, text) {
    if (text) el.replaceChildren(warnIcon(), document.createTextNode(text));
    else el.replaceChildren();
    el.classList.toggle("hidden", !text);
}

function announce(from, text) {
    const modal = from.closest(".modal");
    const live = modal && modal.querySelector(".dialog-live");
    if (!live) return;
    live.pending = [...(live.pending || []), text];
    clearTimeout(live.timer);
    live.timer = setTimeout(() => {
        const say = live.pending.join(" ");
        live.pending = [];
        // a repeated text is changed slightly, so it is read again
        live.textContent = live.textContent === say ? say + "\xa0" : say;
    }, 400);
}

function setMessage(el, text) {
    if (!el || (el.dataset.text || "") === text) return;
    el.dataset.text = text;
    if (text) {
        el.replaceChildren(warnIcon(), document.createTextNode(text));
        if (!quiet) announce(el, text);
    } else el.replaceChildren();
    el.classList.toggle("hidden", !text);
}

const isShownHost = (host) => host.dataset.shown === "1";

function resetHost(host) {
    delete host.dataset.shown;
    delete host.dataset.dirty;
}

// A save attempt: every field, row and list there is now shows its messages (rows added later
// stay quiet until they are filled in). The ZmiennaX bulk tab is not part of the saved tariff.
function revealAll(root) {
    root.querySelectorAll(".zone-row, .schedule-row, .zone-list, .schedule-list, input[id]").forEach((h) => {
        if (h.closest("#varx-bulk")) return;
        if (h.matches(".zone-row, .schedule-row, .zone-list, .schedule-list") || FIELD_IDS.has(h.id)) h.dataset.shown = "1";
    });
}

function markInvalid(input, on) {
    input.classList.toggle("input-error", on);
    if (on) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
}

function fieldMessage(input, text) {
    const show = text && isShownHost(input) ? text : "";
    setMessage(byId(`${input.id}-error`), show);
    markInvalid(input, !!show);
}

const isBadTime = (v) => typeof v === "string" && v !== "" && parseTime(v) === null;
const timeProblem = (v) => (isBadTime(v.from) || isBadTime(v.to) ? MSG.timeBad : MSG.timeEmpty);

function zoneRowProblem(v, f) {
    const parts = [];
    if (f.time) parts.push(timeProblem(v));
    if (f.zero) parts.push(MSG.zero);
    if (f.price) parts.push(MSG.price);
    if (f.overlap) parts.push("strefa nakłada się na inną strefę");
    return { text: parts.map(sentence).join(" "), times: f.time || f.zero || f.overlap, price: f.price, days: false };
}

function scheduleRowProblem(v, f, conflicts, i) {
    const parts = [];
    if (f.time) parts.push(timeProblem(v));
    if (f.zero) parts.push(MSG.zero);
    if (f.days) parts.push("zaznacz co najmniej jeden dzień tygodnia");
    if (f.conflict) {
        const c = conflicts.find((x) => x.a === i || x.b === i);
        if (c) parts.push(`nakłada się na przedział ${(c.a === i ? c.b : c.a) + 1} (${c.day} ${c.from}–${c.to})`);
        else parts.push("nakłada się na inny przedział");
    }
    return { text: parts.map(sentence).join(" "), times: f.time || f.zero || f.conflict, price: false, days: f.days };
}

function rowMessage(row, p) {
    const show = isShownHost(row);
    setMessage(row.querySelector(".row-error"), show ? p.text : "");
    row.querySelectorAll(".z-from, .z-to, .s-from, .s-to").forEach((i) => markInvalid(i, show && p.times));
    row.querySelectorAll(".z-price").forEach((i) => markInvalid(i, show && p.price));
    row.querySelectorAll(".day-check").forEach((i) => markInvalid(i, show && p.days));
    const days = row.querySelector(".day-selector");
    if (days) days.classList.toggle("has-error", show && p.days);
}

// Live check of one zone list or of the schedule list (same rules as saving and the import).
// Returns true when the list has no problem.
function validateList(listId) {
    const list = byId(listId);
    if (!list) return true;
    const rows = rowsOf(list);
    let problems, listMessages;
    if (listId.startsWith("zones-list")) {
        const values = rows.map(readZoneRow),
            r = zoneProblems(values);
        problems = rows.map((row, i) => zoneRowProblem(values[i], r.flags[i]));
        listMessages = r.messages.filter((m) => !ROW_MESSAGES.has(m));
        document.querySelectorAll(`[data-zone-list="${listId}"]`).forEach((b) => (b.disabled = rows.length >= LIMITS.zonesMax));
    } else {
        const values = rows.map(readScheduleRow),
            r = scheduleProblems(values);
        problems = rows.map((row, i) => scheduleRowProblem(values[i], r.flags[i], r.conflicts, i));
        listMessages = rows.length ? [] : [MSG.noSchedule];
        byId("add-schedule-btn").disabled = rows.length >= LIMITS.schedulesMax;
    }
    rows.forEach((row, i) => rowMessage(row, problems[i]));
    setMessage(byId(`${listId}-error`), isShownHost(list) ? listMessages.map(sentence).join(" ") : "");
    const ok = !listMessages.length && problems.every((p) => !p.text);
    markDayTab(listId, list, ok);
    return ok;
}

// ZmiennaX: a tab whose day has a shown problem is marked (also for screen readers).
function markDayTab(listId, list, ok) {
    const day = listId.slice("zones-list-".length);
    const tab = byId(`day-tab-${day}`);
    if (!tab || listId === "zones-list") return;
    const bad = !ok && (isShownHost(list) || rowsOf(list).some(isShownHost));
    tab.classList.toggle("has-error", bad);
    tab.querySelector(".tab-state").textContent = bad ? " — błąd" : "";
}

function validateTariffForm() {
    const type = tariffDialog.type;
    if (type === "fixed") {
        const p = byId("fixed-price");
        if (p) fieldMessage(p, checkPrice(p.value).error ? sentence(MSG.price) : "");
    } else if (type === "variable") validateList("zones-list");
    else {
        DAYS.forEach((d) => validateList(`zones-list-${d}`));
        validateList("zones-list-bulk");
    }
    // the reason of a refused save goes away once the form is right
    const box = byId("modal-error-box");
    if (box && box.style.display !== "none" && box.textContent && !checkTariffBlock(type, readTariffBlock(type)).message) hideTariffError();
}

function validateForList(listId) {
    if (listId === "schedule-list") validateDeviceForm();
    else validateTariffForm();
}

function focusFirstInvalid(root) {
    const el = Array.from(root.querySelectorAll('[aria-invalid="true"]')).find((x) => !x.closest(".hidden"));
    if (el) return void el.focus();
    // a problem of a list as a whole (e.g. a gap between zones, no time window): its add button
    const msg = Array.from(root.querySelectorAll(".list-error")).find((m) => m.textContent && !m.closest(".hidden"));
    const fieldset = msg && msg.closest("fieldset, .schedule-section");
    const target = fieldset && fieldset.querySelector(".z-from, .s-from, .add-zone-btn:not(:disabled), #add-schedule-btn:not(:disabled)");
    if (target) target.focus();
}

// Where a message belongs: a row of a list, or one of the single fields.
function hostOf(target) {
    if (!isElement(target)) return null;
    return target.closest(".zone-row, .schedule-row") || (FIELD_IDS.has(target.id) ? target : null);
}

// The mouse button is down: new messages wait until the click is over.
let pointerDown = false;
const afterPointer = [];
function runAfterPointer() {
    pointerDown = false;
    afterPointer.splice(0).forEach((fn) => fn());
}

function setupValidation() {
    document.addEventListener("pointerdown", () => (pointerDown = true), true);
    document.addEventListener("pointerup", () => setTimeout(runAfterPointer, 0), true);
    document.addEventListener("pointercancel", () => setTimeout(runAfterPointer, 0), true);
    for (const [dlg, revalidate] of [
        [byId("device-modal"), () => validateDeviceForm()],
        [byId("tariff-modal"), () => validateTariffForm()],
    ]) {
        dlg.addEventListener("input", (e) => {
            const host = hostOf(e.target);
            if (host) host.dataset.dirty = "1";
            if (host || (isElement(e.target) && e.target.closest(".day-selector"))) revalidate();
            if (isElement(e.target) && e.target.closest("#varx-bulk")) bulkMessage("", true);
        });
        dlg.addEventListener("change", (e) => {
            const host = hostOf(e.target);
            if (!host) return;
            host.dataset.dirty = "1";
            revalidate();
        });
        // leaving a changed field or row shows its messages
        dlg.addEventListener("focusout", (e) => {
            const host = hostOf(e.target);
            if (!host || host.dataset.dirty !== "1" || host.contains(e.relatedTarget)) return;
            const show = () => {
                if (!host.isConnected) return;
                host.dataset.shown = "1";
                const list = host.parentElement && rowsOf(host.parentElement).includes(host) ? host.parentElement : null;
                if (list) list.dataset.shown = "1";
                revalidate();
            };
            pointerDown ? afterPointer.push(show) : show();
        });
    }
}

// ---------------------------------------------------------------------------------------------
// Device list and summary
// ---------------------------------------------------------------------------------------------
const SCHEDULE_FORMS = ["przedział godzin", "przedziały godzin", "przedziałów godzin"];

function scheduleLine(s) {
    const days = s.days.length === 7 ? "Codziennie" : s.days.map((d) => d.toUpperCase()).join(", ");
    const hours = s.from === "00:00" && s.to === "00:00" ? "cała doba" : `${s.from}–${s.to}`;
    return `${days}: ${hours}`;
}

function askDelete(device, idx) {
    pendingDeleteId = device.id;
    byId("delete-device-name").textContent = device.name;
    openDialog("delete-device-modal", {
        initial: "#cancel-delete-btn",
        // after deleting: the device that took its place, else the one before, else "Dodaj urządzenie"
        returnTo: () => {
            const rows = document.querySelectorAll("#device-list .device-item"),
                row = rows[idx] || rows[idx - 1];
            return row ? row.querySelector(".del-btn") : byId("add-device-btn");
        },
    });
}

// stats[i]: the figures of devices[i] from computeTotals (one engine run per refresh); period: the period.
export function renderDeviceList(devices, stats, period = null) {
    const host = byId("device-list");
    redrawKeepingFocus(host, () => drawDeviceList(host, devices, stats, period));
}

function drawDeviceList(host, devices, stats, period) {
    if (!devices.length) {
        const p = document.createElement("p");
        p.className = "empty-state";
        p.textContent = EMPTY_LIST;
        host.replaceChildren(p);
        return;
    }
    // "month*" is the whole period: 30 days, the month or the custom range
    const periodName = period ? (period.type === "range" ? "okres" : "miesiąc") : "30 dni";
    const ul = document.createElement("ul");
    ul.className = "device-items";
    ul.setAttribute("role", "list");
    devices.forEach((d, idx) => {
        const s = stats[idx],
            name = escapeHtml(d.name),
            count = d.schedule.length;
        const finRow = (label, kwh, cost, total) => `
                <div class="fin-row${total ? " total" : ""}">
                    <span class="fin-label">${escapeHtml(label)}</span>
                    <span class="fin-val">${escapeHtml(formatKwh(kwh))}</span>
                    <span class="fin-val fin-price">${escapeHtml(formatMoney(cost))}</span>
                </div>`;
        // with a single unit the "1 szt." row IS the total and takes the total styling
        const rows =
            d.qty > 1
                ? finRow("1 szt.:", s.monthKw / d.qty, s.monthCost / d.qty, false) +
                  finRow(`Razem (${formatInteger(d.qty)}):`, s.monthKw, s.monthCost, true)
                : finRow("1 szt.:", s.monthKw, s.monthCost, true);
        const li = document.createElement("li");
        li.className = "device-item";
        li.innerHTML = `
            <div class="dev-info">
                <h3 class="dev-name">${name}</h3>
                <p class="dev-meta">${escapeHtml(formatPower(d.power))} × ${escapeHtml(formatInteger(d.qty))} szt., ${count} ${plural(count, SCHEDULE_FORMS)}</p>
                <ul class="dev-schedule-list" role="list">
                    ${d.schedule.map((x) => `<li class="sch-item">${escapeHtml(scheduleLine(x))}</li>`).join("")}
                </ul>
            </div>
            <div class="dev-financials">
                <p class="fin-header">Podsumowanie urządzenia (${periodName}):</p>
                ${rows}
            </div>
            <div class="dev-actions non-printable">
                <button type="button" class="btn btn-sm btn-secondary edit-btn" data-focus-key="dev-edit:${escapeHtml(d.id)}" aria-label="Edytuj: ${name}">Edytuj</button>
                <button type="button" class="btn btn-sm btn-danger del-btn" data-focus-key="dev-del:${escapeHtml(d.id)}" aria-label="Usuń: ${name}">Usuń</button>
            </div>`;
        li.querySelector(".edit-btn").addEventListener("click", () => openDeviceModal(d));
        li.querySelector(".del-btn").addEventListener("click", () => askDelete(d, idx));
        ul.append(li);
    });
    host.replaceChildren(ul);
}

export function renderSummary(e) {
    e = e || { dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 };
    const set = (id, text) => (byId(id).textContent = text);
    set("daily-cost", formatMoney(e.dayCost));
    set("daily-kwh", formatKwh(e.dayKw));
    set("monthly-cost", formatMoney(e.monthCost));
    set("monthly-kwh", formatKwh(e.monthKw));
    set("yearly-cost", formatMoney(e.yearCost));
    set("yearly-kwh", formatKwh(e.yearKw));
}

// ---------------------------------------------------------------------------------------------
// The tariff in words: one line under the summary, and every zone on the printout.
// ---------------------------------------------------------------------------------------------
const price = (p) => `${formatNumber(p, { min: 2, max: 4 })}\xa0zł/kWh`;
const startOf = (z) => (parseTime(z.from) === null ? 1440 : parseTime(z.from));
const zoneText = (zones) =>
    zones
        .slice()
        .sort((a, b) => startOf(a) - startOf(b))
        .map((z) => `${z.from === "00:00" && z.to === "00:00" ? "cała doba" : `${z.from}–${z.to}`} — ${price(z.price)}`)
        .join("; ");

function priceRange(zones) {
    const ps = zones.map((z) => Number(z.price)).filter(Number.isFinite);
    if (!ps.length) return "";
    const lo = Math.min(...ps),
        hi = Math.max(...ps);
    return lo === hi ? price(lo) : `${formatNumber(lo, { min: 2, max: 4 })}–${price(hi)}`;
}

// Days with the same zones are listed together: "PON–PT", "SOB, ND".
function dayGroups(days) {
    const groups = [];
    DAYS.forEach((d, k) => {
        const key = JSON.stringify(days[d] || []);
        const g = groups.find((x) => x.key === key);
        if (g) g.idx.push(k);
        else groups.push({ key, zones: days[d] || [], idx: [k] });
    });
    return groups.map((g) => {
        const runs = [];
        g.idx.forEach((k) => (runs.length && runs[runs.length - 1].at(-1) === k - 1 ? runs[runs.length - 1].push(k) : runs.push([k])));
        const name = (k) => DAYS[k].toUpperCase();
        const label = runs.map((r) => (r.length >= 3 ? `${name(r[0])}–${name(r.at(-1))}` : r.map(name).join(", "))).join(", ");
        return { label, zones: g.zones };
    });
}

// { short: one line, lines: the full description } of a stored tariff (null: not set).
export function describeTariff(t) {
    if (!t || !TARIFF_TYPES.includes(t.type)) return { short: "nie ustawiono", lines: ["nie ustawiono"] };
    if (t.type === "fixed") return { short: `stała, ${price(t.price)}`, lines: [`stała, ${price(t.price)}`] };
    if (t.type === "variable") {
        const n = t.zones.length;
        return {
            short: `Zmienna (strefy), ${n} ${plural(n, ["strefa", "strefy", "stref"])}, ${priceRange(t.zones)}`,
            lines: [`Zmienna (strefy): ${zoneText(t.zones)}`],
        };
    }
    const all = DAYS.flatMap((d) => t.days[d] || []);
    return {
        short: `ZmiennaX (strefy dla każdego dnia), ${priceRange(all)}`,
        lines: ["ZmiennaX (strefy dla każdego dnia):", ...dayGroups(t.days).map((g) => `${g.label}: ${zoneText(g.zones)}`)],
    };
}
