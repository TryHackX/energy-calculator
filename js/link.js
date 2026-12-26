import { RuleError } from "./rules.js";

const MAX_LINK = 8000;
const MAX_BYTES = 1000000;
const PACKED = "#w=";
const PLAIN = "#j=";

function toBase64(bytes) {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const fromBase64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function readLimited(stream) {
    const parts = [],
        reader = stream.getReader();
    let size = 0;
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
        size += next.value.length;
        if (size > MAX_BYTES) {
            await reader.cancel();
            throw new RuleError("Wyliczenie w linku jest za duże.");
        }
        parts.push(next.value);
    }
    const all = new Uint8Array(size);
    parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
    return all;
}

export async function linkFor(data, base) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    const hash =
        typeof CompressionStream === "function"
            ? PACKED + toBase64(await readLimited(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))))
            : PLAIN + toBase64(bytes);
    const link = base.split("#")[0] + hash;
    if (link.length > MAX_LINK) throw new RuleError("To wyliczenie jest za duże na link. Zapisz je do pliku.");
    return link;
}

export const hasLink = (hash) => hash.startsWith(PACKED) || hash.startsWith(PLAIN);

export async function readLink(hash) {
    try {
        const bytes = fromBase64(hash.slice(PACKED.length));
        if (hash.startsWith(PLAIN)) return JSON.parse(new TextDecoder().decode(bytes));
        if (typeof DecompressionStream !== "function") throw new RuleError("Ta przeglądarka jest za stara, aby otworzyć wyliczenie z linku.");
        return JSON.parse(new TextDecoder().decode(await readLimited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")))));
    } catch (e) {
        if (e instanceof RuleError) throw e;
        throw new RuleError("Link jest niepełny albo uszkodzony.");
    }
}
