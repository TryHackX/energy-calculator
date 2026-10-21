// Dialogs. Every dialog of the page lives in #modal-container (index.html) and is opened and closed
// only through this module, so all of them behave the same way:
//   - opening moves the focus into the dialog (its first field, or "Anuluj" in a confirmation),
//     makes the page behind it inert and stops it from scrolling;
//   - Tab and Shift+Tab stay inside the dialog;
//   - Escape and a click outside the dialog cancel it (they never confirm anything);
//   - Enter activates only the focused control. In a text field it submits that field's form: the
//     button named by the nearest data-submit attribute (e.g. "Zapisz", "Zastosuj zakres");
//   - closing returns the focus to the control that opened the dialog or, when the page was redrawn
//     meanwhile, to the control that replaced it (the same data-focus-key), else to a fallback.

const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";
const TEXT_FIELD =
    'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="range"]):not([type="color"]):not([type="image"])';

const byId = (id) => document.getElementById(id);
const container = () => byId("modal-container");

let current = null; // { el, opener, keys, returnTo }
let pressedOutside = false;

const isElement = (x) => !!x && x.nodeType === 1;

// Displayed and not inside a hidden or inert part of the page.
function isShown(el) {
    return (
        isElement(el) &&
        el.isConnected &&
        !el.closest(".hidden, [hidden], [inert]") &&
        (typeof el.getClientRects !== "function" || el.getClientRects().length > 0)
    );
}

export function focusables(root) {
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

// Opens dialog `id`.
//   initial:  the element to focus (element, selector inside the dialog or function); default: the
//             first focusable element of the dialog body
//   returnTo: where the focus goes after closing when neither the opener nor its replacement is
//             on the page any more (element or function)
//   select:   select the text of the initial field
export function openDialog(id, { initial = null, returnTo = null, select = false } = {}) {
    const el = byId(id);
    if (!el) return;
    let opener = document.activeElement;
    if (current) {
        // one dialog replaces another: the focus still goes back to the original control
        opener = current.opener;
        returnTo = returnTo || current.returnTo;
        current.el.classList.add("hidden");
    }
    if (!isElement(opener) || opener === document.body || container().contains(opener)) opener = null;
    const keys = opener ? [opener.dataset.focusKey, opener.dataset.focusFallback].filter(Boolean) : [];
    current = { el, opener, keys, returnTo };
    container().classList.remove("hidden");
    el.classList.remove("hidden");
    setPageInert(true);
    const body = el.querySelector(".modal-body") || el;
    const target = resolve(initial, el) || focusables(body)[0] || focusables(el)[0];
    if (!target || !focusOn(target, select)) {
        el.setAttribute("tabindex", "-1");
        el.focus();
    }
}

// Closes the open dialog (cancel). Returns true if a dialog was open.
export function closeDialog() {
    const box = container();
    const open = box ? Array.from(box.querySelectorAll(".modal")).filter((m) => !m.classList.contains("hidden")) : [];
    open.forEach((m) => m.classList.add("hidden"));
    if (box) box.classList.add("hidden");
    setPageInert(false);
    const was = current;
    current = null;
    // after the caller's own redraw (e.g. the device list after saving), so the focus can land on
    // the redrawn control
    if (was) queueMicrotask(() => restoreFocus(was));
    return open.length > 0;
}

export const openDialogId = () => (current ? current.el.id : null);

// Redraws a part of the page (the device list, the profile bar). If the focus was on a control in
// it, the focus moves to the redrawn control with the same data-focus-key (or its fallback), so a
// keyboard user does not land at the top of the page.
export function redrawKeepingFocus(host, redraw) {
    const active = document.activeElement;
    const inside = !!host && isElement(active) && host.contains(active);
    const keys = inside ? [active.dataset.focusKey, active.dataset.focusFallback].filter(Boolean) : [];
    redraw();
    if (inside && !host.contains(document.activeElement)) for (const k of keys) if (focusOn(byKey(k))) return;
}

function restoreFocus({ opener, keys, returnTo }) {
    if (current) return; // another dialog is open by now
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

// Enter in a text field: the form's own button (data-submit), as a form would do it.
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
        closeDialog();
    } else if (e.key === "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) trapTab(e);
    else if (e.key === "Enter" && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) submitFromField(e);
}

// A click outside the dialog cancels it; the press and the release must both be outside, so
// selecting text in a field and releasing the mouse next to the dialog does not close it.
const outside = (t) => t === container() || (isElement(t) && t.classList.contains("modal-backdrop"));

export function setupDialogs() {
    document.addEventListener("keydown", onKeydown);
    const box = container();
    box.addEventListener("mousedown", (e) => {
        pressedOutside = outside(e.target);
    });
    box.addEventListener("mouseup", (e) => {
        if (pressedOutside && outside(e.target) && current) closeDialog();
        pressedOutside = false;
    });
}
