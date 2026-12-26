const FIRST = 8;

function list(items) {
    const ul = document.createElement("ul");
    ul.className = "notice-list";
    for (const t of items) {
        const li = document.createElement("li");
        li.textContent = t;
        ul.append(li);
    }
    return ul;
}

export function notify(text, { kind = "warn", items = [], footer = "", id = "" } = {}) {
    if (typeof document === "undefined") return;
    const box = document.getElementById("notices");
    if (!box) return;
    const key = [text, ...items, footer].join("\n");
    Array.from(box.children).forEach((n) => (n.dataset.key === key || (id && n.dataset.id === id)) && n.remove());
    const el = document.createElement("div");
    el.className = `notice notice-${kind}`;
    el.dataset.key = key;
    if (id) el.dataset.id = id;
    if (kind === "error") el.setAttribute("role", "alert");
    const body = document.createElement("div");
    body.className = "notice-body";
    const p = document.createElement("p");
    p.className = "notice-text";
    p.textContent = text;
    body.append(p);
    if (items.length) {
        body.append(list(items.slice(0, FIRST)));
        if (items.length > FIRST) {
            const more = document.createElement("details");
            more.className = "notice-more";
            const summary = document.createElement("summary");
            summary.textContent = `Pokaż pozostałe (${items.length - FIRST})`;
            more.append(summary, list(items.slice(FIRST)));
            body.append(more);
        }
    }
    if (footer) {
        const f = document.createElement("p");
        f.className = "notice-footer";
        f.textContent = footer;
        body.append(f);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "notice-close";
    close.setAttribute("aria-label", "Zamknij komunikat");
    close.textContent = "✕";
    close.addEventListener("click", () => el.remove());
    el.append(body, close);
    box.append(el);
}
