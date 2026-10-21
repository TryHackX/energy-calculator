import { DeviceState, ensureFresh } from "./state.js";
import {
    DAYS,
    LIMITS,
    MSG,
    TARIFF_TYPES,
    TARIFF_DEFAULTS,
    zoneProblems,
    scheduleProblems,
    checkDeviceForm,
    checkPrice,
    sentence,
} from "./rules.js";
import { formatMoney, formatKwh, formatPower, formatInteger, escapeHtml } from "./format.js";
let pendingDeleteId = null;

// Hides every dialog; returns true if one was open.
export function closeAllModals() {
    const container = document.getElementById("modal-container");
    const open = Array.from(container.querySelectorAll(".modal")).filter((m) => !m.classList.contains("hidden"));
    open.forEach((m) => m.classList.add("hidden"));
    container.classList.add("hidden");
    return open.length > 0;
}

export function setupModalHandlers() {
    document.querySelectorAll(".tariff-opt").forEach((e) => {
        e.addEventListener("click", (ev) => switchTariffType(ev.currentTarget.dataset.type));
    });
    const e = document.getElementById("modal-container");
    let t = !1;
    (document.getElementById("cancel-delete-btn").addEventListener("click", () => {
        (closeAllModals(), (pendingDeleteId = null));
    }),
        document.getElementById("confirm-delete-btn").addEventListener("click", () => {
            const id = pendingDeleteId;
            pendingDeleteId = null;
            if (!ensureFresh()) return;
            (id && (DeviceState.delete(id), document.dispatchEvent(new CustomEvent("kwh-update"))), closeAllModals());
        }));
    (document.addEventListener("click", (e) => {
        if (e.target.classList.contains("zone-del-btn")) {
            const t = e.target.parentElement.parentElement;
            (e.target.parentElement.remove(),
                t.id.includes("zones-list") && validateAllCollisions(t.id));
        }
        if (e.target.classList.contains("schedule-del-btn")) {
            (e.target.parentElement.parentElement.parentElement.remove(),
                validateAllCollisions("schedule-list"));
        }
    }),
        e.addEventListener("mousedown", (n) => {
            t = !(n.target !== e && !n.target.classList.contains("modal-backdrop"));
        }),
        document.addEventListener("keydown", (e) => {
            if (("Escape" === e.key && closeAllModals(), "Enter" === e.key)) {
                const isOpen = (id) => {
                        const m = document.getElementById(id);
                        return m && !m.classList.contains("hidden");
                    },
                    confirmFor = {
                        "tariff-modal": "save-tariff-btn",
                        "device-modal": "save-device-btn",
                        "reset-modal": "confirm-reset-btn",
                        "delete-device-modal": "confirm-delete-btn",
                        "slot-rename-modal": "confirm-slot-rename-btn",
                        "slot-clear-modal": "confirm-slot-clear-btn",
                    };
                for (const [modalId, btnId] of Object.entries(confirmFor))
                    if (isOpen(modalId)) {
                        (document.getElementById(btnId).click(), e.preventDefault());
                        break;
                    }
            }
        }),
        e.addEventListener("mouseup", (n) => {
            (t && (n.target === e || n.target.classList.contains("modal-backdrop")) && closeAllModals(), (t = !1));
        }),
        document.getElementById("add-device-btn").addEventListener("click", () => {
            openDeviceModal();
        }),
        document.getElementById("cancel-device-btn").addEventListener("click", () => {
            closeAllModals();
        }),
        document.getElementById("add-schedule-btn").addEventListener("click", () => {
            addScheduleRow();
        }));
}

// ---------------------------------------------------------------------------------------------
// Tariff dialog. Each type keeps what was typed while switching between the types (drafts);
// a type not touched yet shows its saved values, and only then the defaults.
// ---------------------------------------------------------------------------------------------
let tariffDialog = { saved: null, drafts: {}, type: "fixed" };
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function weekDefaults() {
    return Object.fromEntries(DAYS.map((d) => [d, d === "sob" || d === "nd" ? TARIFF_DEFAULTS.varX_Weekend : TARIFF_DEFAULTS.varX_Work]));
}

