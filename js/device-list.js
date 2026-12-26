import { DeviceState, ViewState, ensureFresh } from "./state.js";
import { formatMoney, formatKwh, formatInteger, formatPercent, plural, escapeHtml } from "./format.js";
import { openDialog, closeDialog, redrawKeepingFocus } from "./dialog.js";
import { byId } from "./dom.js";
import { openDeviceDialog, copyDevice } from "./device-dialog.js";
import { usageText, scheduleLine } from "./device-text.js";

const HOURS = ["przedział godzin", "przedziały godzin", "przedziałów godzin"];
const SKIPPED = ["urządzenia pominiętego", "urządzeń pominiętych", "urządzeń pominiętych"];
const ORDER = {
    added: () => 0,
    cost: (a, b) => b.stats.monthCost - a.stats.monthCost || b.stats.monthKw - a.stats.monthKw,
    name: (a, b) => a.device.name.localeCompare(b.device.name, "pl"),
};

let pendingDeleteId = null;
let redraw = () => {};

export function setupDeviceList() {
    const order = byId("device-order");
    order.value = ViewState.get().order;
    order.addEventListener("change", () => {
        ViewState.set({ order: order.value });
        redraw();
    });
    byId("cancel-delete-btn").addEventListener("click", () => closeDialog());
    byId("confirm-delete-btn").addEventListener("click", () => {
        if (!ensureFresh()) return;
        DeviceState.delete(pendingDeleteId);
        document.dispatchEvent(new CustomEvent("kwh-update"));
        closeDialog();
    });
}

function askDelete(device, idx) {
    pendingDeleteId = device.id;
    byId("delete-device-name").textContent = device.name;
    openDialog("delete-device-modal", {
        initial: "#cancel-delete-btn",
        returnTo: () => {
            const buttons = document.querySelectorAll("#device-list .del-btn");
            return buttons[idx] || buttons[idx - 1] || byId("add-device-btn");
        },
    });
}

function toggleOff(device) {
    if (!ensureFresh()) return;
    const { off, ...rest } = device;
    DeviceState.save(off ? rest : { ...rest, off: true });
    document.dispatchEvent(new CustomEvent("kwh-update"));
}

export function renderDeviceList(devices, totals, period) {
    const host = byId("device-list");
    redraw = () => redrawKeepingFocus(host, () => draw(host, devices, totals, period));
    redraw();
}

function draw(host, devices, totals, period) {
    byId("device-count").textContent = devices.length ? ` (${devices.length})` : "";
    byId("device-order-box").classList.toggle("hidden", devices.length < 2);
    if (!devices.length) {
        const p = document.createElement("p");
        p.className = "empty-state";
        p.textContent = "Brak urządzeń. Kliknij „Dodaj urządzenie”, wpisz własne albo wybierz typowe z listy.";
        host.replaceChildren(p);
        return;
    }
    const rows = devices.map((device, i) => ({ device, stats: totals.devices[i] })).sort(ORDER[ViewState.get().order]),
        counted = rows.filter((x) => !x.device.off),
        skipped = rows.filter((x) => x.device.off);
    const shown = {
        header: `Podsumowanie urządzenia (${period ? (period.type === "range" ? "okres" : "miesiąc") : "30 dni"}):`,
        total: totals.monthCost,
    };
    host.replaceChildren();
    if (counted.length) host.append(listOf(counted, 0, shown));
    if (!skipped.length) return;
    const title = document.createElement("h3");
    title.className = "skipped-title";
    title.textContent = `Pominięte w sumie (${skipped.length})`;
    host.append(title, listOf(skipped, counted.length, shown));
}

function listOf(rows, offset, shown) {
    const ul = document.createElement("ul");
    ul.className = "device-items";
    ul.setAttribute("role", "list");
    rows.forEach(({ device, stats }, i) => ul.append(item(device, stats, offset + i, shown)));
    return ul;
}

const finRow = (label, kwh, cost, total) => `
    <div class="fin-row${total ? " total" : ""}">
        <span class="fin-label">${escapeHtml(label)}</span>
        <span class="fin-val">${escapeHtml(formatKwh(kwh))}</span>
        <span class="fin-val fin-price">${escapeHtml(formatMoney(cost))}</span>
    </div>`;

