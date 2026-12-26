import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const inFolder = (dir) => readdirSync(new URL(`${dir}/`, root)).map((f) => `${dir}/${f}`);

export function stamped() {
    const files = ["index.html", "manifest.webmanifest", ...["css", "img", "js"].flatMap(inFolder)].sort(),
        hash = createHash("sha256");
    for (const f of files) {
        const body = readFileSync(new URL(f, root));
        hash.update(f + "\0").update(f.endsWith(".png") ? body : body.toString("utf8").replace(/\r\n/g, "\n"));
    }
    const list = files.map((f) => `    "${f === "index.html" ? "./" : f}",\n`).join("");
    return readFileSync(new URL("sw.js", root), "utf8")
        .replace(/\r\n/g, "\n")
        .replace(/const BUILD = ".*";/, `const BUILD = "${hash.digest("hex").slice(0, 16)}";`)
        .replace(/const FILES = \[[^\]]*\];/, `const FILES = [\n${list}];`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    writeFileSync(new URL("sw.js", root), stamped());
    console.log("sw.js is up to date");
}
