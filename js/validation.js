import { LIMITS, MSG, zoneProblems, scheduleProblems, timeMsg, sentence } from "./rules.js";
import { byId, isElement, warnIcon, markInvalid } from "./dom.js";

const ROW = ".zone-row, .schedule-row";
const LIST = ".zone-list, .schedule-list";
const ROW_MESSAGES = new Set([MSG.timeEmpty, MSG.timeBad, MSG.zero, MSG.price]);
const FIELD_IDS = new Set(["dev-name", "dev-power", "dev-qty", "dev-duty", "dev-energy", "dev-cycles", "fixed-price", "tariff-fees"]);

export const rowsOf = (list) => (list ? Array.from(list.children).filter((c) => c.matches(ROW)) : []);

export const readZoneRow = (r) => ({
    from: r.querySelector(".z-from").value,
    to: r.querySelector(".z-to").value,
    price: r.querySelector(".z-price").value,
});

export const readScheduleRow = (row) => ({
    from: row.querySelector(".s-from").value,
    to: row.querySelector(".s-to").value,
    days: Array.from(row.querySelectorAll(".day-check:checked")).map((c) => c.value),
});

let quiet = false;
export function quietly(fn) {
    const was = quiet;
    quiet = true;
    try {
        return fn();
    } finally {
        quiet = was;
    }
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

export function resetHost(host) {
    delete host.dataset.shown;
    delete host.dataset.dirty;
}

export function revealAll(root) {
    root.querySelectorAll(`${ROW}, ${LIST}, input[id]`).forEach((h) => {
        if (h.closest("#varx-bulk")) return;
        if (h.matches(`${ROW}, ${LIST}`) || FIELD_IDS.has(h.id)) h.dataset.shown = "1";
    });
}

export function fieldMessage(input, text) {
    const show = text && isShownHost(input) ? text : "";
    setMessage(byId(`${input.id}-error`), show);
    markInvalid(input, !!show);
}

function zoneRowProblem(v, f) {
    const parts = [];
    if (f.time) parts.push(timeMsg(v.from, v.to));
    if (f.zero) parts.push(MSG.zero);
    if (f.price) parts.push(MSG.price);
    if (f.overlap) parts.push("strefa nakłada się na inną strefę");
    return { text: parts.map(sentence).join(" "), times: f.time || f.zero || f.overlap, price: f.price, days: false };
}

function scheduleRowProblem(v, f, conflicts, i) {
    const parts = [];
    if (f.time) parts.push(timeMsg(v.from, v.to));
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

export function validateList(listId) {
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

function markDayTab(listId, list, ok) {
    const day = listId.slice("zones-list-".length);
    const tab = byId(`day-tab-${day}`);
    if (!tab || listId === "zones-list") return;
    const bad = !ok && (isShownHost(list) || rowsOf(list).some(isShownHost));
    tab.classList.toggle("has-error", bad);
    tab.querySelector(".tab-state").textContent = bad ? " — błąd" : "";
}

export function focusFirstInvalid(root) {
    const el = Array.from(root.querySelectorAll('[aria-invalid="true"]')).find((x) => !x.closest(".hidden"));
    if (el) return void el.focus();
    const msg = Array.from(root.querySelectorAll(".list-error")).find((m) => m.textContent && !m.closest(".hidden"));
    const fieldset = msg && msg.closest("fieldset, .schedule-section");
    const target = fieldset && fieldset.querySelector(".z-from, .s-from, .add-zone-btn:not(:disabled), #add-schedule-btn:not(:disabled)");
    if (target) target.focus();
}

function hostOf(target) {
    if (!isElement(target)) return null;
    return target.closest(".zone-row, .schedule-row") || (FIELD_IDS.has(target.id) ? target : null);
}

let pointerDown = false;
const afterPointer = [];
function runAfterPointer() {
    pointerDown = false;
    afterPointer.splice(0).forEach((fn) => fn());
}

export function setupValidation(dialogs) {
    document.addEventListener("pointerdown", () => (pointerDown = true), true);
    document.addEventListener("pointerup", () => setTimeout(runAfterPointer, 0), true);
    document.addEventListener("pointercancel", () => setTimeout(runAfterPointer, 0), true);
    for (const { id, revalidate, oninput = () => {} } of dialogs) {
        const dlg = byId(id);
        dlg.addEventListener("input", (e) => {
            const host = hostOf(e.target);
            if (host) host.dataset.dirty = "1";
            if (host || (isElement(e.target) && e.target.closest(".day-selector"))) revalidate();
            oninput(e);
        });
        dlg.addEventListener("change", (e) => {
            const host = hostOf(e.target);
            if (!host) return;
            host.dataset.dirty = "1";
            revalidate();
        });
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
