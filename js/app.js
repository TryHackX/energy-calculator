import { TariffState, DeviceState, PeriodState } from "./state.js";
import {
    renderDeviceList,
    renderSummary,
    setupModalHandlers,
    populateTariffConfig,
    openTariffModal,
    DEFAULTS,
    validateDeviceForm,
} from "./ui.js";
import { calculateTotalCost, parseISODate } from "./calculator.js";
import { initQuickSlots, syncActiveSlot } from "./slots.js";
function saveTariff() {
    const e = document.querySelector(".tariff-opt.active"),
        t = e ? e.dataset.type : "fixed";
    let r = { type: t };
    try {
        if ("fixed" === t) {
            const e = parseFloat(document.getElementById("fixed-price").value);
            if (isNaN(e) || e < 0) throw new Error("Podaj poprawną cenę.");
            r.price = e;
        } else if ("variable" === t) {
            const e = document.querySelectorAll(".variable-zone-row");
            if (0 === e.length) throw new Error("Dodaj przynajmniej jedną strefę.");
            r.zones = Array.from(e).map((e) => ({
                from: e.querySelector(".z-from").value,
                to: e.querySelector(".z-to").value,
                price: parseFloat(e.querySelector(".z-price").value),
            }));
        } else "variableX" === t && (r.days = collectVariableXData());
        (validateTariffConfig(r),
            TariffState.save(r),
            document.getElementById("modal-container").classList.add("hidden"),
            document.getElementById("tariff-modal").classList.add("hidden"),
            (document.querySelector(".modal-backdrop").style.pointerEvents = "auto"));
        const e = document.getElementById("modal-error-box");
        (e && (e.style.display = "none"), updateDashboard());
    } catch (e) {
        showModalError(e.message);
    }
}
function showModalError(e) {
    const t = document.getElementById("tariff-config-area");
    let r = document.getElementById("modal-error-box");
    if (!r) {
        ((r = document.createElement("div")),
            (r.id = "modal-error-box"),
            (r.style.color = "#f44336"),
            (r.style.marginTop = "10px"),
            (r.style.padding = "10px"),
            (r.style.border = "1px solid #f44336"),
            (r.style.borderRadius = "4px"),
            (r.style.backgroundColor = "rgba(244, 67, 54, 0.1)"));
        ((t.parentElement.querySelector(".modal-footer") || t.parentElement).appendChild(r),
            t.insertAdjacentElement("afterend", r));
    }
    ((r.textContent = e), (r.style.display = "block"), setTimeout(() => {}, 5e3));
}
function saveDevice() {
    const e = document.getElementById("dev-name").value,
        t = parseFloat(document.getElementById("dev-power").value),
        r = parseInt(document.getElementById("dev-qty").value);
    if (!validateDeviceForm()) return;
    const a = document.querySelectorAll(".schedule-row"),
        n = Array.from(a).map((e) => {
            const t = Array.from(e.querySelectorAll('input[type="checkbox"]:checked')).map(
                (e) => e.value,
            );
            return {
                from: e.querySelector(".s-from").value,
                to: e.querySelector(".s-to").value,
                days: t,
            };
        }),
        o = {
            id: document.getElementById("save-device-btn").dataset.editId || Date.now().toString(),
            name: e,
            power: t,
            qty: r,
            schedule: n,
        };
    (DeviceState.save(o),
        document.getElementById("modal-container").classList.add("hidden"),
        document.getElementById("device-modal").classList.add("hidden"),
        updateDashboard());
}
document.addEventListener("DOMContentLoaded", () => {
    if (TariffState.isConfigured())
        (updateDashboard(),
            setTimeout(() => document.dispatchEvent(new CustomEvent("kwh-update")), 100));
    else {
        const e = {
            type: "fixed",
            price: 1.18,
            zones: DEFAULTS.varZones,
            days: {
                pon: DEFAULTS.varX_Work,
                wt: DEFAULTS.varX_Work,
                śr: DEFAULTS.varX_Work,
                czw: DEFAULTS.varX_Work,
                pt: DEFAULTS.varX_Work,
                sob: DEFAULTS.varX_Weekend,
                nd: DEFAULTS.varX_Weekend,
            },
        };
        (TariffState.save(e),
            document.getElementById("modal-container").classList.remove("hidden"),
            document.getElementById("tariff-modal").classList.remove("hidden"),
            openTariffModal(e),
            (document.querySelector(".modal-backdrop").style.pointerEvents = "none"),
            updateDashboard());
    }
    (setupModalHandlers(),
        initQuickSlots(),
        document.addEventListener("kwh-update", updateDashboard),
        document.getElementById("save-tariff-btn").addEventListener("click", saveTariff),
        document.getElementById("save-device-btn").addEventListener("click", saveDevice),
        setupDateModal(),
        renderDeviceList(),
        renderSummary(),
        document.getElementById("reset-all-btn").addEventListener("click", () => {
            (document.getElementById("modal-container").classList.remove("hidden"),
                document.getElementById("reset-modal").classList.remove("hidden"));
        }),
        document.getElementById("cancel-reset-btn").addEventListener("click", () => {
            (document.getElementById("modal-container").classList.add("hidden"),
                document.getElementById("reset-modal").classList.add("hidden"));
        }),
        document.getElementById("confirm-reset-btn").addEventListener("click", () => {
            const e = {
                type: "fixed",
                price: 1.18,
                zones: DEFAULTS.varZones,
                days: {
                    pon: DEFAULTS.varX_Work,
                    wt: DEFAULTS.varX_Work,
                    śr: DEFAULTS.varX_Work,
                    czw: DEFAULTS.varX_Work,
                    pt: DEFAULTS.varX_Work,
                    sob: DEFAULTS.varX_Weekend,
                    nd: DEFAULTS.varX_Weekend,
                },
            };
            const savedSlots = localStorage.getItem("kwh_slots");
            localStorage.clear();
            savedSlots && localStorage.setItem("kwh_slots", savedSlots);
            (TariffState.save(e), location.reload());
        }),
        document.getElementById("edit-tariff-btn").addEventListener("click", () => {
            const e = TariffState.get();
            openTariffModal(e);
        }),
        document.getElementById("print-btn").addEventListener("click", () => {
            window.print();
        }),
        document.getElementById("export-btn").addEventListener("click", () => {
            const e = { tariff: TariffState.get(), devices: DeviceState.getAll() },
                t = new Blob([JSON.stringify(e, null, 2)], { type: "application/json" }),
                r = URL.createObjectURL(t),
                a = document.createElement("a");
            ((a.href = r),
                (a.download = `kwh-config-${new Date().toISOString().slice(0, 10)}.json`),
                a.click(),
                URL.revokeObjectURL(r));
        }),
        document.getElementById("import-btn-trigger").addEventListener("click", () => {
            document.getElementById("import-file").click();
        }),
        document.getElementById("import-file").addEventListener("change", (e) => {
            const t = e.target.files[0];
            if (!t) return;
            const r = new FileReader();
            ((r.onload = (e) => {
                try {
                    const t = normalizeImport(JSON.parse(e.target.result));
                    if (t.tariff) {
                        validateTariffConfig(t.tariff);
                        TariffState.save(t.tariff);
                    }
                    if (t.devices)
                        localStorage.setItem(DeviceState.getKey(), JSON.stringify(t.devices));
                    (localStorage.removeItem("kwh_active_slot"),
                        alert("Zaimportowano pomyślnie!"),
                        location.reload());
                } catch (e) {
                    alert("Błąd importu: " + e.message);
                }
            }),
                r.readAsText(t));
        }));
});
// The selected period lives in PeriodState (localStorage) and is snapshotted
// into quick-save profiles, so each profile keeps its own period. slots.js can
// change it behind our back — re-read it on every dashboard refresh.
function setPeriod(ctx) {
    currentDateContext = ctx;
    PeriodState.set(ctx);
}
let currentDateContext = PeriodState.get();
export function updateDashboard() {
    currentDateContext = PeriodState.get();
    const e = DeviceState.getAll();
    TariffState.get();
    renderDeviceList(e, currentDateContext);
    const t = calculateTotalCost(currentDateContext);
    renderSummary(t);
    const r = document.getElementById("current-period-label"),
        modeLabel = document.getElementById("period-mode-label"),
        isRange = currentDateContext && "range" === currentDateContext.type;
    modeLabel && (modeLabel.textContent = isRange ? "Okres" : "Miesięcznie");
    const avgEl = document.getElementById("period-avg");
    if (avgEl)
        if (isRange) {
            const start = parseISODate(currentDateContext.from),
                end = parseISODate(currentDateContext.to);
            avgEl.innerHTML = `${describeRangeDuration(start, end)} • śr. miesięcznie: <strong class="nowrap">${(30 * t.dayCost).toFixed(2)} zł</strong> <span class="nowrap">(${(30 * t.dayKw).toFixed(2)} kWh)</span>`;
            avgEl.classList.remove("hidden");
        } else avgEl.classList.add("hidden");
    if (r)
        if (isRange) {
            const start = parseISODate(currentDateContext.from),
                end = parseISODate(currentDateContext.to);
            r.textContent = `(${formatDatePl(start)} – ${formatDatePl(end)})`;
        } else if (currentDateContext) {
            const e = [
                "Styczeń",
                "Luty",
                "Marzec",
                "Kwiecień",
                "Maj",
                "Czerwiec",
                "Lipiec",
                "Sierpień",
                "Wrzesień",
                "Październik",
                "Listopad",
                "Grudzień",
            ];
            r.textContent = `(${e[currentDateContext.month]} ${currentDateContext.year})`;
        } else r.textContent = "(30 dni)";
    syncActiveSlot();
}
function formatDatePl(d) {
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}
function addMonthsClamped(date, n) {
    const d = new Date(date.getFullYear(), date.getMonth() + n, 1),
        lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(date.getDate(), lastDay));
    return d;
}
function plDays(n) {
    return 1 === n ? "dzień" : "dni";
}
function plYears(n) {
    if (1 === n) return "rok";
    const m10 = n % 10,
        m100 = n % 100;
    return m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "lata" : "lat";
}
function describeRangeDuration(start, end) {
    const MS_DAY = 864e5,
        totalDays = Math.round((end - start) / MS_DAY) + 1,
        endExclusive = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
    let months = 0;
    for (; addMonthsClamped(start, months + 1) <= endExclusive;) months++;
    const restDays = Math.round((endExclusive - addMonthsClamped(start, months)) / MS_DAY),
        years = Math.floor(months / 12),
        restMonths = months % 12,
        parts = [];
    years > 0 && parts.push(`${years} ${plYears(years)}`);
    restMonths > 0 && parts.push(`${restMonths} mies.`);
    restDays > 0 && parts.push(`${restDays} ${plDays(restDays)}`);
    let text = `${totalDays} ${plDays(totalDays)}`;
    return (months > 0 && parts.length > 0 && (text += ` ≈ ${parts.join(" ")}`), text);
}
function setupDateModal() {
    const e = document.getElementById("date-trigger-btn"),
        t = document.getElementById("date-modal"),
        r = document.getElementById("date-modal-close"),
        a =
            (document.getElementById("modal-container"),
            document.getElementById("modal-container"));
    t && a && t.parentNode !== a && a.appendChild(t);
    let n = new Date().getFullYear();
    function o() {
        const e = document.getElementById("calendar-view");
        let t = `\n            <div class="year-selector">\n                <button class="year-btn" id="prev-year">❮</button>\n                <div id="cal-year-display">${n}</div>\n                <button class="year-btn" id="next-year">❯</button>\n            </div>\n            <div class="month-grid">\n        `;
        ([
            "Styczeń",
            "Luty",
            "Marzec",
            "Kwiecień",
            "Maj",
            "Czerwiec",
            "Lipiec",
            "Sierpień",
            "Wrzesień",
            "Październik",
            "Listopad",
            "Grudzień",
        ].forEach((e, r) => {
            const a =
                currentDateContext &&
                currentDateContext.year === n &&
                currentDateContext.month === r;
            t += `<div class="month-btn ${a ? "selected" : ""}" data-m="${r}">${e}</div>`;
        }),
            (t += "</div>"),
            (e.innerHTML = t),
            (e.querySelector("#prev-year").onclick = () => {
                (n--, o());
            }),
            (e.querySelector("#next-year").onclick = () => {
                (n++, o());
            }),
            e.querySelectorAll(".month-btn").forEach((e) => {
                e.onclick = (e) => {
                    const t = parseInt(e.target.dataset.m);
                    (setPeriod({ year: n, month: t }), d(), updateDashboard());
                };
            }));
    }
    function d() {
        (a.classList.add("hidden"), t.classList.add("hidden"));
    }
    const rangeFrom = document.getElementById("range-from"),
        rangeTo = document.getElementById("range-to"),
        applyRangeBtn = document.getElementById("apply-range-btn");
    applyRangeBtn &&
        (applyRangeBtn.onclick = () => {
            let from = rangeFrom.value,
                to = rangeTo.value;
            (rangeFrom.classList.remove("input-error"), rangeTo.classList.remove("input-error"));
            if (
                (!from && rangeFrom.classList.add("input-error"),
                !to && rangeTo.classList.add("input-error"),
                !from || !to)
            )
                return;
            from > to && ([from, to] = [to, from]);
            (setPeriod({ type: "range", from: from, to: to }), d(), updateDashboard());
        });
    (e &&
        (e.onclick = function () {
            (a.classList.remove("hidden"), t.classList.remove("hidden"));
            if (currentDateContext && "range" === currentDateContext.type) {
                n = parseISODate(currentDateContext.from).getFullYear();
                rangeFrom && (rangeFrom.value = currentDateContext.from);
                rangeTo && (rangeTo.value = currentDateContext.to);
            } else n = currentDateContext ? currentDateContext.year : new Date().getFullYear();
            o();
        }),
        r && (r.onclick = d),
        (document.getElementById("set-standard-btn").onclick = () => {
            (setPeriod(null), d(), updateDashboard());
        }),
        a.addEventListener("mousedown", (e) => {
            e.target === a && (t.classList.contains("hidden") || d());
        }));
}
function collectVariableXData() {
    const e = document.querySelectorAll(".varx-day-group"),
        t = {};
    return (
        e.forEach((e) => {
            const r = e.dataset.day;
            if ("bulk" === r) return;
            const a = Array.from(e.querySelectorAll(".variable-zone-row")).map((e) => ({
                from: e.querySelector(".z-from").value,
                to: e.querySelector(".z-to").value,
                price: parseFloat(e.querySelector(".z-price").value),
            }));
            t[r] = a;
        }),
        t
    );
}
// Import accepts only the shape this app writes: every object is rebuilt from its known fields
// and each value checked (HH:MM times, known day names, finite numbers). A crafted file can't
// smuggle markup into the page, and a broken one fails with a message instead of half-loading.
const IMPORT_DAYS = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"];
const IMPORT_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function importTime(v, where) {
    if ("string" != typeof v || !IMPORT_TIME.test(v)) throw new Error(`${where}: nieprawidłowa godzina.`);
    return v;
}
function importNumber(v, where, min, max) {
    const n = "number" == typeof v ? v : "string" == typeof v && "" !== v.trim() ? Number(v) : NaN;
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${where}: nieprawidłowa liczba.`);
    return n;
}
function importZones(list, where) {
    if (!Array.isArray(list) || list.length > 8) throw new Error(`${where}: nieprawidłowe strefy.`);
    return list.map((z) => {
        if (!z || "object" != typeof z) throw new Error(`${where}: nieprawidłowa strefa.`);
        return { from: importTime(z.from, where), to: importTime(z.to, where), price: importNumber(z.price, where, 0, 1e3) };
    });
}
function normalizeImport(t) {
    if (!t || "object" != typeof t || Array.isArray(t)) throw new Error("Plik nie zawiera konfiguracji.");
    const out = {};
    if (t.tariff) {
        const s = t.tariff;
        if (!["fixed", "variable", "variableX"].includes(s.type)) throw new Error("Nieznany typ taryfy.");
        const tariff = { type: s.type };
        if (void 0 !== s.price || "fixed" === s.type) tariff.price = importNumber(s.price, "Taryfa stała", 0, 1e3);
        if (void 0 !== s.zones || "variable" === s.type) tariff.zones = importZones(s.zones, "Taryfa Zmienna");
        if (void 0 !== s.days || "variableX" === s.type) {
            if (!s.days || "object" != typeof s.days) throw new Error("Taryfa ZmiennaX: brak dni.");
            tariff.days = {};
            IMPORT_DAYS.forEach((d) => {
                tariff.days[d] = importZones(s.days[d] || [], `Dzień ${d.toUpperCase()}`);
            });
        }
        out.tariff = tariff;
    }
    if (t.devices) {
        if (!Array.isArray(t.devices) || t.devices.length > 500) throw new Error("Pole 'devices' musi być tablicą.");
        out.devices = t.devices.map((d, i) => {
            const where = `Urządzenie ${i + 1}`;
            if (!d || "object" != typeof d || "string" != typeof d.name || "" === d.name.trim() || !Array.isArray(d.schedule) || d.schedule.length > 6)
                throw new Error(`${where}: nieprawidłowa struktura.`);
            const id = /^[A-Za-z0-9_-]{1,40}$/.test(String(d.id ?? "")) ? String(d.id) : `${Date.now()}${i}`;
            return {
                id: id,
                name: d.name.trim().slice(0, 120),
                power: importNumber(d.power, where, 0, 1e6),
                qty: Math.round(importNumber(d.qty, where, 1, 1e4)),
                schedule: d.schedule.map((s) => {
                    if (!s || "object" != typeof s || !Array.isArray(s.days)) throw new Error(`${where}: nieprawidłowy harmonogram.`);
                    return {
                        from: importTime(s.from, where),
                        to: importTime(s.to, where),
                        days: IMPORT_DAYS.filter((day) => s.days.includes(day)),
                    };
                }),
            };
        });
    }
    return out;
}
function validateTariffConfig(e) {
    if ("fixed" !== e.type)
        if ("variable" !== e.type) {
            if ("variableX" === e.type) {
                ["pon", "wt", "śr", "czw", "pt", "sob", "nd"].forEach((t) => {
                    const r = e.days[t];
                    if (!r || 0 === r.length)
                        throw new Error(`Dzień ${t.toUpperCase()}: Brak stref.`);
                    validateZonesCoverage(r, `Dzień ${t.toUpperCase()}`);
                });
            }
        } else validateZonesCoverage(e.zones, "Taryfa Zmienna");
    else if (void 0 === e.price || null === e.price || isNaN(e.price) || "" === e.price)
        throw new Error("Podaj cenę dla taryfy stałej.");
}
function validateZonesCoverage(e, t) {
    if (!e || 0 === e.length) throw new Error(`${t}: Brak zdefiniowanych stref.`);
    e.forEach((e) => {
        if (!e.from || !e.to) throw new Error(`${t}: Niekompletne godziny.`);
        if (void 0 === e.price || null === e.price || isNaN(e.price) || "" === e.price)
            throw new Error(`${t}: Brak ceny w jednej ze stref.`);
    });
    let r = [];
    if (
        (e.forEach((e) => {
            const t = parseTime(e.from),
                a = parseTime(e.to);
            let n = 0 === a ? 1440 : a;
            t < n
                ? r.push({ start: t, end: n })
                : t > n
                  ? (r.push({ start: t, end: 1440 }), r.push({ start: 0, end: n }))
                  : 0 === t && 0 === a && r.push({ start: 0, end: 1440 });
        }),
        r.sort((e, t) => e.start - t.start),
        0 === r.length)
    )
        throw new Error(`${t}: Brak poprawnych zakresów.`);
    if (0 !== r[0].start) throw new Error(`${t}: Strefy nie pokrywają początku doby (00:00).`);
    let a = r[0].end,
        n = [];
    const overlaps = [];
    for (let e = 1; e < r.length; e++) {
        const t = r[e];
        (t.start > a && n.push(`${formatTime(a)} - ${formatTime(t.start)}`),
            t.start < a &&
                overlaps.push(`${formatTime(t.start)} - ${formatTime(Math.min(t.end, a))}`),
            t.end > a && (a = t.end));
    }
    if (overlaps.length > 0)
        throw new Error(`${t}: Strefy nakładają się (${overlaps.join(", ")}).`);
    if ((a < 1440 && n.push(`${formatTime(a)} - 00:00`), n.length > 0))
        throw new Error(`${t}: Luka w pokryciu (${n.join(", ")}).`);
}
function parseTime(e) {
    const [t, r] = e.split(":").map(Number);
    return 60 * t + r;
}
function formatTime(e) {
    if (e >= 1440) return "00:00";
    const t = Math.floor(e / 60),
        r = e % 60;
    return `${String(t).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}
