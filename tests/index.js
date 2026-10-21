// Entry point for `node --test tests/`. Since Node 21 the test runner treats its arguments as
// paths (globs), and a directory resolves to its index.js — this file. It loads every
// *.test.mjs file of the folder, so the whole suite runs with that one command.
// (`node --test` without arguments finds the same files by their names.)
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
