import { TARIFF_TYPES, checkTariffBlock, defaultTariff } from "./rules.js";
import { TariffState, DeviceState, PeriodState, SlotState, ensureFresh } from "./state.js";
import { computeTotals } from "./calculator.js";
import { formatMoney, escapeHtml } from "./format.js";
import { describeTariff } from "./tariff-text.js";
import { openDialog, closeDialog } from "./dialog.js";
import { byId, isElement } from "./dom.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const activeBlock = (t) => checkTariffBlock(t.type, t).block;
const isExample = (t) => same(activeBlock(t), activeBlock({ ...defaultTariff(), type: t.type }));

function candidates() {
    const mine = TariffState.get() || defaultTariff();
    const list = [{ name: "Twoja taryfa", tariff: mine }];
    const add = (name, tariff) => {
        if (!list.some((x) => x.tariff.type === tariff.type && same(activeBlock(x.tariff), activeBlock(tariff)) && x.tariff.fees === tariff.fees)) list.push({ name, tariff });
    };
    TARIFF_TYPES.forEach((type) => type !== mine.type && checkTariffBlock(type, mine).block && add("Wpisana w oknie „Taryfa”", { ...mine, type }));
    SlotState.getAll().forEach((slot) => slot && slot.tariff && add(`Profil „${slot.name}”`, slot.tariff));
    return list;
}

let shown = [];

export function setupCompare() {
    byId("compare-btn").addEventListener("click", openCompare);
    byId("compare-close-btn").addEventListener("click", () => closeDialog());
    byId("compare-list").addEventListener("click", (e) => {
        const b = isElement(e.target) && e.target.closest("[data-index]");
        if (!b || !ensureFresh()) return;
        TariffState.save(shown[Number(b.dataset.index)].tariff);
        closeDialog();
        document.dispatchEvent(new CustomEvent("kwh-update"));
    });
}

function difference(value) {
    if (Math.abs(value) < 0.005) return "tyle samo";
    return `${value > 0 ? "drożej" : "taniej"} o ${formatMoney(Math.abs(value))} rocznie`;
}

function openCompare() {
    const devices = DeviceState.getAll(),
        period = PeriodState.get();
    shown = candidates().map(({ name, tariff }) => {
        const t = computeTotals(tariff, devices, period);
        return { name, tariff, month: t.monthCost + t.fees.month, year: t.yearCost + t.fees.year };
    });
    const best = Math.min(...shown.map((x) => x.year)),
        label = period && period.type === "range" ? "Okres" : "Miesiąc";
    byId("compare-empty").classList.toggle("hidden", devices.length > 0 && shown.length > 1);
    byId("compare-empty").textContent = devices.length
        ? "Nie ma jeszcze z czym porównać. W oknie „Taryfa” wpisz ceny drugiego rodzaju taryfy i zapisz albo zapisz drugą taryfę w innym profilu."
        : "Dodaj najpierw urządzenia: porównanie liczy ich koszt w każdej taryfie.";
    byId("compare-list").innerHTML = shown
        .map(
            (x, i) => `
        <li class="compare-item${x.year - best < 0.005 && shown.length > 1 ? " best" : ""}">
            <h3>${escapeHtml(x.name)}${i ? "" : ' <span class="tag">teraz</span>'}${x.year - best < 0.005 && shown.length > 1 ? ' <span class="tag tag-best">najtaniej</span>' : ""}</h3>
            <p class="compare-desc">${escapeHtml(describeTariff(x.tariff).short)}</p>
            ${isExample(x.tariff) ? '<p class="compare-example">Ceny przykładowe, a nie Twoje. Wpisz własne, zanim porównasz.</p>' : ""}
            <dl class="compare-sums">
                <div><dt>${label}</dt> <dd>${escapeHtml(formatMoney(x.month))}</dd></div>
                <div><dt>Rok</dt> <dd>${escapeHtml(formatMoney(x.year))}</dd></div>
            </dl>
            ${i ? `<p class="compare-diff">${escapeHtml(difference(x.year - shown[0].year))}</p><button type="button" class="btn btn-sm btn-secondary" data-index="${i}">Licz według tej taryfy</button>` : ""}
        </li>`,
        )
        .join("");
    openDialog("compare-modal", { initial: "#compare-close-btn" });
}