function item(d, s, idx, shown) {
    const name = escapeHtml(d.name),
        id = escapeHtml(d.id),
        count = d.schedule.length,
        share = !d.off && shown.total > 0 ? (100 * s.monthCost) / shown.total : null;
    const li = document.createElement("li");
    li.className = `device-item${d.off ? " is-off" : ""}`;
    li.innerHTML = `
        <div class="dev-info">
            <h3 class="dev-name">${name}</h3>
            <p class="dev-meta">${escapeHtml(usageText(d))} × ${escapeHtml(formatInteger(d.qty))} szt., ${count} ${plural(count, HOURS)}</p>
            <ul class="dev-schedule-list" role="list">
                ${d.schedule.map((x) => `<li class="sch-item">${escapeHtml(scheduleLine(x))}</li>`).join("")}
            </ul>
        </div>
        <div class="dev-financials">
            <p class="fin-header">${shown.header}</p>
            ${d.qty > 1 ? finRow("1 szt.:", s.monthKw / d.qty, s.monthCost / d.qty, false) : ""}
            ${finRow(d.qty > 1 ? `Razem (${formatInteger(d.qty)}):` : "1 szt.:", s.monthKw, s.monthCost, true)}
            ${share === null ? "" : `<div class="share"><span class="share-track" aria-hidden="true"><span class="share-bar"></span></span><span class="share-text">${escapeHtml(formatPercent(share))} rachunku</span></div>`}
        </div>
        <div class="dev-actions non-printable">
            <button type="button" class="btn btn-sm btn-secondary edit-btn" data-focus-key="dev-edit:${id}" aria-label="Edytuj: ${name}">Edytuj</button>
            <span class="dev-more" id="dev-more-${id}">
                <button type="button" class="btn btn-sm btn-secondary copy-btn" data-focus-key="dev-copy:${id}" aria-label="Kopiuj: ${name}">Kopiuj</button>
                <button type="button" class="btn btn-sm btn-secondary off-btn" data-focus-key="dev-off:${id}" aria-label="${d.off ? "Licz znowu" : "Pomiń w sumie"}: ${name}">${d.off ? "Licz znowu" : "Pomiń"}</button>
            </span>
            <button type="button" class="btn btn-sm btn-secondary more-btn" data-focus-key="dev-menu:${id}" aria-expanded="false" aria-controls="dev-more-${id}" aria-label="Więcej: ${name}">Więcej</button>
            <button type="button" class="btn btn-sm btn-danger del-btn" data-focus-key="dev-del:${id}" aria-label="Usuń: ${name}">Usuń</button>
        </div>`;
    const bar = li.querySelector(".share-bar");
    if (bar) bar.style.width = `${share}%`;
    li.querySelector(".edit-btn").addEventListener("click", () => openDeviceDialog(d));
    li.querySelector(".copy-btn").addEventListener("click", () => copyDevice(d));
    li.querySelector(".off-btn").addEventListener("click", () => toggleOff(d));
    li.querySelector(".del-btn").addEventListener("click", () => askDelete(d, idx));
    li.querySelector(".more-btn").addEventListener("click", (e) => {
        const open = li.classList.toggle("more-open");
        e.currentTarget.setAttribute("aria-expanded", String(open));
    });
    return li;
}

function line(id, text) {
    byId(id).textContent = text;
    byId(id).classList.toggle("hidden", !text);
}

export function renderSummary(totals, devices) {
    for (const [name, prefix] of [
        ["daily", "day"],
        ["monthly", "month"],
        ["yearly", "year"],
    ]) {
        byId(`${name}-cost`).textContent = formatMoney(totals[`${prefix}Cost`]);
        byId(`${name}-kwh`).textContent = formatKwh(totals[`${prefix}Kw`]);
    }
    for (const [name, prefix] of [
        ["monthly", "month"],
        ["yearly", "year"],
    ])
        line(`${name}-fees`, totals.fees[prefix] ? `z opłatami stałymi: ${formatMoney(totals[`${prefix}Cost`] + totals.fees[prefix])}` : "");
    const off = totals.devices.filter((s, i) => devices[i].off),
        cost = off.reduce((sum, s) => sum + s.monthCost, 0);
    line("skipped-line", off.length ? `Suma bez ${off.length} ${plural(off.length, SKIPPED)} na liście (${formatMoney(cost)}).` : "");
}
