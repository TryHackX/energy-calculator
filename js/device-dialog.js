import { DAYS, LIMITS, RuleError, checkDeviceForm, cutText } from "./rules.js";
import { DeviceState, ensureFresh } from "./state.js";
import { decimalText, escapeHtml } from "./format.js";
import { openDialog, closeDialog } from "./dialog.js";
import { byId, isElement, putMessage, pressOne } from "./dom.js";
import { rowsOf, readScheduleRow, validateList, fieldMessage, quietly, resetHost, revealAll, focusFirstInvalid } from "./validation.js";
import { addScheduleRow, removeRow } from "./rows.js";
import { usageText } from "./device-text.js";
import { DEVICE_PRESETS } from "./presets.js";

const FIELDS = ["name", "power", "qty", "duty", "energy", "cycles"];
const COPY = " (kopia)";
const HINTS = {
    power: "Pełna moc przez cały czas w podanych godzinach.",
    duty: "Dla lodówki, grzejnika czy pompy, które same się włączają i wyłączają: ile czasu w podanych godzinach naprawdę pracują.",
    label: "Liczba z etykiety energetycznej albo z instrukcji. Kalkulator rozłoży ją równo na podane godziny.",
};
const field = (name) => byId(`dev-${name}`);
const modeButtons = () => Array.from(document.querySelectorAll(".tariff-opt[data-mode]"));

let mode = "power";

export function setupDeviceDialog() {
    byId("add-device-btn").addEventListener("click", () => openDeviceDialog());
    byId("cancel-device-btn").addEventListener("click", () => closeDialog());
    byId("save-device-btn").addEventListener("click", saveDevice);
    byId("pick-device-btn").addEventListener("click", openPresets);
    byId("cancel-presets-btn").addEventListener("click", () => closeDialog());
    byId("add-schedule-btn").addEventListener("click", () => {
        const row = addScheduleRow();
        if (row) row.querySelector(".s-from").focus();
    });
    byId("schedule-list").addEventListener("click", (e) => {
        const del = isElement(e.target) && e.target.closest(".schedule-del-btn");
        if (del) removeRow(del.closest(".schedule-row"), validateDeviceForm);
    });
    modeButtons().forEach((b) =>
        b.addEventListener("click", () => {
            setMode(b.dataset.mode);
            validateDeviceForm();
        }),
    );
    byId("dev-per").addEventListener("change", () => {
        setMode(mode);
        validateDeviceForm();
    });
    byId("preset-list").addEventListener("click", (e) => {
        const b = isElement(e.target) && e.target.closest("[data-index]");
        if (b) openDeviceDialog({ ...DEVICE_PRESETS[Number(b.dataset.index)], id: "" });
    });
}

function setMode(next) {
    mode = next;
    pressOne(modeButtons(), (b) => b.dataset.mode === mode);
    byId("dev-mode-hint").textContent = HINTS[mode];
    byId("device-usage").classList.toggle("in-pairs", mode === "label");
    byId("device-modal")
        .querySelectorAll("[data-modes]")
        .forEach((el) => el.classList.toggle("hidden", !el.dataset.modes.split(" ").includes(mode)));
    byId("dev-cycles-box").classList.toggle("hidden", mode !== "label" || byId("dev-per").value !== "cycle");
}

export function openDeviceDialog(device = null) {
    const { name = "", power, qty = 1, duty, label, id = "", schedule = null } = device || {};
    byId("device-modal-title").textContent = id ? "Edytuj urządzenie" : "Dodaj urządzenie";
    byId("save-device-btn").dataset.editId = id;
    byId("pick-device-btn").classList.toggle("hidden", !!id);
    field("name").value = name;
    field("power").value = label || power === undefined ? "" : decimalText(power);
    field("qty").value = decimalText(qty);
    field("duty").value = duty === undefined ? "" : decimalText(duty);
    field("energy").value = label ? decimalText(label.kwh) : "";
    field("cycles").value = label && label.per === "cycle" ? decimalText(label.cycles) : "";
    byId("dev-per").value = label ? label.per : "year";
    setMode(label ? "label" : duty === undefined ? "power" : "duty");
    FIELDS.forEach((x) => resetHost(field(x)));
    const list = byId("schedule-list");
    list.replaceChildren();
    resetHost(list);
    showError("");
    if (schedule) schedule.forEach((s) => addScheduleRow(s));
    else addScheduleRow({ from: "00:00", to: "00:00", days: DAYS });
    validateDeviceForm();
    openDialog("device-modal", { initial: "#dev-name", guard: true });
}

export function copyDevice(device) {
    openDeviceDialog({ ...device, id: "", name: cutText(device.name, LIMITS.nameMax - COPY.length).text + COPY });
}

function openPresets() {
    const groups = [...new Set(DEVICE_PRESETS.map((d) => d.group))];
    byId("preset-list").innerHTML = groups
        .map(
            (g) => `
        <section class="preset-group">
            <h3>${g}</h3>
            <div class="preset-items">${DEVICE_PRESETS.map((d, i) =>
                d.group === g
                    ? `<button type="button" class="preset-item" data-index="${i}"><strong>${escapeHtml(d.name)}</strong> <span>${escapeHtml(usageText(d))}</span></button>`
                    : "",
            ).join("")}</div>
        </section>`,
        )
        .join("");
    openDialog("presets-modal", { returnTo: () => byId("add-device-btn") });
}

const readForm = () => ({
    mode,
    ...Object.fromEntries(FIELDS.map((x) => [x, field(x).value])),
    per: byId("dev-per").value,
    schedule: rowsOf(byId("schedule-list")).map(readScheduleRow),
});

export function validateDeviceForm({ submit = false } = {}) {
    const dlg = byId("device-modal");
    if (submit) revealAll(dlg);
    const run = () => {
        const r = checkDeviceForm(readForm());
        FIELDS.forEach((x) => fieldMessage(field(x), r.fields[x]));
        validateList("schedule-list");
        return r.device;
    };
    const device = submit ? quietly(run) : run();
    if (submit && !device) focusFirstInvalid(dlg);
    return device;
}

const showError = (message) => putMessage(byId("device-form-error"), message);

function newDeviceId(list) {
    let id = Date.now();
    while (list.some((d) => d.id === String(id))) id++;
    return String(id);
}

function saveDevice() {
    const device = validateDeviceForm({ submit: true });
    if (!device || !ensureFresh()) return;
    const list = DeviceState.getAll(),
        editId = byId("save-device-btn").dataset.editId,
        old = list.find((d) => d.id === editId);
    if (!old && list.length >= LIMITS.devicesMax) return void showError(`Można dodać najwyżej ${LIMITS.devicesMax} urządzeń.`);
    if (old && old.off) device.off = true;
    try {
        DeviceState.save({ id: editId || newDeviceId(list), ...device });
    } catch (e) {
        return void showError(e instanceof RuleError ? e.message : "Nie udało się zapisać urządzenia.");
    }
    closeDialog();
    document.dispatchEvent(new CustomEvent("kwh-update"));
}
