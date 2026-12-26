import { DAYS, LIMITS } from "./rules.js";
import { decimalText, escapeHtml } from "./format.js";
import { byId } from "./dom.js";
import { markChanged } from "./dialog.js";
import { rowsOf, validateList } from "./validation.js";

export const DAY_NAMES = {
    pon: "Poniedziałek",
    wt: "Wtorek",
    śr: "Środa",
    czw: "Czwartek",
    pt: "Piątek",
    sob: "Sobota",
    nd: "Niedziela",
};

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
export function addZoneRow(listId, zone = null) {
    const list = byId(listId);
    if (!list || rowsOf(list).length >= LIMITS.zonesMax) return null;
    const first = rowsOf(list).length === 0;
    const v = zone || { from: first ? "00:00" : "", to: first ? "00:00" : "", price: "" };
    const err = `zone-err-${++zoneSeq}`;
    const row = document.createElement("div");
    row.className = "zone-row";
    row.innerHTML = `
        <div class="row-fields">
            <input type="time" class="z-from" value="${escapeHtml(v.from)}" aria-describedby="${err}">
            <span class="row-dash" aria-hidden="true">–</span>
            <input type="time" class="z-to" value="${escapeHtml(v.to)}" aria-describedby="${err}">
            <span class="price-field">
                <input type="text" inputmode="decimal" autocomplete="off" class="z-price" value="${escapeHtml(decimalText(v.price))}" placeholder="cena" aria-describedby="${err}">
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

export function removeRow(row, revalidate) {
    const list = row.parentElement,
        i = rowsOf(list).indexOf(row),
        hadFocus = row.contains(document.activeElement);
    row.remove();
    markChanged();
    list.dataset.shown = "1";
    if (list.id === "zones-list-bulk") list.dataset.pending = rowsOf(list).length ? "1" : "";
    renumberRows(list);
    revalidate();
    if (!hadFocus) return;
    const rest = rowsOf(list),
        next = rest[i] || rest[i - 1],
        add = list.id === "schedule-list" ? byId("add-schedule-btn") : document.querySelector(`[data-zone-list="${list.id}"]`);
    (next ? next.querySelector(".row-del") : add).focus();
}

let rowSeq = 0;
export function addScheduleRow(s = null) {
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
