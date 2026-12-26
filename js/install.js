import { notify } from "./notice.js";

export function setupInstall() {
    const { serviceWorker } = navigator;
    if (!serviceWorker || !window.isSecureContext) return;
    let controlled = !!serviceWorker.controller;
    serviceWorker.addEventListener("controllerchange", () => {
        if (controlled) notify("Jest nowa wersja kalkulatora. Odśwież stronę, aby jej użyć.", { kind: "info", id: "version" });
        controlled = true;
    });
    serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
