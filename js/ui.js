import { DeviceState, TariffState } from "./state.js";
import { calculateDeviceStats } from "./calculator.js";
let pendingDeleteId = null;
export function setupModalHandlers() {
    document.querySelectorAll(".tariff-opt").forEach((e) => {
        e.addEventListener("click", (e) => {
            (document.querySelectorAll(".tariff-opt").forEach((e) => e.classList.remove("active")),
                e.target.classList.add("active"),
                populateTariffConfig(e.target.dataset.type));
        });
    });
    const e = document.getElementById("modal-container");
    let t = !1;
    (document.getElementById("cancel-delete-btn").addEventListener("click", () => {
        (document.getElementById("modal-container").classList.add("hidden"),
            document.getElementById("delete-device-modal").classList.add("hidden"),
            (pendingDeleteId = null));
    }),
        document.getElementById("confirm-delete-btn").addEventListener("click", () => {
            (pendingDeleteId &&
                (DeviceState.delete(pendingDeleteId),
                document.dispatchEvent(new CustomEvent("kwh-update")),
                (pendingDeleteId = null)),
                document.getElementById("modal-container").classList.add("hidden"),
                document.getElementById("delete-device-modal").classList.add("hidden"));
        }));
    if (document.getElementById("fixed-price"))
        document.getElementById("tariff-config-area").addEventListener("input", (e) => {
            "fixed-price" === e.target.id &&
                ("" === e.target.value || e.target.value < 0
                    ? e.target.classList.add("input-error")
                    : e.target.classList.remove("input-error"));
        });
    else {
        const e = document.getElementById("tariff-config-area");
        e &&
            e.addEventListener("input", (e) => {
                "fixed-price" === e.target.id &&
                    ("" === e.target.value || e.target.value < 0
                        ? e.target.classList.add("input-error")
                        : e.target.classList.remove("input-error"));
            });
    }
    (document.addEventListener("click", (e) => {
        if (e.target.classList.contains("zone-del-btn")) {
            const t = e.target.parentElement.parentElement;
            (e.target.parentElement.remove(),
                t.id.includes("zones-list") && validateAllCollisions(t.id));
        }
        if (e.target.classList.contains("schedule-del-btn")) {
            e.target.parentElement.parentElement.parentElement.parentElement;
            (e.target.parentElement.parentElement.parentElement.remove(),
                validateAllCollisions("schedule-list"));
        }
    }),
        e.addEventListener("mousedown", (n) => {
            t = !(n.target !== e && !n.target.classList.contains("modal-backdrop"));
        }),
        document.addEventListener("keydown", (e) => {
            if (
                ("Escape" === e.key &&
                    (document.getElementById("modal-container").classList.add("hidden"),
                    document.getElementById("device-modal").classList.add("hidden"),
                    document.getElementById("tariff-modal").classList.add("hidden"),
                    document.getElementById("date-modal")?.classList.add("hidden"),
                    document.getElementById("reset-modal")?.classList.add("hidden"),
                    document.getElementById("delete-device-modal")?.classList.add("hidden"),
                    document.getElementById("slot-rename-modal")?.classList.add("hidden"),
                    document.getElementById("slot-clear-modal")?.classList.add("hidden")),
                "Enter" === e.key)
            ) {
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
            (t &&
                (n.target === e || n.target.classList.contains("modal-backdrop")) &&
                (document.getElementById("modal-container").classList.add("hidden"),
                document.getElementById("device-modal").classList.add("hidden"),
                document.getElementById("tariff-modal").classList.add("hidden"),
                document.getElementById("date-modal")?.classList.add("hidden"),
                document.getElementById("reset-modal")?.classList.add("hidden"),
                document.getElementById("delete-device-modal")?.classList.add("hidden"),
                document.getElementById("slot-rename-modal")?.classList.add("hidden"),
                document.getElementById("slot-clear-modal")?.classList.add("hidden")),
                (t = !1));
        }),
        document.getElementById("add-device-btn").addEventListener("click", () => {
            openDeviceModal();
        }),
        document.getElementById("cancel-device-btn").addEventListener("click", () => {
            (document.getElementById("modal-container").classList.add("hidden"),
                document.getElementById("device-modal").classList.add("hidden"));
        }),
        document.getElementById("add-schedule-btn").addEventListener("click", () => {
            addScheduleRow();
        }));
}
export const DEFAULTS = {
    varZones: [
        { from: "22:00", to: "06:00", price: 1.05 },
        { from: "06:00", to: "13:00", price: 1.2 },
        { from: "13:00", to: "15:00", price: 1.05 },
        { from: "15:00", to: "22:00", price: 1.2 },
    ],
    varX_Work: [
        { from: "22:00", to: "06:00", price: 1.05 },
        { from: "06:00", to: "13:00", price: 1.2 },
        { from: "13:00", to: "15:00", price: 1.05 },
        { from: "15:00", to: "22:00", price: 1.2 },
    ],
    varX_Weekend: [{ from: "00:00", to: "00:00", price: 1.05 }],
};
export function populateTariffConfig(e) {
    const t = document.getElementById("tariff-config-area");
    if (((t.innerHTML = ""), "fixed" === e))
        ((t.innerHTML =
            '\n            <div class="form-group">\n                <label>Średnia cena za kWh (PLN)</label>\n                <input type="number" id="fixed-price" step="0.01" value="1.18" placeholder="1.18">\n            </div>\n        '),
            setTimeout(() => {
                const e = document.getElementById("fixed-price");
                e &&
                    e.addEventListener("input", () => {
                        const n = parseFloat(e.value),
                            d = [];
                        (isNaN(n) || n < 0
                            ? (e.classList.add("input-error"),
                              d.push("Podaj poprawne dodatnie wartości."))
                            : e.classList.remove("input-error"),
                            updateValidationMsg(t, d.length > 0, d));
                    });
            }, 0));
    else if ("variable" === e)
        ((t.innerHTML =
            '\n            <div class="form-group">\n                <label>Strefy czasowe (Max 8)</label>\n                <div id="zones-list"></div>\n                <button type="button" class="btn btn-sm btn-secondary" onclick="addZoneRow(\'zones-list\')">+ Dodaj Strefę</button>\n            </div>\n        '),
            (window.addZoneRow = addZoneRow),
            DEFAULTS.varZones.forEach((e) => addZoneRow("zones-list", e)));
    else if ("variableX" === e) {
        const e = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"],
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
                    (t.innerHTML = `\n                <h4>${e.toUpperCase()}</h4>\n                <div id="zones-list-${e}"></div>\n                <button type="button" class="btn btn-sm btn-secondary" onclick="addZoneRow('zones-list-${e}')">+ Dodaj Strefę (${e})</button>\n            `),
                    d.appendChild(t),
                    "sob" === e || "nd" === e
                        ? DEFAULTS.varX_Weekend.forEach((t) => addZoneRow(`zones-list-${e}`, t))
                        : DEFAULTS.varX_Work.forEach((t) => addZoneRow(`zones-list-${e}`, t)));
            }));
        const a = document.createElement("div");
        ((a.className = "varx-day-group hidden"), (a.dataset.day = "bulk"));
        const o = e
            .map(
                (e, t) =>
                    `\n            <div style="display:inline-flex; align-items:center; margin-right:12px;">\n                <input type="checkbox" id="bulk-d-${t}" class="bulk-day-check" value="${e}" checked style="cursor:pointer; accent-color: var(--primary-color);">\n                <label for="bulk-d-${t}" style="margin-left:4px; cursor:pointer; font-size:0.9em; color: var(--text-color);">${e.toUpperCase()}</label>\n            </div>\n        `,
            )
            .join("");
        ((a.innerHTML = `\n            <div style="background:var(--bg-secondary, #2b2b2b); border:1px solid var(--border-color, #444); border-radius:6px; padding:15px; margin-bottom:15px;">\n                <h4 style="margin-top:0; color:var(--text-color, #fff); font-size:1em; margin-bottom:10px;">Edycja Zbiorcza</h4>\n                <div style="margin-bottom:15px;">\n                    <small style="display:block; margin-bottom:8px; color:var(--text-muted, #aaa); font-weight:600;">Zastosuj do dni:</small>\n                    <div style="display:flex; flex-wrap:wrap; gap:4px;">\n                        ${o}\n                    </div>\n                </div>\n\n                <div style="border-top:1px solid var(--border-color, #444); margin:10px 0; padding-top:10px;">\n                    <label style="display:block; margin-bottom:8px; font-weight:600; font-size:0.9em; color:var(--text-color, #fff);">Konfiguracja stref (dla zaznaczonych):</label>\n                    <div id="zones-list-bulk"></div>\n                    <button type="button" class="btn btn-sm btn-secondary" onclick="addZoneRow('zones-list-bulk')">+ Dodaj Strefę (Wspólna)</button>\n                </div>\n\n                <div style="text-align:right; margin-top:15px; padding-top:10px; border-top:1px solid var(--border-color, #444); display:flex; justify-content:flex-end; align-items:center; gap:10px;">\n                    <span id="bulk-msg" style="font-size:0.9em; color: #4caf50; opacity:0; transition:opacity 0.3s;"></span>\n                    <button type="button" id="apply-bulk-btn" class="btn btn-primary">Zastosuj zmiany</button>\n                </div>\n            </div>\n        `),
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
            document.getElementById("apply-bulk-btn").addEventListener("click", () => {
                const e = document.querySelectorAll("#zones-list-bulk .variable-zone-row"),
                    t = Array.from(e).map((e) => ({
                        from: e.querySelector(".z-from").value,
                        to: e.querySelector(".z-to").value,
                        price: parseFloat(e.querySelector(".z-price").value),
                    }));
                if (
                    0 === t.length &&
                    !confirm(
                        "Lista stref jest pusta. Czy na pewno chcesz wyczyścić strefy w wybranych dniach?",
                    )
                )
                    return;
                const n = Array.from(document.querySelectorAll(".bulk-day-check:checked")).map(
                    (e) => e.value,
                );
                if (0 === n.length) {
                    const e = document.getElementById("bulk-msg");
                    return (
                        (e.textContent = "Wybierz przynajmniej jeden dzień."),
                        (e.style.color = "#f44336"),
                        (e.style.opacity = "1"),
                        void setTimeout(() => {
                            e.style.opacity = "0";
                        }, 3e3)
                    );
                }
                (n.forEach((e) => {
                    ((document.getElementById(`zones-list-${e}`).innerHTML = ""),
                        t.forEach((t) => {
                            window.addZoneRow(`zones-list-${e}`, t);
                        }),
                        setTimeout(() => {}, 0));
                }),
                    setTimeout(() => {
                        n.forEach((e) => {
                            validateAllCollisions(`zones-list-${e}`);
                        });
                        const e = document.getElementById("bulk-msg");
                        ((e.textContent = `Zaktualizowano dni: ${n.map((e) => e.toUpperCase()).join(", ")}`),
                            (e.style.color = "#4caf50"),
                            (e.style.opacity = "1"),
                            setTimeout(() => {
                                e.style.opacity = "0";
                            }, 3e3));
                    }, 50));
            }));
    }
}
function addZoneRow(e, t = null) {
    const n = document.getElementById(e);
    if (!n || n.children.length >= 8) return;
    const d = document.createElement("div");
    ((d.className = "variable-zone-row zone-row"),
        (d.innerHTML = `\n        <input type="time" class="z-from" value="${t ? escapeHtml(t.from) : "00:00"}">\n        <span>-</span>\n        <input type="time" class="z-to" value="${t ? escapeHtml(t.to) : "00:00"}">\n        <input type="number" class="z-price" step="0.01" value="${t ? escapeHtml(t.price) : ""}" placeholder="Cena" style="width:80px">\n        <button type="button" class="btn-icon zone-del-btn">✕</button>\n    `),
        d.querySelectorAll("input").forEach((t) => {
            t.addEventListener("input", () => validateAllCollisions(e));
        }),
        n.appendChild(d),
        validateAllCollisions(e));
}
window.addZoneRow = addZoneRow;
export function openTariffModal(e = null) {
    const t = document.getElementById("tariff-modal");
    if (
        (document.getElementById("modal-container").classList.remove("hidden"),
        t.classList.remove("hidden"),
        !e)
    ) {
        const e = document.querySelector('.tariff-opt[data-type="fixed"]');
        return void (e && e.click());
    }
    const n = document.querySelector(`.tariff-opt[data-type="${e.type}"]`);
    if (
        (n &&
            (document.querySelectorAll(".tariff-opt").forEach((e) => e.classList.remove("active")),
            n.classList.add("active"),
            populateTariffConfig(e.type)),
        "variable" === e.type)
    ) {
        const t = document.getElementById("zones-list");
        t &&
            ((t.innerHTML = ""),
            e.zones.forEach((e) => {
                addZoneRow("zones-list", e);
            }),
            setTimeout(() => validateAllCollisions("zones-list"), 50));
    } else if ("variableX" === e.type)
        Object.keys(e.days).forEach((t) => {
            const n = document.getElementById(`zones-list-${t}`);
            n &&
                ((n.innerHTML = ""),
                e.days[t].forEach((e) => {
                    addZoneRow(`zones-list-${t}`, e);
                }),
                setTimeout(() => validateAllCollisions(`zones-list-${t}`), 50));
        });
    else if ("fixed" === e.type) {
        const t = document.getElementById("fixed-price");
        t && (t.value = e.price);
    }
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
export function validateDeviceForm() {
    const e = document.getElementById("dev-name"),
        t = document.getElementById("dev-power"),
        n = document.getElementById("dev-qty"),
        d = e.value.trim(),
        a = t.value,
        o = n.value,
        l = [];
    (d
        ? e.classList.remove("input-error")
        : (l.push("Podaj nazwę urządzenia."), e.classList.add("input-error")),
        "" === a || a < 0
            ? (l.push("Podaj prawidłową moc (W)."), t.classList.add("input-error"))
            : t.classList.remove("input-error"),
        "" === o || o < 1
            ? (l.push("Ilość musi być min. 1."), n.classList.add("input-error"))
            : n.classList.remove("input-error"),
        validateAllCollisions("schedule-list"));
    const i = document.querySelector("#schedule-list > .validation-msg");
    return (
        updateValidationMsg(document.querySelector("#device-modal .modal-body"), l.length > 0, l),
        0 === l.length && (!i || i.classList.contains("hidden"))
    );
}
function addScheduleRow(e = null) {
    const t = document.getElementById("schedule-list");
    if (t.querySelectorAll(".schedule-row").length >= 6) return;
    const n = document.createElement("div");
    n.className = "schedule-row";
    const d = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"],
        // first row defaults to the whole week; further rows start unchecked so
        // they don't instantly collide with existing schedules
        a = e ? e.days : t.querySelectorAll(".schedule-row").length > 0 ? [] : d,
        o = d
            .map(
                (e, t) =>
                    `\n        <input type="checkbox" id="d-${Date.now()}-${t}" class="day-check" value="${e}" ${a.includes(e) ? "checked" : ""}>\n        <label for="d-${Date.now()}-${t}" class="day-label">${e}</label>\n    `,
            )
            .join("");
    n.innerHTML = `\n        <div style="flex:1">\n            <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">\n                <input type="time" class="s-from" value="${e ? escapeHtml(e.from) : "00:00"}">\n                <span>-</span>\n                <input type="time" class="s-to" value="${e ? escapeHtml(e.to) : "00:00"}">\n                <button type="button" class="btn-icon schedule-del-btn">✕</button>\n            </div>\n            <div class="day-selector">\n                ${o}\n            </div>\n        </div>\n    `;
    const l = Date.now() + Math.random().toString().slice(2, 5);
    (n.querySelectorAll('input[type="checkbox"]').forEach((e, t) => {
        const n = `cb-${l}-${t}`;
        ((e.id = n),
            e.nextElementSibling.setAttribute("for", n),
            e.addEventListener("change", () => {
                validateAllCollisions("schedule-list");
            }));
    }),
        n.querySelectorAll('input[type="time"]').forEach((e) => {
            e.addEventListener("input", () => {
                validateAllCollisions("schedule-list");
            });
        }),
        t.appendChild(n),
        validateAllCollisions("schedule-list"));
}
function escapeHtml(s) {
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
export function renderDeviceList(e = [], t = null) {
    const n = document.getElementById("device-list");
    ((e && 0 !== e.length) || (e = DeviceState.getAll()),
        (n.innerHTML = e.length ? "" : '<div class="empty-state">Brak urządzeń.</div>'));
    const d = TariffState.get();
    e.forEach((e) => {
        const a = calculateDeviceStats(e, d, t);
        let o, l, i;
        t
            ? ((i = "range" === t.type ? "Okres:" : "Miesiąc:"),
              (o = e.qty > 0 ? a.monthKw / e.qty : 0),
              (l = e.qty > 0 ? a.monthCost / e.qty : 0))
            : ((i = "30 dni:"),
              (o = 30 * (e.qty > 0 ? a.dailyKw / e.qty : 0)),
              (l = 30 * (e.qty > 0 ? a.dailyCost / e.qty : 0)));
        const s = o,
            c = l,
            r = e.schedule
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
                    <span class="fin-label${muted ? " text-muted" : ""}">${label}</span>
                    <span class="fin-val nowrap">${wrap(`${kwh.toFixed(2)} kWh`)}</span>
                    <span class="fin-val fin-price nowrap">${wrap(`${cost.toFixed(2)} zł`)}</span>
                </div>`;
        };
        // With a single unit the "1 szt" row IS the total, so it takes the
        // brighter/bold total styling instead of the muted per-unit look.
        const finRows =
            e.qty > 1
                ? finRow("1 szt:", s, c, { muted: true }) +
                  finRow(`Razem (${e.qty}):`, o * e.qty, l * e.qty, { total: true })
                : finRow("1 szt:", s, c, { total: true });
        let u = `
            <div class="dev-financials">
                <div class="fin-header">
                    Podsumowanie urządzenia (${i.replace(":", "")}):
                </div>
                ${finRows}
            </div>
        `;
        ((m.innerHTML = `\n            <div class="dev-info">\n                <h4>${escapeHtml(e.name)}</h4>\n                <div class="dev-meta">${Number(e.power)}W x ${Number(e.qty)} szt | ${e.schedule.length} harmonogramów</div>\n                <div class="dev-schedule-list" style="margin-top: 6px;">\n                    ${r}\n                </div>\n            </div>\n\n            ${u}\n\n            <div class="dev-actions non-printable">\n                <button class="btn btn-sm btn-secondary edit-btn">Edytuj</button>\n                <button class="btn btn-sm btn-danger del-btn">Usuń</button>\n            </div>\n        `),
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
    (e || (e = { dayKw: 0, dayCost: 0, monthKw: 0, monthCost: 0, yearKw: 0, yearCost: 0 }),
        (document.getElementById("daily-cost").textContent = e.dayCost.toFixed(2) + " zł"),
        (document.getElementById("daily-kwh").textContent = e.dayKw.toFixed(2) + " kWh"),
        (document.getElementById("monthly-cost").textContent = e.monthCost.toFixed(2) + " zł"),
        (document.getElementById("monthly-kwh").textContent = e.monthKw.toFixed(2) + " kWh"),
        (document.getElementById("yearly-cost").textContent = e.yearCost.toFixed(2) + " zł"),
        (document.getElementById("yearly-kwh").textContent = e.yearKw.toFixed(2) + " kWh"));
}
function formatTime(e) {
    if (e >= 1440) return "00:00";
    const t = Math.floor(e / 60),
        n = e % 60;
    return `${String(t).padStart(2, "0")}:${String(n).padStart(2, "0")}`;
}
function parseTime(e) {
    if (!e) return -1;
    const [t, n] = e.split(":").map(Number);
    return 60 * t + n;
}
function getRanges(e) {
    const t = e.querySelector(".z-from, .s-from"),
        n = e.querySelector(".z-to, .s-to");
    if (!t || !n) return [];
    const d = parseTime(t.value),
        a = parseTime(n.value);
    return -1 === d || -1 === a
        ? []
        : 0 === d && 0 === a
          ? [{ s: 0, e: 1440, row: e }]
          : d > a
            ? [
                  { s: d, e: 1440, row: e },
                  { s: 0, e: a, row: e },
              ]
            : [{ s: d, e: a, row: e }];
}
function validateAllCollisions(e) {
    const t = document.getElementById(e);
    if (!t) return;
    let n = Array.from(t.children).filter(
        (e) => e.classList.contains("zone-row") || e.classList.contains("schedule-row"),
    );
    n.forEach((e) => {
        e.querySelectorAll("input").forEach((e) => e.classList.remove("input-error"));
    });
    let a = !1,
        o = [];
    const addMsg = (m) => {
        (o.includes(m) || o.push(m), (a = !0));
    };
    const d = [];
    n.forEach((e) => {
        let t = ["all"];
        const n = e.querySelectorAll(".day-check:checked");
        if (n.length > 0) t = Array.from(n).map((e) => e.value);
        else if (e.classList.contains("schedule-row")) {
            t = [];
            addMsg("Zaznacz dni tygodnia w każdej strefie godzin.");
        }
        const fromInput = e.querySelector(".z-from, .s-from"),
            toInput = e.querySelector(".z-to, .s-to");
        if (
            fromInput &&
            toInput &&
            fromInput.value &&
            fromInput.value === toInput.value &&
            "00:00" !== fromInput.value
        ) {
            fromInput.classList.add("input-error");
            toInput.classList.add("input-error");
            addMsg("Godziny od–do nie mogą być identyczne (zakres 0h).");
        }
        getRanges(e).forEach((r) => {
            d.push({ ...r, days: t });
        });
    });
    for (let e = 0; e < d.length; e++)
        for (let t = e + 1; t < d.length; t++) {
            const n = d[e],
                l = d[t];
            if (n.row === l.row) continue;
            (n.days.includes("all") ||
                l.days.includes("all") ||
                n.days.some((e) => l.days.includes(e))) &&
                n.s < l.e &&
                l.s < n.e &&
                (n.row
                    .querySelectorAll('input[type="time"]')
                    .forEach((e) => e.classList.add("input-error")),
                l.row
                    .querySelectorAll('input[type="time"]')
                    .forEach((e) => e.classList.add("input-error")),
                (a = !0),
                o.includes("Konflikt godzin!") || o.push("Konflikt godzin!"));
        }
    if (e.startsWith("zones-list"))
        if (
            (n.forEach((e) => {
                const t = e.querySelector(".z-price");
                t &&
                    "" === t.value &&
                    (t.classList.add("input-error"),
                    (a = !0),
                    o.includes("Brak ustalonej ceny!") || o.push("Brak ustalonej ceny!"));
            }),
            d.sort((e, t) => e.s - t.s),
            d.length > 0)
        ) {
            let e = 0,
                t = [];
            d[0].s > 0 ? (t.push(`00:00 - ${formatTime(d[0].s)}`), (e = d[0].e)) : (e = d[0].e);
            for (let n = 1; n < d.length; n++) {
                const a = d[n];
                (a.s > e && t.push(`${formatTime(e)} - ${formatTime(a.s)}`), a.e > e && (e = a.e));
            }
            (e < 1440 && t.push(`${formatTime(e)} - 00:00`),
                t.length > 0 && ((a = !0), o.push(`Luki: ${t.join(", ")}`)));
        } else ((a = !0), o.push("Brak stref."));
    updateValidationMsg(t, a, o);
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
            ? ((d.innerHTML = `\n            <span class="val-icon">⚠️</span>\n            <span class="val-text">${n.join("<br>")}</span>\n        `),
              d.classList.remove("hidden"))
            : (d.classList.add("hidden"), (d.innerHTML = "")));
}
