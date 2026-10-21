// Test reporter for GitHub Actions (.github/workflows/ci.yml). Every failing test becomes an
// "::error" annotation, shown on the workflow run page and in pull requests, so a failure can be
// read without opening the job log; the counts and the failures also go to the job summary.
// Used next to the "spec" reporter:
//   node --test --test-reporter=spec --test-reporter-destination=stdout \
//               --test-reporter=./tests/github-reporter.mjs --test-reporter-destination=stdout tests/
import { appendFileSync } from "node:fs";
import { relative, resolve } from "node:path";

// workflow command escaping (message / property values)
const esc = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const prop = (s) => esc(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

export default async function* githubReporter(source) {
    const run = `Node ${process.version}, TZ=${process.env.TZ || "(not set)"}`;
    const failures = [];
    const stderr = new Map(); // what a test file printed to stderr (e.g. why it could not be loaded)
    const key = (f) => (f ? resolve(f) : "");
    let passed = 0;
    for await (const { type, data } of source) {
        if (type === "test:stderr") stderr.set(key(data.file), (stderr.get(key(data.file)) || "") + data.message);
        if (data && data.nesting === 0 && type === "test:pass") passed++;
        if (type !== "test:fail" || (data.details && data.details.error && data.details.error.failureType === "subtestsFailed"))
            continue;
        const err = data.details && data.details.error;
        let message = String((err && ((err.cause && err.cause.message) || err.message)) || "test failed").trim();
        const printed = stderr.get(key(data.file));
        if (message === "test failed" && printed) message += ":\n" + printed.trim().slice(0, 2000);
        const file = data.file ? relative(process.cwd(), data.file).split("\\").join("/") : "";
        const at = file ? `file=${prop(file)},line=${data.line || 1},col=${data.column || 1},` : "";
        failures.push({ name: data.name, file, line: data.line, message });
        yield `::error ${at}title=${prop(`${data.name} (${run})`)}::${esc(message)}\n`;
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
        const lines = [`### Tests — ${run}`, "", failures.length ? `**${failures.length} failed**, ${passed} passed.` : `All ${passed} passed.`];
        for (const f of failures)
            lines.push(`- \`${f.file}${f.line ? ":" + f.line : ""}\` **${f.name.replace(/\s+/g, " ")}**: ${f.message.split("\n")[0]}`);
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n\n");
    }
}