function valuesFor(type) {
    if (tariffDialog.drafts[type]) return tariffDialog.drafts[type];
    const s = tariffDialog.saved || {};
    if (type === "fixed") return { price: s.price ?? TARIFF_DEFAULTS.price };
    if (type === "variable") return { zones: Array.isArray(s.zones) ? s.zones : TARIFF_DEFAULTS.varZones };
    const days = weekDefaults();
    if (isObj(s.days)) for (const d of DAYS) if (Array.isArray(s.days[d])) days[d] = s.days[d];
    return { days };
}

function readZones(listId) {
    const list = document.getElementById(listId);
    return list
        ? Array.from(list.querySelectorAll(".variable-zone-row")).map((r) => ({
              from: r.querySelector(".z-from").value,
              to: r.querySelector(".z-to").value,
              price: r.querySelector(".z-price").value,
          }))
        : [];
}

// The values of one type as they are in the dialog now (raw text, checked on save).
function readTariffBlock(type) {
    if (type === "fixed") {
        const p = document.getElementById("fixed-price");
        return { price: p ? p.value : "" };
    }
    if (type === "variable") return { zones: readZones("zones-list") };
    return { days: Object.fromEntries(DAYS.map((d) => [d, readZones(`zones-list-${d}`)])) };
}

function setActiveTypeButton(type) {
    document.querySelectorAll(".tariff-opt").forEach((b) => b.classList.toggle("active", b.dataset.type === type));
}

function switchTariffType(type) {
    if (!TARIFF_TYPES.includes(type) || type === tariffDialog.type) return;
    tariffDialog.drafts[tariffDialog.type] = readTariffBlock(tariffDialog.type);
    tariffDialog.type = type;
    hideTariffError();
    setActiveTypeButton(type);
    populateTariffConfig(type, valuesFor(type));
}

// { type, blocks: { fixed?, variable?, variableX? } }: the active type from the form, the others
// as typed earlier in this dialog (absent if not touched).
export function tariffDialogValues() {
    const blocks = { ...tariffDialog.drafts };
    blocks[tariffDialog.type] = readTariffBlock(tariffDialog.type);
    return { type: tariffDialog.type, blocks };
}

function hideTariffError() {
    const box = document.getElementById("modal-error-box");
    box && ((box.style.display = "none"), (box.textContent = ""));
}

// Shows a save error under the tariff form; for ZmiennaX it also opens the day it concerns.
export function showTariffError(message, day = null) {
    const t = document.getElementById("tariff-config-area");
    let r = document.getElementById("modal-error-box");
    if (!r) {
        ((r = document.createElement("div")),
            (r.id = "modal-error-box"),
            r.setAttribute("role", "alert"),
            (r.style.color = "#ff7b72"),
            (r.style.marginTop = "10px"),
            (r.style.padding = "10px"),
            (r.style.border = "1px solid #f44336"),
            (r.style.borderRadius = "4px"),
            (r.style.backgroundColor = "rgba(244, 67, 54, 0.1)"));
        t.insertAdjacentElement("afterend", r);
    }
    ((r.textContent = message), (r.style.display = "block"));
    if (day) {
        const tab = document.querySelector(`.day-tab[data-day="${day}"]`);
        tab && tab.click();
    }
}

