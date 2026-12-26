import {
    DAYS,
    LIMITS,
    MSG,
    TARIFF_TYPES,
    TARIFF_DEFAULTS,
    RuleError,
    defaultTariff,
    zoneProblems,
    checkPrice,
    checkFees,
    checkTariffBlock,
    parseDecimal,
    sentence,
} from "./rules.js";
import { TariffState, ensureFresh } from "./state.js";
import { formatNumber, decimalText, escapeHtml } from "./format.js";
import { openDialog, closeDialog, markChanged } from "./dialog.js";
import { byId, isElement, warnIcon, putMessage, pressOne } from "./dom.js";
import { rowsOf, readZoneRow, validateList, fieldMessage, quietly, resetHost, revealAll, focusFirstInvalid } from "./validation.js";
import { DAY_NAMES, addZoneRow, removeRow } from "./rows.js";
import { ZONE_PRESETS } from "./presets.js";
import { notify } from "./notice.js";

const ADD = '<span aria-hidden="true">+</span>';
const ZONES_LEGEND = `Strefy czasowe (maks. ${LIMITS.zonesMax})`;
const typeButtons = () => Array.from(document.querySelectorAll(".tariff-opt[data-type]"));

let dialog = { saved: null, drafts: {}, type: "fixed" };

export function setupTariffDialog() {
    typeButtons().forEach((b) => b.addEventListener("click", () => switchType(b.dataset.type)));
    byId("cancel-tariff-btn").addEventListener("click", () => closeDialog());
    byId("save-tariff-btn").addEventListener("click", saveTariff);
    byId("edit-tariff-btn").addEventListener("click", () => openTariffDialog(TariffState.get() || defaultTariff()));
    const area = byId("tariff-config-area");
    area.addEventListener("click", onAreaClick);
    area.addEventListener("keydown", onDayTabKey);
}

export function openTariffDialog(saved, { firstRun = false } = {}) {
    dialog = { saved, drafts: {}, type: saved.type };
    const dlg = byId("tariff-modal");
    byId("tariff-first-run").classList.toggle("hidden", !firstRun);
    dlg.setAttribute("aria-describedby", firstRun ? "tariff-modal-desc tariff-first-run" : "tariff-modal-desc");
    byId("cancel-tariff-btn").textContent = firstRun ? "Zostaw domyślną" : "Anuluj";
    resetHost(byId("tariff-fees"));
    byId("tariff-fees").value = saved.fees ? decimalText(saved.fees) : "";
    showType(saved.type);
    openDialog("tariff-modal", {
        initial: () => typeButtons().find((b) => b.dataset.type === dialog.type),
        returnTo: () => byId("edit-tariff-btn"),
        guard: true,
    });
}

function valuesFor(type) {
    if (dialog.drafts[type]) return dialog.drafts[type];
    const { saved } = dialog,
        base = defaultTariff();
    if (type === "fixed") return { price: saved.price ?? base.price };
    if (type === "variable") return { zones: saved.zones || base.zones };
    return { days: saved.days || base.days, holidays: saved.holidays === true };
}

const readZones = (listId) => rowsOf(byId(listId)).map(readZoneRow);

function readBlock(type) {
    if (type === "fixed") return { price: byId("fixed-price").value };
    if (type === "variable") return { zones: readZones("zones-list") };
    return {
        days: Object.fromEntries(DAYS.map((d) => [d, readZones(`zones-list-${d}`)])),
        bulk: readBulk(),
        holidays: byId("tariff-holidays").checked,
    };
}

const isBlankZone = (z) => z.price === "" && [z.from, z.to].every((t) => t === "" || t === "00:00");
const tickedBulkDays = () => Array.from(document.querySelectorAll(".bulk-day-check:checked")).map((c) => c.value);

function readBulk() {
    const zones = readZones("zones-list-bulk");
    return { zones, days: tickedBulkDays(), pending: byId("zones-list-bulk").dataset.pending === "1" && !zones.every(isBlankZone) };
}

function switchType(type) {
    if (type === dialog.type) return;
    dialog.drafts[dialog.type] = readBlock(dialog.type);
    showType(type);
}

function showType(type) {
    dialog.type = type;
    showError("");
    pressOne(typeButtons(), (b) => b.dataset.type === type);
    drawConfig(valuesFor(type));
}

function showError(message) {
    putMessage(byId("tariff-form-error"), message);
}

