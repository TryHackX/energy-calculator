import { PeriodState, ensureFresh } from "./state.js";
import { LIMITS, MSG, checkRange, sentence } from "./rules.js";
import { MONTHS_PL } from "./format.js";
import { openDialog, closeDialog } from "./dialog.js";
import { byId, putMessage, markInvalid } from "./dom.js";

const clampYear = (y) => Math.min(LIMITS.yearMax, Math.max(LIMITS.yearMin, y));

export function setupPeriodDialog() {
    const view = byId("calendar-view"),
        rangeFrom = byId("range-from"),
        rangeTo = byId("range-to"),
        rangeError = byId("range-error");
    let year = clampYear(new Date().getFullYear());

    view.innerHTML = `
        <div class="year-selector">
            <button type="button" class="year-btn" id="prev-year" aria-label="Poprzedni rok"><span aria-hidden="true">❮</span></button>
            <div id="cal-year-display" aria-live="polite"></div>
            <button type="button" class="year-btn" id="next-year" aria-label="Następny rok"><span aria-hidden="true">❯</span></button>
        </div>
        <div class="month-grid" role="group" aria-label="Miesiąc">
            ${MONTHS_PL.map((name, m) => `<button type="button" class="month-btn" data-m="${m}" aria-pressed="false">${name}</button>`).join("")}
        </div>`;
    const prev = byId("prev-year"),
        next = byId("next-year"),
        months = Array.from(view.querySelectorAll(".month-btn"));

    function renderCalendar() {
        const ctx = PeriodState.get();
        byId("cal-year-display").textContent = String(year);
        prev.disabled = year <= LIMITS.yearMin;
        next.disabled = year >= LIMITS.yearMax;
        months.forEach((b, m) => {
            const selected = !!ctx && ctx.type !== "range" && ctx.year === year && ctx.month === m;
            b.classList.toggle("selected", selected);
            b.setAttribute("aria-pressed", String(selected));
            b.setAttribute("aria-label", `${MONTHS_PL[m]} ${year}`);
        });
    }
    function page(delta) {
        const button = delta < 0 ? prev : next,
            had = document.activeElement === button;
        year = clampYear(year + delta);
        renderCalendar();
        if (button.disabled && (had || document.activeElement === document.body)) (delta < 0 ? next : prev).focus();
    }
    function showRangeError(msg, fields = { from: false, to: false }) {
        for (const [input, bad] of [
            [rangeFrom, fields.from],
            [rangeTo, fields.to],
        ])
            markInvalid(input, !!bad);
        putMessage(rangeError, msg);
    }
    function choose(period) {
        if (!ensureFresh()) return;
        try {
            PeriodState.set(period);
        } catch (e) {
            return void showRangeError(e.message);
        }
        closeDialog();
        document.dispatchEvent(new CustomEvent("kwh-update"));
    }
    prev.addEventListener("click", () => page(-1));
    next.addEventListener("click", () => page(1));
    months.forEach((b) => b.addEventListener("click", () => choose({ year, month: Number(b.dataset.m) })));
    byId("apply-range-btn").addEventListener("click", () => {
        const typo = { from: rangeFrom.validity.badInput, to: rangeTo.validity.badInput },
            r = typo.from || typo.to ? { error: MSG.rangeBad, fields: typo } : checkRange(rangeFrom.value, rangeTo.value);
        if (r.error) {
            showRangeError(sentence(r.error), r.fields);
            (r.fields.from || !r.fields.to ? rangeFrom : rangeTo).focus();
            return;
        }
        showRangeError("");
        choose(r.period);
    });
    for (const input of [rangeFrom, rangeTo])
        input.addEventListener("input", () => {
            if (!rangeError.classList.contains("hidden") && !checkRange(rangeFrom.value, rangeTo.value).error) showRangeError("");
        });
    byId("date-trigger-btn").addEventListener("click", () => {
        const ctx = PeriodState.get(),
            isRange = !!ctx && ctx.type === "range";
        showRangeError("");
        if (isRange) {
            year = Number(ctx.from.slice(0, 4));
            rangeFrom.value = ctx.from;
            rangeTo.value = ctx.to;
        } else year = ctx ? ctx.year : clampYear(new Date().getFullYear());
        renderCalendar();
        const thisMonth = year === new Date().getFullYear() ? new Date().getMonth() : 0;
        openDialog("date-modal", {
            initial: () => view.querySelector('.month-btn[aria-pressed="true"]') || (isRange ? rangeFrom : months[thisMonth]),
        });
    });
    byId("date-modal-close").addEventListener("click", () => closeDialog());
    byId("set-standard-btn").addEventListener("click", () => choose(null));
}
