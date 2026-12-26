"use strict";
const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

for (const file of readdirSync(__dirname)
    .filter((f) => f.endsWith(".test.mjs"))
    .sort())
    import(pathToFileURL(join(__dirname, file)).href).catch((err) => {
        console.error(`Could not load ${file}:`, err);
        process.exitCode = 1;
    });