export function populateTariffConfig(e, values = valuesFor(e)) {
    const t = document.getElementById("tariff-config-area");
    if (((t.innerHTML = ""), "fixed" === e)) {
        t.innerHTML = `
            <div class="form-group">
                <label>Średnia cena za kWh (PLN)</label>
                <input type="number" id="fixed-price" min="0" max="${LIMITS.priceMax}" step="any" value="${escapeHtml(values.price)}" placeholder="1.18">
            </div>
        `;
        const p = document.getElementById("fixed-price");
        p.addEventListener("input", () => {
            const err = checkPrice(p.value).error;
            (p.classList.toggle("input-error", !!err), updateValidationMsg(t, !!err, err ? [sentence(err)] : []));
        });
    } else if ("variable" === e)
        ((t.innerHTML = `
            <div class="form-group">
                <label>Strefy czasowe (Max ${LIMITS.zonesMax})</label>
                <div id="zones-list"></div>
                <button type="button" class="btn btn-sm btn-secondary add-zone-btn" data-zone-list="zones-list" onclick="addZoneRow('zones-list')">+ Dodaj Strefę</button>
            </div>
        `),
            (window.addZoneRow = addZoneRow),
            values.zones.forEach((z) => addZoneRow("zones-list", z)),
            validateAllCollisions("zones-list"));
    else if ("variableX" === e) {
        const e = DAYS,
            n = [
                ...e.map(
                    (e) =>
                        `<button type="button" class="day-tab btn-sm btn-secondary" data-day="${e}">${e.toUpperCase()}</button>`,
                ),
                '<span style="color:#aaa; font-size:1.2em; margin:0 4px;">|</span>',
                '<button type="button" class="day-tab btn-sm btn-secondary" data-day="bulk" style="font-weight:bold;">ALL</button>',
            ].join(" ");
        t.innerHTML = `\n            <div class="day-tabs-nav" style="display:flex; align-items:center; gap:4px; margin-bottom:12px; overflow-x:auto;">${n}</div>\n            <div id="varx-content"></div>\n        `;
        const d = document.getElementById("varx-content");
        ((window.addZoneRow = addZoneRow),
            e.forEach((e) => {
                const t = document.createElement("div");
                ((t.className = "varx-day-group " + ("pon" === e ? "" : "hidden")),
                    (t.dataset.day = e),
                    (t.innerHTML = `\n                <h4>${e.toUpperCase()}</h4>\n                <div id="zones-list-${e}"></div>\n                <button type="button" class="btn btn-sm btn-secondary add-zone-btn" data-zone-list="zones-list-${e}" onclick="addZoneRow('zones-list-${e}')">+ Dodaj Strefę (${e})</button>\n            `),
                    d.appendChild(t),
                    (values.days[e] || []).forEach((z) => addZoneRow(`zones-list-${e}`, z)),
                    validateAllCollisions(`zones-list-${e}`));
            }));
        const a = document.createElement("div");
        ((a.className = "varx-day-group hidden"), (a.dataset.day = "bulk"));
        const o = e
            .map(
                (e, t) =>
                    `\n            <div style="display:inline-flex; align-items:center; margin-right:12px;">\n                <input type="checkbox" id="bulk-d-${t}" class="bulk-day-check" value="${e}" checked style="cursor:pointer; accent-color: var(--primary-color);">\n                <label for="bulk-d-${t}" style="margin-left:4px; cursor:pointer; font-size:0.9em; color: var(--text-color);">${e.toUpperCase()}</label>\n            </div>\n        `,
            )
            .join("");
        ((a.innerHTML = `\n            <div style="background:var(--bg-secondary, #2b2b2b); border:1px solid var(--border-color, #444); border-radius:6px; padding:15px; margin-bottom:15px;">\n                <h4 style="margin-top:0; color:var(--text-color, #fff); font-size:1em; margin-bottom:10px;">Edycja Zbiorcza</h4>\n                <div style="margin-bottom:15px;">\n                    <small style="display:block; margin-bottom:8px; color:var(--text-muted, #aaa); font-weight:600;">Zastosuj do dni:</small>\n                    <div style="display:flex; flex-wrap:wrap; gap:4px;">\n                        ${o}\n                    </div>\n                </div>\n\n                <div style="border-top:1px solid var(--border-color, #444); margin:10px 0; padding-top:10px;">\n                    <label style="display:block; margin-bottom:8px; font-weight:600; font-size:0.9em; color:var(--text-color, #fff);">Konfiguracja stref (dla zaznaczonych):</label>\n                    <div id="zones-list-bulk"></div>\n                    <button type="button" class="btn btn-sm btn-secondary add-zone-btn" data-zone-list="zones-list-bulk" onclick="addZoneRow('zones-list-bulk')">+ Dodaj Strefę (Wspólna)</button>\n                </div>\n\n                <div style="text-align:right; margin-top:15px; padding-top:10px; border-top:1px solid var(--border-color, #444); display:flex; justify-content:flex-end; align-items:center; gap:10px;">\n                    <span id="bulk-msg" style="font-size:0.9em; color: #4caf50; opacity:0; transition:opacity 0.3s;"></span>\n                    <button type="button" id="apply-bulk-btn" class="btn btn-primary">Zastosuj zmiany</button>\n                </div>\n            </div>\n        `),
            d.appendChild(a),
            window.addZoneRow("zones-list-bulk"),
            t.querySelectorAll(".day-tab").forEach((e) => {
                e.addEventListener("click", (e) => {
                    const n = e.target.dataset.day;
                    (t.querySelectorAll(".day-tab").forEach((e) => e.classList.remove("active")),
                        e.target.classList.add("active"),
                        t.querySelectorAll(".varx-day-group").forEach((e) => {
                            e.dataset.day === n
                                ? e.classList.remove("hidden")
                                : e.classList.add("hidden");
                        }));
                });
            }),
            t.querySelector('.day-tab[data-day="pon"]').classList.add("active"),
            document.getElementById("apply-bulk-btn").addEventListener("click", applyBulkZones));
    }
}