function refuse(message, day = null) {
    const dlg = byId("tariff-modal");
    revealAll(dlg);
    if (day && dialog.type === "variableX") selectDayTab(day);
    quietly(validateTariffForm);
    showError(message);
    focusFirstInvalid(dlg);
}

function zoneFieldset(listId, legend, button) {
    return `
        <fieldset class="zone-fieldset">
            <legend>${legend}</legend>
            <div id="${listId}" class="zone-list"></div>
            <p class="list-error field-error hidden" id="${listId}-error"></p>
            <button type="button" class="btn btn-sm btn-secondary add-zone-btn" data-zone-list="${listId}">${ADD} ${button}</button>
        </fieldset>`;
}

const numberField = (id, label, extra = "") => `
        <div class="form-group">
            <label for="${id}">${label}</label>
            <input type="text" inputmode="decimal" autocomplete="off" id="${id}" ${extra}>
        </div>`;

const BILL = `
    <details class="helper-box" data-submit="bill-apply">
        <summary>Policz cenę z rachunku</summary>
        <div class="form-row">
            ${numberField("bill-total", "Kwota do zapłaty (zł)", 'placeholder="np. 312,40"')}
            ${numberField("bill-kwh", "Zużycie (kWh)", 'placeholder="np. 265"')}
            ${numberField("bill-months", "Za ile miesięcy", 'value="1"')}
        </div>
        <p class="hint">Kwota podzielona przez zużycie. Opłaty stałe wpisane niżej kalkulator najpierw odejmie.</p>
        <p class="field-error hidden" id="bill-error"></p>
        <p class="helper-done" id="bill-result" role="status"></p>
        <button type="button" class="btn btn-sm btn-secondary" id="bill-apply">Wpisz cenę</button>
    </details>`;

const PRESETS = `
    <details class="helper-box">
        <summary>Wstaw gotowe godziny G12 albo G12w</summary>
        <div class="form-row">
            ${numberField("preset-low", "Cena w tańszych godzinach (zł/kWh)")}
            ${numberField("preset-high", "Cena w droższych godzinach (zł/kWh)")}
        </div>
        <p class="hint">Tańsze godziny: 22:00–06:00 i 13:00–15:00, a w G12w także całe weekendy i święta. To typowy układ, Twój sprawdź na umowie.</p>
        <p class="field-error hidden" id="preset-error"></p>
        <p class="helper-done" id="preset-result" role="status"></p>
        <button type="button" class="btn btn-sm btn-secondary" data-preset="g12">Wstaw G12</button>
        <button type="button" class="btn btn-sm btn-secondary" data-preset="g12w">Wstaw G12w</button>
    </details>`;

function drawConfig(values) {
    const area = byId("tariff-config-area");
    if (dialog.type === "fixed") {
        area.innerHTML = `
            <div class="form-group">
                <label for="fixed-price">Średnia cena za kWh (zł)</label>
                <input type="text" inputmode="decimal" autocomplete="off" id="fixed-price" value="${escapeHtml(decimalText(values.price))}" placeholder="np. ${formatNumber(TARIFF_DEFAULTS.price, { min: 2 })}" aria-describedby="fixed-price-error">
                <p class="field-error hidden" id="fixed-price-error"></p>
            </div>${BILL}`;
    } else if (dialog.type === "variable") {
        area.innerHTML = PRESETS + zoneFieldset("zones-list", ZONES_LEGEND, "Dodaj strefę");
        values.zones.forEach((z) => addZoneRow("zones-list", z));
    } else drawWeek(area, values);
    validateTariffForm();
}

