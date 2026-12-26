import { TariffState, DeviceState, PeriodState, SlotState, KEYS, commit, ensureFresh } from "./state.js";
import { normalizeImport, RuleError } from "./rules.js";
import { isoDate } from "./calendar.js";
import { notify } from "./notice.js";
import { openDialog, closeDialog } from "./dialog.js";
import { byId, putMessage } from "./dom.js";
import { hasUnsavedWork, askBeforeReplace } from "./slots.js";
import { escapeHtml } from "./format.js";
import { linkFor, hasLink, readLink } from "./link.js";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const FROM_FILE = { bad: "Błąd importu", ok: "Zaimportowano pomyślnie!", noun: "pliku" };
const FROM_LINK = { bad: "Nie wczytano linku", ok: "Wczytano wyliczenie z linku.", noun: "linku" };

let renderAll = () => {};
let pendingCopy = null;

export function setupTransfer(render) {
    renderAll = render;
    byId("export-btn").addEventListener("click", openExport);
    byId("export-close-btn").addEventListener("click", () => closeDialog());
    byId("export-current-btn").addEventListener("click", () => {
        download("kwh-config", current());
        closeDialog();
    });
    byId("export-all-btn").addEventListener("click", () => {
        download("kwh-kopia", { format: "kwh-backup", version: 1, ...current(), slots: SlotState.getAll() });
        closeDialog();
    });
    byId("export-link-btn").addEventListener("click", copyLink);
    byId("import-btn-trigger").addEventListener("click", () => byId("import-file").click());
    byId("import-file").addEventListener("change", importFile);
    byId("import-cancel-btn").addEventListener("click", () => closeDialog());
    byId("import-confirm-btn").addEventListener("click", applyCopy);
    window.addEventListener("hashchange", openLink);
}

const current = () => ({ tariff: TariffState.get(), devices: DeviceState.getAll(), period: PeriodState.get() });

function openExport() {
    putMessage(byId("export-error"), "");
    byId("export-link-row").classList.add("hidden");
    byId("export-done").textContent = "";
    byId("export-all-note").textContent = SlotState.getAll().some(Boolean)
        ? "Bieżące wyliczenie i wszystkie profile w jednym pliku."
        : "Nie masz jeszcze zapisanych profili, więc plik będzie taki sam jak wyżej.";
    openDialog("export-modal", { initial: "#export-current-btn" });
}