function bulkMessage(text, ok) {
    const e = document.getElementById("bulk-msg");
    ((e.textContent = text),
        (e.style.color = ok ? "#4caf50" : "#ff7b72"),
        (e.style.opacity = "1"),
        setTimeout(() => {
            e.style.opacity = "0";
        }, 3e3));
}

// "Zastosuj zmiany" of the ZmiennaX bulk tab: the common zones are copied to the chosen days only
// if they are valid (whole day covered, no 0 h zone, every price set).
function applyBulkZones() {
    const zones = readZones("zones-list-bulk"),
        problems = zoneProblems(zones).messages;
    if (problems.length) return (validateAllCollisions("zones-list-bulk"), bulkMessage(`Nie zastosowano: ${sentence(problems[0])}`, !1));
    const days = Array.from(document.querySelectorAll(".bulk-day-check:checked")).map((e) => e.value);
    if (0 === days.length) return bulkMessage("Wybierz przynajmniej jeden dzień.", !1);
    days.forEach((d) => {
        document.getElementById(`zones-list-${d}`).innerHTML = "";
        zones.forEach((z) => addZoneRow(`zones-list-${d}`, z));
        validateAllCollisions(`zones-list-${d}`);
    });
    bulkMessage(`Zaktualizowano dni: ${days.map((e) => e.toUpperCase()).join(", ")}`, !0);
}

function addZoneRow(e, t = null) {
    const n = document.getElementById(e);
    if (!n || n.querySelectorAll(".zone-row").length >= LIMITS.zonesMax) return;
    const d = document.createElement("div");
    ((d.className = "variable-zone-row zone-row"),
        (d.innerHTML = `\n        <input type="time" class="z-from" value="${t ? escapeHtml(t.from) : "00:00"}">\n        <span>-</span>\n        <input type="time" class="z-to" value="${t ? escapeHtml(t.to) : "00:00"}">\n        <input type="number" class="z-price" min="0" max="${LIMITS.priceMax}" step="any" value="${t ? escapeHtml(t.price) : ""}" placeholder="Cena" style="width:80px">\n        <button type="button" class="btn-icon zone-del-btn">✕</button>\n    `),
        d.querySelectorAll("input").forEach((t) => {
            t.addEventListener("input", () => validateAllCollisions(e));
        }),
        n.appendChild(d),
        validateAllCollisions(e));
}
window.addZoneRow = addZoneRow;

