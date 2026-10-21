import {
    TariffState,
    DeviceState,
    PeriodState,
    KEYS,
    repairStoredData,
    onDataProblem,
    onStale,
    ensureFresh,
    markSeen,
    commit,
} from "./state.js";
import { initStorage, onStorageProblem, isPersistent } from "./storage.js";
import {
    renderDeviceList,
    renderSummary,
    setupModalHandlers,
    openTariffModal,
    validateDeviceForm,
    collectDeviceForm,
    tariffDialogValues,
    showTariffError,
    showDeviceError,
    closeAllModals,
} from "./ui.js";
import { computeTotals } from "./calculator.js";
import { initQuickSlots, renderSlotBar, syncActiveSlot } from "./slots.js";
import { defaultTariff, normalizeImport, checkTariffBlock, checkDeviceForm, checkRange, LIMITS, TARIFF_TYPES, RuleError } from "./rules.js";
import { formatMoney, formatKwh, formatDatePl, describeRangeDuration, escapeHtml, MONTHS_PL } from "./format.js";
import { notify } from "./notice.js";

const $ = (id) => document.getElementById(id);
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const STORAGE_BLOCKED =
    "Pamięć przeglądarki jest niedostępna (np. zablokowane dane witryn). Kalkulator działa, ale zmiany znikną po zamknięciu karty.";
const STORAGE_FULL =
    "Nie udało się zapisać zmian w pamięci przeglądarki (brak miejsca lub tryb prywatny). Kalkulator działa dalej, ale zmiany znikną po zamknięciu karty — zachowaj je przez „Eksport JSON”.";

// ---------------------------------------------------------------------------------------------
// Start: every control is wired before any stored data is read, so a broken value can never
// leave dead buttons (including "Przywróć Domyślne"). Then the data is checked and drawn once.
// ---------------------------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", start);

function start() {
    onStorageProblem((kind) => notify(kind === "unavailable" ? STORAGE_BLOCKED : STORAGE_FULL, { kind: "error" }));
    onDataProblem((list) => notify("Część danych zapisanych w innej karcie była nieprawidłowa i została pominięta:", { items: list }));
    onStale(() => refreshFromStorage(true));
    initStorage();
    wireControls();
    try {
        const repaired = repairStoredData();
        if (repaired.length)
            notify("Część zapisanych danych (np. z wcześniejszej wersji kalkulatora) wymagała poprawek:", {
                items: repaired,
                footer: isPersistent() ? `Kopię pierwotnych danych zachowano w pamięci przeglądarki (klucz ${KEYS.backup}).` : "",
            });
        if (!TariffState.isConfigured()) firstRun();
        renderAll();
    } catch (e) {
        console.error(e);
        notify("Nie udało się wyświetlić zapisanych danych. Użyj „Przywróć Domyślne”, aby zacząć od nowa.", { kind: "error" });
    }
    window.addEventListener("storage", onStorageEvent);
}

function firstRun() {
    const t = defaultTariff();
    TariffState.save(t);
    openTariffModal(t);
    document.querySelector(".modal-backdrop").style.pointerEvents = "none";
}

function wireControls() {
    setupModalHandlers();
    initQuickSlots();
    setupDateModal();
    document.addEventListener("kwh-update", () => updateDashboard());
    $("save-tariff-btn").addEventListener("click", saveTariff);
    $("save-device-btn").addEventListener("click", saveDevice);
    $("reset-all-btn").addEventListener("click", () => {
        $("modal-container").classList.remove("hidden");
        $("reset-modal").classList.remove("hidden");
    });
    $("cancel-reset-btn").addEventListener("click", () => closeAllModals());
    $("confirm-reset-btn").addEventListener("click", resetAll);
    $("edit-tariff-btn").addEventListener("click", () => openTariffModal(TariffState.get() || defaultTariff()));
    $("print-btn").addEventListener("click", () => window.print());
    $("export-btn").addEventListener("click", exportConfig);
    $("import-btn-trigger").addEventListener("click", () => $("import-file").click());
    $("import-file").addEventListener("change", importFile);
}

// Another tab changed the data: close dialogs filled with the old data and draw the new state.
function onStorageEvent(e) {
    if (!isPersistent() || (e.key !== null && !String(e.key).startsWith("kwh_"))) return;
    refreshFromStorage(false);
}

function refreshFromStorage(refused) {
    const hadDialog = closeAllModals();
    renderAll({ sync: false });
    if (refused) notify("Dane zmieniono w innej karcie. Widok odświeżono — wprowadź zmianę jeszcze raz.");
    else if (hadDialog) notify("Dane zmieniono w innej karcie — otwarte okno zamknięto, a widok odświeżono.");
}

function renderAll({ sync = true } = {}) {
    updateDashboard({ sync });
    renderSlotBar();
    markSeen();
}

// ---------------------------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------------------------
let currentDateContext = null;