function drawWeek(area, values) {
    const tab = (day, label, extra = "") =>
        `<button type="button" role="tab" class="day-tab${extra}" id="day-tab-${day}" data-day="${day}" aria-controls="varx-${day}" aria-selected="false" tabindex="-1"${
            DAY_NAMES[day] ? ` title="${DAY_NAMES[day]}"` : ""
        }>${label}<span class="sr-only tab-state"></span></button>`;
    const dayPanel = (d) => `
        <section class="varx-day-group hidden" id="varx-${d}" role="tabpanel" aria-labelledby="day-tab-${d}" data-day="${d}">
            <h3 class="varx-title">${DAY_NAMES[d]}</h3>
            ${zoneFieldset(`zones-list-${d}`, ZONES_LEGEND, `Dodaj strefę (${d.toUpperCase()})`)}
        </section>`;
    const bulk = values.bulk || { zones: [null], days: DAYS, pending: false };
    const bulkDays = DAYS.map(
        (d, k) =>
            `<span class="bulk-day"><input type="checkbox" id="bulk-d-${k}" class="bulk-day-check" value="${d}"${bulk.days.includes(d) ? " checked" : ""}><label for="bulk-d-${k}">${d.toUpperCase()}</label></span>`,
    ).join("");
    area.innerHTML = `
        ${PRESETS}
        <div class="check-line">
            <input type="checkbox" id="tariff-holidays"${values.holidays ? " checked" : ""}>
            <label for="tariff-holidays">W święta licz ceny jak w niedzielę</label>
        </div>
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
                        <legend>Skopiuj do dni:</legend>
                        <div class="bulk-day-list">${bulkDays}</div>
                    </fieldset>
                    ${zoneFieldset("zones-list-bulk", `Strefy dla zaznaczonych dni (maks. ${LIMITS.zonesMax})`, "Dodaj strefę")}
                    <div class="bulk-actions">
                        <p id="bulk-msg" class="bulk-msg" role="status"></p>
                        <button type="button" id="apply-bulk-btn" class="btn btn-primary">Skopiuj do zaznaczonych dni</button>
                    </div>
                </div>
            </section>
        </div>`;
    DAYS.forEach((d) => (values.days[d] || []).forEach((z) => addZoneRow(`zones-list-${d}`, z)));
    bulk.zones.forEach((z) => addZoneRow("zones-list-bulk", z));
    byId("zones-list-bulk").dataset.pending = bulk.pending ? "1" : "";
    selectDayTab("pon");
}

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

function onAreaClick(e) {
    const t = isElement(e.target) ? e.target : null;
    if (!t) return;
    const add = t.closest(".add-zone-btn"),
        del = t.closest(".zone-del-btn"),
        tab = t.closest(".day-tab"),
        preset = t.closest("[data-preset]");
    if (add) {
        const row = addZoneRow(add.dataset.zoneList);
        if (row) row.querySelector(".z-from").focus();
    } else if (del) removeRow(del.closest(".zone-row"), validateTariffForm);
    else if (tab) selectDayTab(tab.dataset.day);
    else if (preset) insertPreset(preset.dataset.preset);
    else if (t.closest("#apply-bulk-btn")) applyBulkZones();
    else if (t.closest("#bill-apply")) applyBill();
}

function applyBill() {
    const [total, kwh, months] = ["bill-total", "bill-kwh", "bill-months"].map((id) => parseDecimal(byId(id).value)),
        fees = checkFees(byId("tariff-fees").value).value || 0,
        price = Math.round(((total - fees * months) / kwh) * 10000) / 10000;
    const problem = !(total > 0)
        ? "Wpisz kwotę z faktury."
        : !(kwh > 0)
          ? "Wpisz zużycie z faktury w kWh."
          : !(months > 0)
            ? "Wpisz, za ile miesięcy jest faktura."
            : !(price > 0) || checkPrice(price).error
              ? "Z tych liczb nie wychodzi dobra cena. Sprawdź kwotę, zużycie i opłaty stałe."
              : "";
    putMessage(byId("bill-error"), problem);
    byId("bill-result").textContent = problem ? "" : `Wpisano ${formatNumber(price, { min: 2, max: 4 })} zł za kWh${fees ? ", bez opłat stałych" : ""}. Kliknij „Zapisz”.`;
    if (problem) return;
    byId("fixed-price").value = decimalText(price);
    markChanged();
    validateTariffForm();
}

function insertPreset(name) {
    const typed = [byId("preset-low").value, byId("preset-high").value],
        [low, high] = typed.map(checkPrice);
    putMessage(byId("preset-error"), low.error || high.error ? `Wpisz obie ceny. ${sentence(MSG.price)}` : "");
    if (low.error || high.error) return;
    const { type, block, holidays } = ZONE_PRESETS[name]({ low: low.value, high: high.value });
    if (type !== dialog.type) dialog.drafts[dialog.type] = readBlock(dialog.type);
    dialog.drafts[type] = { ...block, holidays };
    showType(type);
    markChanged();
    byId("preset-low").value = typed[0];
    byId("preset-high").value = typed[1];
    const box = byId("preset-low").closest("details");
    box.open = true;
    byId("preset-result").textContent = `Wstawiono godziny ${name === "g12" ? "G12" : "G12w"}. Porównaj je z umową i kliknij „Zapisz”.`;
    box.querySelector(`[data-preset="${name}"]`).focus();
}