export function openTariffModal(e = null) {
    const type = e && TARIFF_TYPES.includes(e.type) ? e.type : "fixed";
    tariffDialog = { saved: e, drafts: {}, type };
    hideTariffError();
    (document.getElementById("modal-container").classList.remove("hidden"),
        document.getElementById("tariff-modal").classList.remove("hidden"),
        setActiveTypeButton(type),
        populateTariffConfig(type));
}

export function openDeviceModal(e = null) {
    ((document.getElementById("schedule-list").innerHTML = ""),
        (document.getElementById("device-modal-title").textContent = e
            ? "Edytuj Urządzenie"
            : "Dodaj Urządzenie"),
        (document.getElementById("save-device-btn").dataset.editId = e ? e.id : ""));
    const t = document.getElementById("dev-name"),
        n = document.getElementById("dev-power"),
        d = document.getElementById("dev-qty");
    (e
        ? ((t.value = e.name),
          (n.value = e.power),
          (d.value = e.qty),
          e.schedule.forEach((e) => addScheduleRow(e)))
        : ((t.value = ""), (n.value = ""), (d.value = 1), addScheduleRow()),
        validateAllCollisions("schedule-list"),
        [t, n, d].forEach((e) => {
            const t = e.cloneNode(!0);
            e.parentNode.replaceChild(t, e);
        }));
    ([
        document.getElementById("dev-name"),
        document.getElementById("dev-power"),
        document.getElementById("dev-qty"),
    ].forEach((e) => {
        e.addEventListener("input", () => validateDeviceForm());
    }),
        setTimeout(() => {
            validateDeviceForm();
        }, 50),
        document.getElementById("modal-container").classList.remove("hidden"),
        document.getElementById("device-modal").classList.remove("hidden"));
}

function readScheduleRow(row) {
    return {
        from: row.querySelector(".s-from").value,
        to: row.querySelector(".s-to").value,
        days: Array.from(row.querySelectorAll(".day-check:checked")).map((c) => c.value),
    };
}

// The device form as typed: { name, power, qty, schedule: [{ from, to, days }] }.
export function collectDeviceForm() {
    return {
        name: document.getElementById("dev-name").value,
        power: document.getElementById("dev-power").value,
        qty: document.getElementById("dev-qty").value,
        schedule: Array.from(document.querySelectorAll("#schedule-list .schedule-row")).map(readScheduleRow),
    };
}

// Checks the device form with the shared rules, marks the fields and shows the messages.
export function validateDeviceForm() {
    const r = checkDeviceForm(collectDeviceForm());
    [
        ["dev-name", r.fields.name],
        ["dev-power", r.fields.power],
        ["dev-qty", r.fields.qty],
    ].forEach(([id, err]) => document.getElementById(id).classList.toggle("input-error", !!err));
    validateAllCollisions("schedule-list");
    const l = [r.fields.name, r.fields.power, r.fields.qty].filter(Boolean);
    updateValidationMsg(document.querySelector("#device-modal .modal-body"), l.length > 0, l);
    return null !== r.device;
}

// A save error that is not about a single field (e.g. too many devices).
export function showDeviceError(message) {
    updateValidationMsg(document.querySelector("#device-modal .modal-body"), !0, [message]);
}