export function updateDashboard({ sync = true } = {}) {
    currentDateContext = PeriodState.get();
    const devices = DeviceState.getAll(),
        totals = computeTotals(TariffState.get(), devices, currentDateContext);
    renderDeviceList(devices, totals.devices, currentDateContext);
    renderSummary(totals);
    renderPeriodLabels(totals);
    if (sync) syncActiveSlot();
    markSeen();
}

function renderPeriodLabels(totals) {
    const ctx = currentDateContext,
        isRange = !!ctx && ctx.type === "range";
    $("period-mode-label").textContent = isRange ? "Okres" : "Miesięcznie";
    const avg = $("period-avg");
    if (isRange) {
        // the average month of a custom range is a 30-day month, like the standard period
        avg.innerHTML = `${escapeHtml(describeRangeDuration(ctx.from, ctx.to))} • śr. miesięcznie (30 dni): <strong class="nowrap">${escapeHtml(formatMoney(30 * totals.dayCost))}</strong> <span class="nowrap">(${escapeHtml(formatKwh(30 * totals.dayKw))})</span>`;
        avg.classList.remove("hidden");
    } else avg.classList.add("hidden");
    $("current-period-label").textContent = isRange
        ? `(${formatDatePl(ctx.from)} – ${formatDatePl(ctx.to)})`
        : ctx
          ? `(${MONTHS_PL[ctx.month]} ${ctx.year})`
          : "(30 dni)";
    const year = $("year-label");
    if (year) year.textContent = `(${totals.year})`;
}

// ---------------------------------------------------------------------------------------------
// Tariff and device dialogs
// ---------------------------------------------------------------------------------------------
function saveTariff() {
    if (!ensureFresh()) return;
    const { type, blocks } = tariffDialogValues();
    const active = checkTariffBlock(type, blocks[type] || {});
    if (active.message) return void showTariffError(active.message, active.day);
    // the other types keep their values (typed in this dialog or saved before) when they are valid
    const saved = TariffState.get() || {},
        tariff = { type, ...active.block };
    for (const t of TARIFF_TYPES) {
        if (t === type) continue;
        const typed = blocks[t] ? checkTariffBlock(t, blocks[t]) : null;
        const keep = typed && typed.block ? typed : checkTariffBlock(t, saved);
        if (keep.block) Object.assign(tariff, keep.block);
    }
    try {
        TariffState.save(tariff);
    } catch (e) {
        return void showTariffError(e instanceof RuleError ? e.message : "Nie udało się zapisać taryfy.", e.day);
    }
    closeAllModals();
    document.querySelector(".modal-backdrop").style.pointerEvents = "auto";
    updateDashboard();
}

function newDeviceId(list) {
    let id = Date.now();
    while (list.some((d) => d.id === String(id))) id++;
    return String(id);
}

function saveDevice() {
    if (!validateDeviceForm()) return;
    if (!ensureFresh()) return;
    const { device } = checkDeviceForm(collectDeviceForm());
    if (!device) return;
    const list = DeviceState.getAll(),
        editId = $("save-device-btn").dataset.editId;
    if (!list.some((d) => d.id === editId) && list.length >= LIMITS.devicesMax)
        return void showDeviceError(`Można dodać najwyżej ${LIMITS.devicesMax} urządzeń.`);
    try {
        DeviceState.save({ id: editId || newDeviceId(list), ...device });
    } catch (e) {
        return void showDeviceError(e instanceof RuleError ? e.message : "Nie udało się zapisać urządzenia.");
    }
    closeAllModals();
    updateDashboard();
}

// ---------------------------------------------------------------------------------------------
// Period dialog: a month of LIMITS.yearMin..yearMax, a custom range in those years, or 30 days.
// ---------------------------------------------------------------------------------------------
const clampYear = (y) => Math.min(LIMITS.yearMax, Math.max(LIMITS.yearMin, y));

