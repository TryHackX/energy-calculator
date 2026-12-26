import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { VERSION } from "../js/version.js";
import { stamped } from "../tools/stamp.mjs";

const root = new URL("../", import.meta.url);
const text = (path) => readFileSync(new URL(path, root), "utf8");
const scripts = readdirSync(new URL("js/", root)).map((f) => text(`js/${f}`));

test("the page's modules link: every imported name is exported", async () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "document");
    globalThis.document = { addEventListener() {} };
    try {
        await import("../js/app.js");
    } finally {
        if (saved) Object.defineProperty(globalThis, "document", saved);
        else delete globalThis.document;
    }
});

test("every id the scripts ask for exists in the page or in their own templates", () => {
    const all = scripts.join("\n");
    const made = [...(text("index.html") + all).matchAll(/\bid="([^"$]+)"/g), ...all.matchAll(/(?:\.id = |zoneFieldset\(|numberField\()"([^"]+)"/g)];
    const known = new Set(made.map((m) => m[1]));
    const asked = [...all.matchAll(/(?:\$|byId|getElementById)\("([^"]+)"\)|openDialog\("([^"]+)"/g)].map((m) => m[1] || m[2]);
    assert.ok(asked.length > 50);
    assert.deepEqual([...new Set(asked)].filter((id) => !known.has(id)), []);
});

test("no price is written by hand on the page", () => {
    assert.doesNotMatch([text("index.html"), ...scripts].join("\n"), /\d[.,]\d+\s*zł\/kWh/);
});

test("the version shown on the page is the newest one in CHANGELOG.md", () => {
    assert.equal(VERSION, /^## (\d+\.\d+\.\d+)/m.exec(text("CHANGELOG.md"))[1]);
});

test("the offline worker knows every file in its present state (node tools/stamp.mjs)", () => {
    assert.equal(text("sw.js").replace(/\r\n/g, "\n"), stamped());
});

test("the manifest and the page point only at files that exist", () => {
    const manifest = JSON.parse(text("manifest.webmanifest"));
    const linked = [...text("index.html").matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1]);
    for (const file of [...manifest.icons.map((i) => i.src), ...linked]) assert.ok(text(file).length, file);
});