let rowSeq = 0; // unique ids for the weekday checkboxes of every schedule row
function addScheduleRow(e = null) {
    const t = document.getElementById("schedule-list");
    if (t.querySelectorAll(".schedule-row").length >= LIMITS.schedulesMax) return;
    const n = document.createElement("div");
    n.className = "schedule-row";
    const row = ++rowSeq,
        // first row defaults to the whole week; further rows start unchecked so
        // they don't instantly collide with existing schedules
        a = e ? e.days : t.querySelectorAll(".schedule-row").length > 0 ? [] : DAYS,
        o = DAYS.map(
            (e, t) =>
                `\n        <input type="checkbox" id="cb-${row}-${t}" class="day-check" value="${e}" ${a.includes(e) ? "checked" : ""}>\n        <label for="cb-${row}-${t}" class="day-label">${e}</label>\n    `,
        ).join("");
    n.innerHTML = `\n        <div style="flex:1">\n            <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">\n                <input type="time" class="s-from" value="${e ? escapeHtml(e.from) : "00:00"}">\n                <span>-</span>\n                <input type="time" class="s-to" value="${e ? escapeHtml(e.to) : "00:00"}">\n                <button type="button" class="btn-icon schedule-del-btn">✕</button>\n            </div>\n            <div class="day-selector">\n                ${o}\n            </div>\n        </div>\n    `;
    (n.querySelectorAll('input[type="checkbox"]').forEach((e) => {
        e.addEventListener("change", () => {
            validateAllCollisions("schedule-list");
        });
    }),
        n.querySelectorAll('input[type="time"]').forEach((e) => {
            e.addEventListener("input", () => {
                validateAllCollisions("schedule-list");
            });
        }),
        t.appendChild(n),
        validateAllCollisions("schedule-list"));
}

// stats[i]: the figures of devices[i] from computeTotals (one engine run per refresh); t: the period.
export function renderDeviceList(devices, stats, t = null) {
    const n = document.getElementById("device-list");
    n.innerHTML = devices.length ? "" : '<div class="empty-state">Brak urządzeń.</div>';
    devices.forEach((e, idx) => {
        const a = stats[idx];
        // per unit; "month*" is the whole period: 30 days, the month or the custom range
        const i = t ? ("range" === t.type ? "Okres:" : "Miesiąc:") : "30 dni:",
            o = a.monthKw / e.qty,
            l = a.monthCost / e.qty;
        const r = e.schedule
                .map((e) => {
                    const t =
                        7 === e.days.length
                            ? "Codziennie"
                            : e.days.map((e) => e.toUpperCase()).join(", ");
                    let n = `${e.from} - ${e.to}`;
                    return (
                        "00:00" === e.from && "00:00" === e.to && (n = "Cała doba"),
                        `<div class="sch-item">${escapeHtml(t)}: ${escapeHtml(n)}</div>`
                    );
                })
                .join(""),
            m = document.createElement("div");
        m.className = "device-item";
        const finRow = (label, kwh, cost, { total = false, muted = false } = {}) => {
            const wrap = (txt) => (total ? `<strong>${txt}</strong>` : txt);
            return `
                <div class="fin-row${total ? " total" : ""}">
                    <span class="fin-label${muted ? " text-muted" : ""}">${escapeHtml(label)}</span>
                    <span class="fin-val nowrap">${wrap(escapeHtml(formatKwh(kwh)))}</span>
                    <span class="fin-val fin-price nowrap">${wrap(escapeHtml(formatMoney(cost)))}</span>
                </div>`;
        };
        // With a single unit the "1 szt" row IS the total, so it takes the
        // brighter/bold total styling instead of the muted per-unit look.
        const finRows =
            e.qty > 1
                ? finRow("1 szt:", o, l, { muted: true }) +
                  finRow(`Razem (${formatInteger(e.qty)}):`, a.monthKw, a.monthCost, { total: true })
                : finRow("1 szt:", o, l, { total: true });
        let u = `
            <div class="dev-financials">
                <div class="fin-header">
                    Podsumowanie urządzenia (${i.replace(":", "")}):
                </div>
                ${finRows}
            </div>
        `;
        ((m.innerHTML = `\n            <div class="dev-info">\n                <h4>${escapeHtml(e.name)}</h4>\n                <div class="dev-meta">${escapeHtml(formatPower(e.power))} × ${escapeHtml(formatInteger(e.qty))} szt. | ${e.schedule.length} harmonogramów</div>\n                <div class="dev-schedule-list" style="margin-top: 6px;">\n                    ${r}\n                </div>\n            </div>\n\n            ${u}\n\n            <div class="dev-actions non-printable">\n                <button class="btn btn-sm btn-secondary edit-btn">Edytuj</button>\n                <button class="btn btn-sm btn-danger del-btn">Usuń</button>\n            </div>\n        `),
            m.querySelector(".edit-btn").addEventListener("click", () => openDeviceModal(e)),
            m.querySelector(".del-btn").addEventListener("click", () => {
                pendingDeleteId = e.id;
                const t = document.getElementById("delete-device-modal");
                ((document.getElementById("delete-device-name").textContent = e.name),
                    document.getElementById("modal-container").classList.remove("hidden"),
                    t.classList.remove("hidden"));
            }),
            n.appendChild(m));
    });
}