function settleBulkZones() {
    const panel = byId("varx-bulk");
    if (!panel || !readBulk().pending) return true;
    if (!panel.classList.contains("hidden")) return applyBulkZones();
    selectDayTab("bulk", true);
    bulkMessage("Tych stref nie skopiowano jeszcze do dni. Skopiuj je albo usuń ich wiersze i zapisz taryfę.", false);
    return false;
}

function bulkMessage(text, ok) {
    const el = byId("bulk-msg");
    el.textContent = text;
    el.classList.toggle("ok", ok);
    el.classList.toggle("error", !ok);
    if (!ok) el.scrollIntoView({ block: "nearest" });
}

function applyBulkZones() {
    const list = byId("zones-list-bulk");
    const zones = readZones("zones-list-bulk"),
        problems = zoneProblems(zones).messages;
    if (problems.length) {
        list.dataset.shown = "1";
        rowsOf(list).forEach((r) => (r.dataset.shown = "1"));
        quietly(() => validateList("zones-list-bulk"));
        bulkMessage(`Nie skopiowano: ${sentence(problems[0])} Popraw strefy albo usuń ich wiersze.`, false);
        return false;
    }
    const days = tickedBulkDays();
    if (!days.length) {
        bulkMessage("Wybierz przynajmniej jeden dzień.", false);
        return false;
    }
    days.forEach((d) => {
        byId(`zones-list-${d}`).replaceChildren();
        zones.forEach((z) => addZoneRow(`zones-list-${d}`, z));
        validateList(`zones-list-${d}`);
    });
    list.dataset.pending = "";
    markChanged();
    validateTariffForm();
    bulkMessage(`Skopiowano do dni: ${days.map((d) => d.toUpperCase()).join(", ")}. Kliknij „Zapisz”, aby zachować taryfę.`, true);
    return true;
}

export function onTariffInput(e) {
    if (!isElement(e.target)) return;
    const helper = e.target.closest(".helper-box");
    if (helper) {
        putMessage(helper.querySelector(".field-error"), "");
        helper.querySelector(".helper-done").textContent = "";
    }
    if (!e.target.closest("#varx-bulk")) return;
    bulkMessage("", true);
    if (!e.target.matches(".bulk-day-check:not(:checked)")) byId("zones-list-bulk").dataset.pending = "1";
}

export function validateTariffForm() {
    const { type } = dialog,
        fees = checkFees(byId("tariff-fees").value);
    if (type === "fixed") fieldMessage(byId("fixed-price"), checkPrice(byId("fixed-price").value).error ? sentence(MSG.price) : "");
    else if (type === "variable") validateList("zones-list");
    else [...DAYS, "bulk"].forEach((d) => validateList(`zones-list-${d}`));
    fieldMessage(byId("tariff-fees"), fees.error ? sentence(fees.error) : "");
    if (!fees.error && !checkTariffBlock(type, readBlock(type)).message) showError("");
}

function saveTariff() {
    if (!ensureFresh() || !settleBulkZones()) return;
    const { type } = dialog,
        blocks = { ...dialog.drafts, [type]: readBlock(type) },
        active = checkTariffBlock(type, blocks[type]),
        fees = checkFees(byId("tariff-fees").value);
    if (active.message) return void refuse(active.message, active.day);
    if (fees.error) return void refuse(sentence(fees.error));
    const saved = TariffState.get() || {},
        tariff = { type, ...active.block, fees: fees.value, holidays: (blocks.variableX || saved).holidays },
        dropped = [];
    for (const t of TARIFF_TYPES) {
        if (t === type) continue;
        const typed = blocks[t] ? checkTariffBlock(t, blocks[t]) : null;
        if (typed && typed.message) dropped.push(typed.message);
        if (blocks[t] && blocks[t].bulk && blocks[t].bulk.pending) dropped.push("Zakładka „Wszystkie dni”: stref nie skopiowano do dni.");
        const keep = typed && typed.block ? typed : checkTariffBlock(t, saved);
        if (keep.block) Object.assign(tariff, keep.block);
    }
    try {
        TariffState.save(tariff);
    } catch (e) {
        return void refuse(e instanceof RuleError ? e.message : "Nie udało się zapisać taryfy.", e.day);
    }
    closeDialog();
    document.dispatchEvent(new CustomEvent("kwh-update"));
    if (dropped.length) notify("Taryfę zapisano, ale bez niedokończonych stref innego rodzaju taryfy:", { items: dropped, id: "tariff" });
}
