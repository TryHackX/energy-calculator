import { TariffState, DeviceState, PeriodState, SlotState, KEYS, repairStoredData, onDataProblem, onStale, markSeen, commit } from "./state.js";
import { initStorage, onStorageProblem, isPersistent } from "./storage.js";
import { setupTariffDialog, openTariffDialog, validateTariffForm, onTariffInput } from "./tariff-dialog.js";
import { setupDeviceDialog, validateDeviceForm } from "./device-dialog.js";
import { setupDeviceList, renderDeviceList, renderSummary } from "./device-list.js";
import { setupPeriodDialog } from "./period-dialog.js";
import { setupTransfer, openLink } from "./transfer.js";
import { setupCompare } from "./compare.js";
import { setupValidation } from "./validation.js";
import { setupInstall } from "./install.js";
import { describeTariff } from "./tariff-text.js";
import { openDialog, closeDialog, setupDialogs } from "./dialog.js";
import { computeTotals } from "./calculator.js";
import { initQuickSlots, renderSlotBar, syncActiveSlot } from "./slots.js";
import { defaultTariff, TARIFF_DEFAULTS } from "./rules.js";
import { formatMoney, formatKwh, formatDatePl, describeRangeDuration, escapeHtml, MONTHS_PL } from "./format.js";
import { byId } from "./dom.js";
import { notify } from "./notice.js";
import { VERSION } from "./version.js";

const STORAGE_BLOCKED =
    "Pamięć przeglądarki jest niedostępna (np. zablokowane dane witryn). Kalkulator działa, ale zmiany znikną po zamknięciu karty.";
const STORAGE_FULL =
    "Nie udało się zapisać zmian w pamięci przeglądarki (brak miejsca lub tryb prywatny). Kalkulator działa dalej, ale zmiany znikną po zamknięciu karty — zapisz je do pliku przyciskiem „Eksport”.";

document.addEventListener("DOMContentLoaded", start);

function start() {
    onStorageProblem((kind) => notify(kind === "unavailable" ? STORAGE_BLOCKED : STORAGE_FULL, { kind: "error" }));
    onDataProblem((list) => notify("Część danych zapisanych w innej karcie była nieprawidłowa i została pominięta:", { items: list }));
    onStale(() => refreshFromStorage(true));
    initStorage();
    document.querySelectorAll("[data-default-price]").forEach((el) => (el.textContent = formatMoney(TARIFF_DEFAULTS.price)));
    wireControls();
    try {
        const { messages, backedUp } = repairStoredData();
        if (messages.length)
            notify("Część zapisanych danych (np. z wcześniejszej wersji kalkulatora) wymagała poprawek:", {
                items: messages,
                footer:
                    backedUp === null
                        ? ""
                        : backedUp
                          ? `Kopię pierwotnych danych zachowano w pamięci przeglądarki (klucz ${KEYS.backup}).`
                          : "Kopii pierwotnych danych nie udało się zachować (brak miejsca w pamięci przeglądarki).",
            });
        if (!TariffState.isConfigured()) firstRun();
        renderAll();
    } catch (e) {
        console.error(e);
        notify("Nie udało się wyświetlić zapisanych danych. Odśwież stronę (Ctrl+F5). Jeśli to nie pomoże, zrób „Eksport”, a dopiero potem „Przywróć domyślne”.", { kind: "error" });
    }
    window.addEventListener("storage", onStorageEvent);
    byId("app-version").textContent = VERSION;
    byId("boot-note").remove();
    openLink();
    setupInstall();
}

function firstRun() {
    const t = defaultTariff();
    TariffState.save(t);
    openTariffDialog(t, { firstRun: true });
}

function wireControls() {
    setupDialogs();
    setupValidation([
        { id: "device-modal", revalidate: () => validateDeviceForm() },
        { id: "tariff-modal", revalidate: validateTariffForm, oninput: onTariffInput },
    ]);
    setupTariffDialog();
    setupDeviceDialog();
    setupDeviceList();
    setupPeriodDialog();
    setupTransfer(renderAll);
    setupCompare();
    initQuickSlots();
    document.addEventListener("kwh-update", () => updateDashboard());
    byId("reset-all-btn").addEventListener("click", () => openDialog("reset-modal", { initial: "#cancel-reset-btn" }));
    byId("cancel-reset-btn").addEventListener("click", () => closeDialog());
    byId("confirm-reset-btn").addEventListener("click", resetAll);
    byId("print-btn").addEventListener("click", () => window.print());
    window.addEventListener("beforeprint", () => byId("print-date").replaceChildren(printDate()));
}