export function renderSummary(e) {
    e || (e = { dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 });
    const set = (id, text) => (document.getElementById(id).textContent = text);
    (set("daily-cost", formatMoney(e.dayCost)),
        set("daily-kwh", formatKwh(e.dayKw)),
        set("monthly-cost", formatMoney(e.monthCost)),
        set("monthly-kwh", formatKwh(e.monthKw)),
        set("yearly-cost", formatMoney(e.yearCost)),
        set("yearly-kwh", formatKwh(e.yearKw)));
}

// Live check of one zone list or of the schedule list, with the same rules as saving and import.
function validateAllCollisions(e) {
    const t = document.getElementById(e);
    if (!t) return;
    const n = Array.from(t.children).filter(
        (e) => e.classList.contains("zone-row") || e.classList.contains("schedule-row"),
    );
    n.forEach((e) => {
        e.querySelectorAll("input").forEach((e) => e.classList.remove("input-error"));
    });
    const mark = (row, ...sel) => sel.forEach((s) => row.querySelector(s).classList.add("input-error"));
    let o;
    if (e.startsWith("zones-list")) {
        const r = zoneProblems(
            n.map((row) => ({
                from: row.querySelector(".z-from").value,
                to: row.querySelector(".z-to").value,
                price: row.querySelector(".z-price").value,
            })),
        );
        r.flags.forEach((f, i) => {
            (f.time || f.zero || f.overlap) && mark(n[i], ".z-from", ".z-to");
            f.price && mark(n[i], ".z-price");
        });
        o = r.messages;
        document
            .querySelectorAll(`[data-zone-list="${e}"]`)
            .forEach((b) => (b.disabled = n.length >= LIMITS.zonesMax));
    } else {
        const r = scheduleProblems(n.map(readScheduleRow));
        r.flags.forEach((f, i) => {
            (f.time || f.zero || f.conflict) && mark(n[i], ".s-from", ".s-to");
        });
        o = n.length ? r.messages : [MSG.noSchedule];
        const add = document.getElementById("add-schedule-btn");
        add && (add.disabled = n.length >= LIMITS.schedulesMax);
    }
    updateValidationMsg(t, o.length > 0, o.map(sentence));
}

function updateValidationMsg(e, t, n = []) {
    // Only manage a DIRECT child message: containers are nested (modal-body > schedule-list),
    // a descendant query would grab and clobber another container's message.
    let d = Array.from(e.children).find((c) => c.classList.contains("validation-msg"));
    (d ||
        ((d = document.createElement("div")),
        (d.className = "validation-msg hidden"),
        e.appendChild(d)),
        t
            ? ((d.innerHTML = `\n            <span class="val-icon">⚠️</span>\n            <span class="val-text">${n.map(escapeHtml).join("<br>")}</span>\n        `),
              d.classList.remove("hidden"))
            : (d.classList.add("hidden"), (d.innerHTML = "")));
}