function setupDateModal() {
    const trigger = $("date-trigger-btn"),
        modal = $("date-modal"),
        container = $("modal-container"),
        rangeFrom = $("range-from"),
        rangeTo = $("range-to"),
        rangeError = $("range-error");
    if (modal.parentNode !== container) container.appendChild(modal);
    let year = clampYear(new Date().getFullYear());

    function renderCalendar() {
        const view = $("calendar-view"),
            ctx = currentDateContext;
        let html = `
            <div class="year-selector">
                <button class="year-btn" id="prev-year" ${year <= LIMITS.yearMin ? "disabled" : ""}>❮</button>
                <div id="cal-year-display">${year}</div>
                <button class="year-btn" id="next-year" ${year >= LIMITS.yearMax ? "disabled" : ""}>❯</button>
            </div>
            <div class="month-grid">`;
        MONTHS_PL.forEach((name, m) => {
            const selected = ctx && ctx.year === year && ctx.month === m;
            html += `<div class="month-btn ${selected ? "selected" : ""}" data-m="${m}">${name}</div>`;
        });
        view.innerHTML = html + "</div>";
        view.querySelector("#prev-year").onclick = () => {
            year = clampYear(year - 1);
            renderCalendar();
        };
        view.querySelector("#next-year").onclick = () => {
            year = clampYear(year + 1);
            renderCalendar();
        };
        view.querySelectorAll(".month-btn").forEach((b) => {
            b.onclick = () => choose({ year, month: Number(b.dataset.m) });
        });
    }
    function close() {
        container.classList.add("hidden");
        modal.classList.add("hidden");
    }
    function showRangeError(msg, fields = { from: false, to: false }) {
        rangeFrom.classList.toggle("input-error", !!fields.from);
        rangeTo.classList.toggle("input-error", !!fields.to);
        rangeError.textContent = msg;
        rangeError.classList.toggle("hidden", !msg);
    }
    function choose(period) {
        if (!ensureFresh()) return;
        try {
            PeriodState.set(period);
        } catch (e) {
            return void showRangeError(e.message);
        }
        close();
        updateDashboard();
    }
    $("apply-range-btn").onclick = () => {
        const r = checkRange(rangeFrom.value, rangeTo.value);
        if (r.error) return void showRangeError(r.error.charAt(0).toUpperCase() + r.error.slice(1) + ".", r.fields);
        showRangeError("");
        choose(r.period);
    };
    trigger.onclick = () => {
        const ctx = currentDateContext;
        container.classList.remove("hidden");
        modal.classList.remove("hidden");
        showRangeError("");
        if (ctx && ctx.type === "range") {
            year = Number(ctx.from.slice(0, 4));
            rangeFrom.value = ctx.from;
            rangeTo.value = ctx.to;
        } else year = ctx ? ctx.year : clampYear(new Date().getFullYear());
        renderCalendar();
    };
    $("date-modal-close").onclick = close;
    $("set-standard-btn").onclick = () => choose(null);
    container.addEventListener("mousedown", (e) => {
        if (e.target === container && !modal.classList.contains("hidden")) close();
    });
}

// ---------------------------------------------------------------------------------------------
// Export / import / reset
// ---------------------------------------------------------------------------------------------
function localDate() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function exportConfig() {
    const data = { tariff: TariffState.get(), devices: DeviceState.getAll(), period: PeriodState.get() },
        url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })),
        a = document.createElement("a");
    a.href = url;
    a.download = `kwh-config-${localDate()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

// The result of an import is one notice at the top of the page (a new import replaces it).
const importFailed = (msg, items = []) => notify(`Błąd importu: ${msg} Nic nie zmieniono.`, { kind: "error", items, id: "import" });

function importFile(ev) {
    const input = ev.target,
        file = input.files && input.files[0];
    if (!file) return;
    input.value = ""; // so that choosing the same file again (e.g. after fixing it) fires "change"
    if (typeof file.size === "number" && file.size > MAX_IMPORT_BYTES) return void importFailed("plik jest za duży (najwyżej 5 MB).");
    const reader = new FileReader();
    reader.onload = () => importConfig(String(reader.result ?? ""));
    reader.onerror = () => importFailed("nie udało się odczytać pliku.");
    reader.readAsText(file);
}

// The file is read like stored data (js/rules.js): broken parts are repaired or left out and
// listed; what is usable is written in one step. A missing or unusable part leaves the current
// one in place. Only a file that is not a calculator export, or has nothing usable, is refused.
function importConfig(text) {
    let data, r;
    try {
        data = JSON.parse(text);
    } catch {
        return void importFailed("to nie jest poprawny plik JSON.");
    }
    try {
        r = normalizeImport(data);
    } catch (e) {
        return void importFailed(e instanceof RuleError ? e.message : "nieprawidłowy plik.", (e && e.problems) || []);
    }
    const entries = [];
    if (r.tariff) entries.push([KEYS.tariff, JSON.stringify(r.tariff)]);
    if (r.devices) entries.push([KEYS.devices, JSON.stringify(r.devices)]);
    if (r.hasPeriod) entries.push([KEYS.period, r.period ? JSON.stringify(r.period) : null]);
    entries.push([KEYS.active, null]); // the file does not overwrite a saved profile
    const saved = commit(entries);
    closeAllModals();
    renderAll();
    const items = [...r.problems, ...r.notes];
    let head = saved
        ? "Zaimportowano pomyślnie!"
        : "Zaimportowano, ale nie udało się zapisać danych w pamięci przeglądarki — znikną po zamknięciu karty (zachowaj plik).";
    if (!r.tariff) head += " Taryfa bez zmian.";
    if (!r.devices) head += " Urządzenia bez zmian.";
    if (items.length) head += " Część danych z pliku wymagała poprawek:";
    notify(head, { kind: items.length || !saved ? "warn" : "info", items, id: "import" });
}

// Removes only this calculator's working data (tariff, devices, period, active profile); saved
// profiles stay, and so does everything other pages keep on the same origin.
function resetAll() {
    commit([
        [KEYS.tariff, JSON.stringify(defaultTariff())],
        [KEYS.devices, null],
        [KEYS.period, null],
        [KEYS.active, null],
    ]);
    closeAllModals();
    renderAll();
}