function onStorageEvent(e) {
    if (!isPersistent() || e.key === KEYS.view || (e.key !== null && !String(e.key).startsWith("kwh_"))) return;
    refreshFromStorage(false);
}

function refreshFromStorage(refused) {
    const hadDialog = closeDialog(),
        wiped = !TariffState.isConfigured();
    if (wiped) TariffState.save(defaultTariff());
    renderAll({ sync: false });
    if (wiped) return void notify("Zapisane dane kalkulatora wyczyszczono w innej karcie. Obowiązuje taryfa domyślna.");
    if (refused) notify("Dane zmieniono w innej karcie. Widok odświeżono — wprowadź zmianę jeszcze raz.");
    else if (hadDialog) notify("Dane zmieniono w innej karcie — otwarte okno zamknięto, a widok odświeżono.");
}

function renderAll({ sync = true } = {}) {
    updateDashboard({ sync });
    renderSlotBar();
    markSeen();
}

function updateDashboard({ sync = true } = {}) {
    const period = PeriodState.get(),
        tariff = TariffState.get(),
        devices = DeviceState.getAll(),
        totals = computeTotals(tariff, devices, period);
    renderDeviceList(devices, totals, period);
    renderSummary(totals, devices);
    renderPeriodLabels(totals, period);
    if (sync) syncActiveSlot();
    renderTariffInfo(tariff);
    renderPrintInfo(totals, period);
    markSeen();
}

function renderTariffInfo(tariff) {
    const d = describeTariff(tariff);
    byId("tariff-line").textContent = d.short;
    byId("print-tariff").replaceChildren(
        ...d.lines.map((line) => {
            const el = document.createElement("span");
            el.className = "print-line";
            el.textContent = line;
            return el;
        }),
    );
}

const printDate = () => new Date().toLocaleString("pl-PL", { dateStyle: "long", timeStyle: "short" });

function renderPrintInfo(totals, period) {
    byId("print-date").textContent = printDate();
    const idx = SlotState.getActive(),
        slot = idx === null ? null : SlotState.getAll()[idx];
    byId("print-profile").textContent = slot ? `${slot.name} (slot ${idx + 1})` : "bez zapisanego profilu (bieżące wyliczenie)";
    byId("print-period").textContent = !period
        ? "standardowe 30 dni"
        : period.type === "range"
          ? `${formatDatePl(period.from)} – ${formatDatePl(period.to)} (${describeRangeDuration(period.from, period.to)})`
          : `${MONTHS_PL[period.month]} ${period.year} (${totals.days} dni)`;
}

function renderPeriodLabels(totals, period) {
    const isRange = !!period && period.type === "range",
        avg = byId("period-avg");
    byId("period-mode-label").textContent = isRange ? "Okres" : "Miesięcznie";
    avg.classList.toggle("hidden", !isRange);
    if (isRange)
        avg.innerHTML = `${escapeHtml(describeRangeDuration(period.from, period.to))} • śr. miesięcznie (30 dni): <strong class="nowrap">${escapeHtml(formatMoney(30 * totals.dayCost))}</strong> <span class="nowrap">(${escapeHtml(formatKwh(30 * totals.dayKw))})</span>`;
    byId("current-period-label").textContent = !period
        ? "(30 dni)"
        : isRange
          ? `(${formatDatePl(period.from)} – ${formatDatePl(period.to)})`
          : `(${MONTHS_PL[period.month]} ${period.year})`;
    byId("year-label").textContent = `(${totals.year})`;
}

function resetAll() {
    commit([
        [KEYS.tariff, JSON.stringify(defaultTariff())],
        [KEYS.devices, null],
        [KEYS.period, null],
        [KEYS.active, null],
    ]);
    closeDialog();
    renderAll();
}
