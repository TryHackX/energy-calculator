// Messages shown at the top of the page (storage problems, repaired data, changes made in another
// tab). The same text is not shown twice while it is on screen.
const onScreen = new Set();

export function notify(text, { kind = "warn" } = {}) {
    if (onScreen.has(text) || typeof document === "undefined") return;
    const box = document.getElementById("notices");
    if (!box) return;
    onScreen.add(text);
    const el = document.createElement("div");
    el.className = `notice notice-${kind}`;
    el.setAttribute("role", kind === "error" ? "alert" : "status");
    const p = document.createElement("p");
    p.className = "notice-text";
    p.textContent = text;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "notice-close";
    close.setAttribute("aria-label", "Zamknij komunikat");
    close.textContent = "✕";
    close.addEventListener("click", () => {
        el.remove();
        onScreen.delete(text);
    });
    el.append(p, close);
    box.append(el);
}
