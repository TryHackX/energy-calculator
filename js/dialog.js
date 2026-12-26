import { byId, isElement } from "./dom.js";

const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";
const TEXT_FIELD =
    'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="range"]):not([type="color"]):not([type="image"])';

const container = () => byId("modal-container");

let current = null;
let pressedOutside = false;
let backStep = false;
let ownBack = false;

const isApp = () => typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;

function catchBack() {
    if (backStep || !isApp()) return;
    history.pushState(null, "");
    backStep = true;
}

function releaseBack() {
    if (!backStep) return;
    backStep = false;
    ownBack = true;
    history.back();
}

function onBack() {
    if (ownBack) return void (ownBack = false);
    if (!current) return;
    backStep = false;
    cancelDialog(true);
    if (current) catchBack();
}

function isShown(el) {
    return (
        isElement(el) &&
        el.isConnected &&
        !el.closest(".hidden, [hidden], [inert]") &&
        (typeof el.getClientRects !== "function" || el.getClientRects().length > 0)
    );
}

function focusables(root) {
    return Array.from(root.querySelectorAll(FOCUSABLE)).filter((el) => !el.disabled && el.tabIndex >= 0 && isShown(el));
}

function resolve(target, scope) {
    if (!target) return null;
    if (typeof target === "function") return target();
    if (typeof target === "string") return scope.querySelector(target);
    return target;
}

function focusOn(el, select = false) {
    if (!isShown(el) || el.disabled) return false;
    el.focus();
    if (select && typeof el.select === "function") el.select();
    return document.activeElement === el;
}

function byKey(key) {
    return key ? Array.from(document.querySelectorAll("[data-focus-key]")).find((e) => e.dataset.focusKey === key) : null;
}

function setPageInert(on) {
    const app = byId("app");
    if (app) on ? app.setAttribute("inert", "") : app.removeAttribute("inert");
    document.documentElement.classList.toggle("modal-open", on);
}

export function openDialog(id, { initial = null, returnTo = null, select = false, guard = false } = {}) {
    const el = byId(id);
    if (!el) return;
    let opener = document.activeElement;
    if (current) {
        opener = current.opener;
        returnTo = returnTo || current.returnTo;
        current.el.classList.add("hidden");
    }
    if (!isElement(opener) || opener === document.body || container().contains(opener)) opener = null;
    const keys = opener ? [opener.dataset.focusKey, opener.dataset.focusFallback].filter(Boolean) : [];
    current = { el, opener, keys, returnTo, guard, changed: false, escaped: false };
    showDiscardNote("");
    container().classList.remove("hidden");
    el.classList.remove("hidden");
    setPageInert(true);
    catchBack();
    const body = el.querySelector(".modal-body") || el;
    const target = resolve(initial, el) || focusables(body)[0] || focusables(el)[0];
    if (!target || !focusOn(target, select)) {
        el.setAttribute("tabindex", "-1");
        el.focus();
    }
}

export function closeDialog() {
    const box = container();
    const open = box ? Array.from(box.querySelectorAll(".modal")).filter((m) => !m.classList.contains("hidden")) : [];
    open.forEach((m) => m.classList.add("hidden"));
    if (box) box.classList.add("hidden");
    setPageInert(false);
    const was = current;
    current = null;
    if (was) queueMicrotask(() => restoreFocus(was));
    releaseBack();
    return open.length > 0;
}

export function redrawKeepingFocus(host, redraw) {
    const active = document.activeElement;
    const inside = !!host && isElement(active) && host.contains(active);
    const keys = inside ? [active.dataset.focusKey, active.dataset.focusFallback].filter(Boolean) : [];
    redraw();
    if (inside && !host.contains(document.activeElement)) for (const k of keys) if (focusOn(byKey(k))) return;
}

export function markChanged() {
    if (!current) return;
    current.changed = true;
    current.escaped = false;
    showDiscardNote("");
}

function showDiscardNote(text) {
    const note = current.el.querySelector(".discard-note");
    if (note) note.textContent = text;
}

function cancelDialog(byEscape) {
    if (!current.guard || !current.changed || (byEscape && current.escaped)) return void closeDialog();
    current.escaped = byEscape;
    const button = current.el.querySelector(".btn-ghost").textContent.trim();
    showDiscardNote(`Masz niezapisane zmiany. ${byEscape ? `${isApp() ? "Cofnij" : "Naciśnij Esc"} jeszcze raz, aby je odrzucić.` : `Zapisz je albo wybierz „${button}”.`}`);
}

function restoreFocus({ opener, keys, returnTo }) {
    if (current) return;
    const active = document.activeElement;
    if (isElement(active) && active !== document.body && !container().contains(active) && isShown(active)) return;
    const candidates = [() => opener, ...keys.map((k) => () => byKey(k)), () => resolve(returnTo, document)];
    for (const get of candidates) if (focusOn(get())) return;
}

function trapTab(e) {
    const list = focusables(current.el);
    if (!list.length) return void e.preventDefault();
    const first = list[0],
        last = list[list.length - 1],
        active = document.activeElement;
    if (!current.el.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
    }
}

function submitFromField(e) {
    const t = e.target;
    if (!isElement(t) || !t.matches(TEXT_FIELD) || !current.el.contains(t)) return;
    const scope = t.closest("[data-submit]");
    const button = scope && current.el.contains(scope) ? byId(scope.dataset.submit) : null;
    if (!button || button.disabled || !isShown(button)) return;
    e.preventDefault();
    button.click();
}

function onKeydown(e) {
    if (!current || e.isComposing) return;
    if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (!e.repeat) cancelDialog(true);
    } else if (e.key === "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) trapTab(e);
    else if (e.key === "Enter" && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) submitFromField(e);
}

const outside = (t) => t === container();

export function setupDialogs() {
    document.addEventListener("keydown", onKeydown);
    window.addEventListener("popstate", onBack);
    const box = container();
    box.addEventListener("mousedown", (e) => {
        pressedOutside = outside(e.target) && e.detail < 2 && e.clientX < box.clientWidth;
    });
    box.addEventListener("mouseup", (e) => {
        if (pressedOutside && outside(e.target) && current) cancelDialog(false);
        pressedOutside = false;
    });
    box.addEventListener("input", markChanged);
    window.addEventListener("beforeunload", (e) => {
        if (current && current.guard && current.changed) e.preventDefault();
    });
}
