export const byId = (id) => document.getElementById(id);
export const isElement = (x) => !!x && x.nodeType === 1;

export function warnIcon() {
    const i = document.createElement("span");
    i.className = "msg-icon";
    i.setAttribute("aria-hidden", "true");
    i.textContent = "⚠";
    return i;
}

export function putMessage(el, text) {
    if (text) el.replaceChildren(warnIcon(), document.createTextNode(text));
    else el.replaceChildren();
    el.classList.toggle("hidden", !text);
}

export function markInvalid(input, on) {
    input.classList.toggle("input-error", on);
    if (on) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
}

export function pressOne(buttons, isOn) {
    buttons.forEach((b) => {
        const on = isOn(b);
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
    });
}