function download(name, data) {
    const now = new Date(),
        url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })),
        a = document.createElement("a");
    a.href = url;
    a.download = `${name}-${isoDate({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() })}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function copyLink() {
    const field = byId("export-link");
    putMessage(byId("export-error"), "");
    byId("export-done").textContent = "";
    try {
        field.value = await linkFor(current(), location.href);
    } catch (e) {
        byId("export-link-row").classList.add("hidden");
        return void putMessage(byId("export-error"), e instanceof RuleError ? e.message : "Nie udało się zrobić linku.");
    }
    byId("export-link-row").classList.remove("hidden");
    field.focus();
    field.select();
    try {
        await navigator.clipboard.writeText(field.value);
        byId("export-done").textContent = "Link skopiowany.";
    } catch {
        byId("export-done").textContent = "Skopiuj zaznaczony link (Ctrl+C).";
    }
}

function importFailed(from, msg, items = []) {
    notify(`${from.bad}: ${msg} Nic nie zmieniono.`, { kind: "error", items, id: "import" });
}

function importFile(ev) {
    const input = ev.target,
        file = input.files && input.files[0];
    if (!file) return;
    input.value = "";
    if (file.size > MAX_IMPORT_BYTES) return void importFailed(FROM_FILE, "plik jest za duży (najwyżej 5 MB).");
    const reader = new FileReader();
    reader.onload = () => {
        let data;
        try {
            data = JSON.parse(String(reader.result ?? ""));
        } catch {
            return void importFailed(FROM_FILE, "to nie jest poprawny plik JSON.");
        }
        offer(data, FROM_FILE);
    };
    reader.onerror = () => importFailed(FROM_FILE, "nie udało się odczytać pliku.");
    reader.readAsText(file);
}

export async function openLink() {
    const { hash } = location;
    if (!hasLink(hash)) return;
    history.replaceState(null, "", location.pathname + location.search);
    try {
        offer(await readLink(hash), FROM_LINK);
    } catch (e) {
        importFailed(FROM_LINK, e.message);
    }
}

function offer(data, from) {
    let r;
    try {
        r = normalizeImport(data);
    } catch (e) {
        return void importFailed(from, e instanceof RuleError ? e.message : `nieprawidłowa zawartość ${from.noun}.`, (e && e.problems) || []);
    }
    if (!ensureFresh()) return;
    if (r.slots && r.slots.some(Boolean)) return void askWhatToLoad(r, from);
    if (!hasUnsavedWork()) return void load(r, from);
    askBeforeReplace({
        text: `Wczytanie ${from.noun} zastąpi je.`,
        save: "wczytaj",
        discard: "Wczytaj bez zapisu",
        run: () => load(r, from),
        returnTo: () => byId("import-btn-trigger"),
    });
}

const hasCurrent = (r) => !!(r.tariff || r.devices);

function askWhatToLoad(r, from) {
    pendingCopy = { r, from };
    const mine = SlotState.getAll(),
        unsaved = hasUnsavedWork();
    const option = (value, checked, title, note) =>
        `<li class="pick-line"><input type="checkbox" id="pick-${value}" value="${value}"${checked ? " checked" : ""}><label for="pick-${value}"><strong>${escapeHtml(title)}</strong>${note ? `<span>${escapeHtml(note)}</span>` : ""}</label></li>`;
    byId("import-choices").innerHTML = [
        hasCurrent(r)
            ? option("current", !unsaved, "Bieżące wyliczenie z pliku", unsaved ? "Zastąpi obecne, którego nie ma w żadnym profilu." : "Zastąpi to, co widać teraz.")
            : "",
        ...r.slots.map((slot, i) =>
            slot ? option(i, !mine[i], `Profil ${i + 1}: ${slot.name}`, mine[i] ? `Zastąpi Twój profil „${mine[i].name}”.` : "To miejsce jest wolne.") : "",
        ),
    ].join("");
    putMessage(byId("import-error"), "");
    openDialog("import-modal", { initial: "#import-choices input", returnTo: () => byId("import-btn-trigger") });
}

function applyCopy() {
    const { r, from } = pendingCopy,
        picked = Array.from(document.querySelectorAll("#import-choices input:checked")).map((x) => x.value);
    if (!picked.length) return void putMessage(byId("import-error"), "Zaznacz, co wczytać.");
    if (!ensureFresh()) return;
    const slots = SlotState.getAll();
    picked.filter((x) => x !== "current").forEach((i) => (slots[i] = r.slots[i]));
    const active = SlotState.getActive(),
        entries = [[KEYS.slots, JSON.stringify(slots)]];
    if (active !== null && picked.includes(String(active))) entries.push([KEYS.active, null]);
    if (picked.includes("current")) load(r, from, entries);
    else finish(commit(entries), r, from, "");
}

function load(r, from, more = []) {
    if (!ensureFresh()) return;
    const entries = [...more.filter(([key]) => key !== KEYS.active)];
    if (r.tariff) entries.push([KEYS.tariff, JSON.stringify(r.tariff)]);
    if (r.devices) entries.push([KEYS.devices, JSON.stringify(r.devices)]);
    if (r.hasPeriod) entries.push([KEYS.period, r.period ? JSON.stringify(r.period) : null]);
    entries.push([KEYS.active, null]);
    finish(commit(entries), r, from, `${r.tariff ? "" : " Taryfa bez zmian."}${r.devices ? "" : " Urządzenia bez zmian."}`);
}

function finish(saved, r, from, kept) {
    closeDialog();
    renderAll();
    const items = [...r.problems, ...r.notes];
    let head = saved ? from.ok : "Wczytano, ale nie udało się zapisać danych w pamięci przeglądarki. Znikną po zamknięciu karty, więc zachowaj plik.";
    head += kept;
    if (items.length) head += " Część danych wymagała poprawek:";
    notify(head, { kind: items.length || !saved ? "warn" : "info", items, id: "import" });
}
