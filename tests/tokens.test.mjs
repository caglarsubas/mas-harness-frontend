// The one check of the shell: X1 to X11 of the token export's format, S1 to S4 of the repository, M1 to M3 of the media conditions.
// It writes nothing. A failure prints paths and counts only, never a value.
import assert from "node:assert";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import * as dist from "../packages/tokens/dist/tokens.js";
import { resolveMedia } from "../tools/css-media.mjs";
import { exportTokens } from "../tools/token-export.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SOURCE = "tokens/source/tokens.json";
const PROVENANCE = "tokens/source/PROVENANCE.json";
const GENERATOR = "tools/token-export.mjs";
const DIST = "packages/tokens/dist/";
const OUTPUTS = ["tokens.css", "tokens.js", "tokens.d.ts", "MANIFEST.json"];
const TRANSPORT = ["ci/network_canary.py", "ci/run_packet_argv.py", "ci/verify-offline.sh", "ci/warm-source-isolation.sh"];
const PACKET = [
  ".gitignore", ".node-version", "NOTICE", "README.md", "SECURITY.md", ...TRANSPORT, "package.json",
  ...OUTPUTS.map((name) => DIST + name), "tests/tokens.test.mjs", PROVENANCE, SOURCE, "tools/css-media.mjs", GENERATOR,
];
const FIELDS = [
  "closedSetSources", "dark", "family", "glyph", "group", "label", "light", "mirrors", "mirrorsSource", "name", "object", "own",
  "pagesSheet", "pinnedCode", "qualified", "reducedMotion", "renders", "resolvedDark", "resolvedLight", "use", "valueDiverges", "word",
];
const GROUPS = ["surface", "plane", "semantic", "status", "type", "size", "space", "radius", "stroke", "motion", "breakpoint", "edge style"];

const bytes = (path) => readFileSync(ROOT + path);
const text = (path) => bytes(path).toString("utf8");
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const check = (holds, words) => assert.ok(holds === true, words);
// Refused with the program's own words: a crash is no refusal.
const refuses = (act, words, by = "token export: ") => {
  let said = "";
  try { act(); } catch (error) { said = error.message; }
  check(said.startsWith(by), `not refused: ${words}`);
};

// An error from inside may quote what it read, so only the name of the file is told.
const quiet = (name, act) => {
  try { return act(); } catch { return check(false, `${name}: cannot be read or used`); }
};
const json = (path) => quiet(path, () => JSON.parse(text(path)));

const source = json(SOURCE);
const provenance = json(PROVENANCE);
const { tokens } = source;
const plain = tokens.filter((token) => token.group !== "breakpoint");
const statuses = tokens.filter((token) => token.group === "status");
const modes = statuses.filter((token) => token.family === "mode");
const changesInDark = plain.filter((token) => token.dark !== token.light);
const slowed = tokens.filter((token) => "reducedMotion" in token);
const named = (name) => tokens.find((token) => token.name === name);

const generate = (from = bytes(SOURCE), about = bytes(PROVENANCE)) => exportTokens(from, { provenance: about, generator: bytes(GENERATOR) });
// The outputs of a changed source, with a provenance that fits it.
function generateFrom(change) {
  const changed = structuredClone(source);
  change(changed);
  const raw = Buffer.from(JSON.stringify(changed));
  return generate(raw, Buffer.from(JSON.stringify({ ...provenance, sourceSha256: sha256(raw), tokenCount: changed.tokens.length })));
}

// The declarations of the one block that starts with these lines, as [property, value].
function block(css, start) {
  const parts = css.split(`${start} {\n`);
  check(parts.length === 2, `${DIST}tokens.css: ${parts.length - 1} blocks where 1 is expected`);
  return parts[1].slice(0, parts[1].indexOf("\n}")).split("\n").map((line) => {
    const place = line.indexOf(": ");
    return [line.slice(0, place).trim(), line.slice(place + 2).replace(/;$/u, "")];
  });
}
const css = text(`${DIST}tokens.css`);
const LIGHT = "do not edit */\n:root";
const DARK_BY_SYSTEM = "@media (prefers-color-scheme: dark) {\n:root:not([data-theme=\"light\"])";
const DARK_BY_CHOICE = "}\n:root[data-theme=\"dark\"]";
const REDUCED = "@media (prefers-reduced-motion: reduce) {\n:root";

test("X1 the source is the one that PROVENANCE names", () => {
  check(same(Object.keys(provenance).sort(), ["bridgeCommit", "bridgePath", "schemaVersion", "sourceSchema", "sourceSha256", "tokenCount"]), `${PROVENANCE}: ${Object.keys(provenance).length} members`);
  check(provenance.schemaVersion === "planeon.r15.token-provenance/v1" && provenance.bridgePath === "design/tokens/tokens.json", `${PROVENANCE}: schema or bridge path`);
  check(source.schema === "design-ux.tokens/v1" && provenance.sourceSchema === source.schema, `${SOURCE}: schema`);
  check(sha256(bytes(SOURCE)) === provenance.sourceSha256, `${SOURCE}: digest`);
  check(/^[0-9a-f]{40}$/u.test(provenance.bridgeCommit), `${PROVENANCE}: bridge commit`);
  check(provenance.tokenCount === tokens.length, `${PROVENANCE}: token count, source has ${tokens.length}`);
  refuses(() => generate(Buffer.concat([bytes(SOURCE), Buffer.from("\n")])), "a source with another digest");
  refuses(() => generate(bytes(SOURCE), Buffer.from(JSON.stringify({ ...provenance, bridgeCommit: provenance.sourceSha256 }))), "a file digest as commit");
});

test("X2 the committed outputs are what the generator makes", () => {
  const made = quiet(SOURCE, () => generate());
  check(same(Object.keys(made), OUTPUTS), `${Object.keys(made).length} outputs`);
  for (const name of OUTPUTS) check(Buffer.from(made[name]).equals(bytes(DIST + name)), `${DIST}${name}: differs from the generated one`);
  const manifest = json(`${DIST}MANIFEST.json`);
  check(same(Object.keys(manifest), ["format", "sourceSchema", "sourceSha256", "bridgeCommit", "generator", "counts", "outputs"]), `MANIFEST.json: ${Object.keys(manifest).length} members`);
  check(manifest.format === "r15.token-export/v1" && manifest.sourceSchema === source.schema, "MANIFEST.json: format or schema");
  check(manifest.sourceSha256 === provenance.sourceSha256 && manifest.bridgeCommit === provenance.bridgeCommit, "MANIFEST.json: source");
  check(same(manifest.generator, { path: GENERATOR, sha256: sha256(bytes(GENERATOR)) }), "MANIFEST.json: generator");
  check(same(Object.keys(manifest.outputs), OUTPUTS.slice(0, 3).map((name) => DIST + name)), `MANIFEST.json: ${Object.keys(manifest.outputs).length} outputs`);
  for (const [path, digest] of Object.entries(manifest.outputs)) check(sha256(bytes(path)) === digest, `MANIFEST.json: digest of ${path}`);
  const counts = {};
  for (const { group } of tokens) counts[group] = (counts[group] ?? 0) + 1;
  check(same(manifest.counts, counts), `MANIFEST.json: ${Object.keys(manifest.counts).length} groups, source has ${Object.keys(counts).length}`);
});

test("X3 every token but the breakpoints stands once in :root, in the source's order and form", () => {
  const [scheme, ...lines] = block(css, LIGHT);
  check(same(scheme, ["color-scheme", "light"]), "tokens.css: color-scheme of :root");
  check(same(lines, plain.map(({ name, light }) => [name, light])), `tokens.css: ${lines.length} names in :root, source has ${plain.length}`);
  check(new Set(lines.map(([name]) => name)).size === plain.length, "tokens.css: a name stands twice");
  check(same(dist.tokenNames, plain.map(({ name }) => name)), `tokens.js: ${dist.tokenNames.length} names, source has ${plain.length}`);
  check(css.split("{").length === 7 && css.split("}").length === 7, `tokens.css: ${css.split("{").length - 1} blocks and media conditions where 6 are expected`);
  check(!css.includes("--bp-"), "tokens.css: a breakpoint as custom property");
  check(dist.cssVar(plain[0].name) === `var(${plain[0].name})`, "tokens.js: cssVar");
  refuses(() => dist.cssVar("--bp-medium"), "cssVar of a breakpoint", "not a token");
  refuses(() => generateFrom((changed) => { changed.tokens.push(changed.tokens[0]); }), "a name that stands twice");
});

test("X4 every reference names a token, and none leads back to itself", () => {
  const next = new Map(plain.map(({ name, light, dark, reducedMotion }) => [name, [...`${light} ${dark} ${reducedMotion}`.matchAll(/var\(\s*([^\s,)]*)/giu)].map((found) => found[1])]));
  let open = 0;
  let circles = 0;
  const follow = (name, way) => {
    if (way.includes(name)) circles += 1;
    else if (!next.has(name)) open += 1;
    else for (const one of next.get(name)) follow(one, [...way, name]);
  };
  for (const name of next.keys()) follow(name, []);
  check(open === 0 && circles === 0, `${SOURCE}: ${open} references without a token, ${circles} circles`);
  const point = (from, to) => (changed) => { const token = changed.tokens.find((one) => one.name === from); token.light = `var(${to})`; token.dark = token.light; };
  refuses(() => generateFrom(point("--ok", "--nowhere")), "a reference without a token");
  refuses(() => generateFrom(point("--ok", "--bp-medium")), "a reference to a breakpoint, which tokens.css does not hold");
  for (const field of ["light", "dark", "reducedMotion"]) {
    refuses(() => generateFrom((changed) => { changed.tokens.find((one) => one.name === "--ok")[field] = "VAR( --nowhere )"; }), `a reference without a token, in capitals, in ${field}`);
  }
  refuses(() => generateFrom((changed) => { point("--ok", "--ink")(changed); point("--ink", "--ok")(changed); }), "a circle");
});

test("X5 both dark blocks hold exactly what changes in the dark", () => {
  const bySystem = block(css, DARK_BY_SYSTEM);
  check(same(bySystem, [["color-scheme", "dark"], ...changesInDark.map(({ name, dark }) => [name, dark])]), `tokens.css: ${bySystem.length - 1} dark values, source has ${changesInDark.length}`);
  const raw = (start) => css.split(`${start} {\n`)[1].split("\n}")[0];
  check(raw(DARK_BY_SYSTEM) === raw(DARK_BY_CHOICE), "tokens.css: the two dark blocks differ");
  check(!changesInDark.some(({ group }) => group === "status"), `${SOURCE}: a status changes in the dark`);
});

test("X6 every status has its word, sign and family, and failure modes stand apart", () => {
  const lacking = statuses.filter(({ word, glyph, family }) => !word || !glyph || !family).length;
  check(lacking === 0, `${SOURCE}: ${lacking} statuses lack a word, sign or family`);
  const keys = Object.keys(dist.statusRegistry);
  check(same(keys, statuses.map(({ qualified }) => qualified)), `tokens.js: ${keys.length} status keys, source has ${statuses.length}`);
  for (const { name, object, word, glyph, family, label, qualified } of statuses) {
    check(same(dist.statusRegistry[qualified], { cssVar: `var(${name})`, object, word, glyph, family, label }), "tokens.js: an entry of the status registry");
  }
  const types = text(`${DIST}tokens.d.ts`);
  const union = (name) => [...types.split(`export type ${name} =`)[1].split(";")[0].matchAll(/"([^"]+)"/gu)].map((found) => found[1]);
  check(same(union("FailureModeKey"), modes.map(({ qualified }) => qualified)), `tokens.d.ts: ${union("FailureModeKey").length} failure modes, source has ${modes.length}`);
  check(same(union("StatusKey"), statuses.filter((one) => !modes.includes(one)).map(({ qualified }) => qualified)), `tokens.d.ts: ${union("StatusKey").length} statuses`);
  // The program's constants are compared with the source in X3, X8, X11 and M1; the types say the same.
  const declared = (name) => quiet(`${DIST}tokens.d.ts`, () => {
    const [, body, end] = /^([^]*?\n)([\]}]);\n/u.exec(types.split(`export declare const ${name}: `)[1]);
    return JSON.parse((body.replace(/^readonly /u, "").replace(/readonly "?([\w-]+)"?: /gu, "\"$1\": ").replace(/;(?=[ \n])/gu, ",") + end).replace(/,(?=\s*[\]}])/gu, ""));
  });
  for (const name of ["tokenNames", "px", "motion", "breakpoints"]) check(same(declared(name), dist[name]), `tokens.d.ts: ${name} is not what tokens.js holds`);
  check(modes.length > 0 && modes.every(({ object }) => object === null), `${SOURCE}: a failure mode has an object`);
  refuses(() => generateFrom((changed) => { delete changed.tokens.find(({ group }) => group === "status").glyph; }), "a status without a sign");
  refuses(() => generateFrom((changed) => { const [one, two] = changed.tokens.filter(({ group }) => group === "status"); two.qualified = one.qualified; }), "two statuses with one key");
});

test("X7 nothing points outside", () => {
  const outside = /url\(|@import|https?:/iu;
  const values = tokens.filter((token) => outside.test(JSON.stringify(token))).length;
  check(values === 0, `${SOURCE}: ${values} tokens point outside`);
  for (const name of OUTPUTS) check(!outside.test(text(DIST + name)), `${DIST}${name}: points outside`);
  const wrong = [
    "url(x.png)", "@import 'x'", "http" + "://x", "red; } body { color: red", "red */",
    "rgba(1, 2, 3", "rgba(1, 2, 3))", "[a", "a]", "([)]", "\"Inter", "'Inter", "\"Inter'", "red !important", "red\f",
  ];
  for (const field of ["light", "dark", "reducedMotion"]) {
    wrong.forEach((value, place) => refuses(() => generateFrom((changed) => { changed.tokens.find(({ name }) => name === "--ok")[field] = value; }), `value ${place + 1} of ${wrong.length} in ${field}`));
  }
});

test("X8 the two sizes for a finger and a pointer are there", () => {
  for (const name of ["--tap", "--target-min"]) {
    check(/^\d+px$/u.test(named(name)?.light ?? ""), `${SOURCE}: a size for pressing`);
    check(dist.px[name] === Number.parseInt(named(name).light, 10), "tokens.js: a size for pressing");
  }
  const measured = tokens.filter(({ group }) => ["size", "space", "radius", "stroke"].includes(group));
  check(same(dist.px, Object.fromEntries(measured.map(({ name, light }) => [name, Number.parseFloat(light)]))), `tokens.js: ${Object.keys(dist.px).length} px values, source has ${measured.length}`);
  refuses(() => generateFrom((changed) => { changed.tokens.find(({ name }) => name === "--tap").light = "3rem"; }), "a size that is not in px");
});

test("X9 an unknown field or group stops the generator", () => {
  check(same([...new Set(tokens.flatMap((token) => Object.keys(token)))].sort(), FIELDS), `${SOURCE}: its fields are not the ${FIELDS.length} known ones`);
  check(same([...new Set(tokens.map(({ group }) => group))].sort(), [...GROUPS].sort()), `${SOURCE}: its groups are not the ${GROUPS.length} known ones`);
  refuses(() => generateFrom((changed) => { changed.tokens[0].shadow = "none"; }), "an unknown field");
  refuses(() => generateFrom((changed) => { changed.tokens[0].group = "shadow"; }), "an unknown group");
  const off = tokens.filter(({ pagesSheet }) => pagesSheet === false);
  check(off.length > 0 && off.every(({ name, group }) => group === "breakpoint" || dist.tokenNames.includes(name)), "tokens.js: pagesSheet has left a token out");
});

test("X10 the outputs are plain text without a time", () => {
  for (const name of OUTPUTS) {
    const raw = bytes(DIST + name);
    const words = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(raw);
    check(!words.startsWith("\uFEFF") && !words.includes("\r") && words.endsWith("\n"), `${DIST}${name}: byte order mark or line ends`);
    check(!/\d{4}-\d{2}-\d{2}|\d{2}:\d{2}:\d{2}/u.test(words), `${DIST}${name}: a time`);
  }
});

test("X11 less motion for who asks for it", () => {
  const lines = block(css, REDUCED);
  check(slowed.length > 0 && same(lines, slowed.map(({ name, reducedMotion }) => [name, reducedMotion])), `tokens.css: ${lines.length} values for less motion, source has ${slowed.length}`);
  check(!("reducedMotion" in named("--ease-standard")), `${SOURCE}: the curve has a value for less motion`);
  const ms = (value) => Number.parseFloat(value);
  const [fast, base] = [named("--motion-fast"), named("--motion-base")];
  check(same(dist.motion, { fastMs: ms(fast.light), baseMs: ms(base.light), reducedFastMs: ms(fast.reducedMotion), reducedBaseMs: ms(base.reducedMotion), ease: named("--ease-standard").light }), "tokens.js: motion");
});

test("S1 this is the Node that the repository names", () => {
  check(text(".node-version") === "24.20.0\n", ".node-version");
  check(process.version === `v${text(".node-version").trim()}`, "the running Node is another version");
});

test("S2 package.json names no package and no script", () => {
  const known = { name: "mas-harness-frontend", version: "0.0.0", private: true, type: "module", engines: { node: "24.20.0" } };
  check(same(json("package.json"), known), "package.json: its members");
});

// Imports of anything but Node and this repository's own files.
const foreign = (words) => [...words.matchAll(/(?:^|;)\s*(?:import|export)\b[^"']*?from\s*["']([^"']+)["']|(?:^|;)\s*import\s*["']([^"']+)["']|\bimport\s*\(/gmu)].filter((one) => !/^(?:node:|\.\.?\/)/u.test(one[1] ?? one[2] ?? "")).length;

test("S3 the tree holds the packet's files and LICENSE, nothing else", () => {
  const found = [];
  let links = 0;
  const walk = (folder) => {
    for (const entry of readdirSync(ROOT + folder, { withFileTypes: true })) {
      const path = folder + entry.name;
      if (path === ".git") continue;
      if ([".github", "node_modules"].includes(entry.name)) found.push(path); // also an empty one
      else if (entry.isDirectory()) walk(`${path}/`);
      else if (entry.isFile()) found.push(path);
      else links += 1;
    }
  };
  walk("");
  const known = [...PACKET, "LICENSE"];
  const more = found.filter((path) => !known.includes(path));
  const less = known.filter((path) => !found.includes(path));
  check(PACKET.length === 19 && links === 0 && more.length === 0 && less.length === 0, `${links} links or special files, ${more.length} files too many, ${less.length} missing`);
  check(["import x from \"y\"", "  import { x } from 'fs'", "import 'y'", "export * from 'y'"].every((line) => foreign(line) === 1) && foreign("import x from 'node:fs'") === 0, "this check misses a planted import");
  for (const path of PACKET.filter((one) => /\.m?js$/u.test(one))) {
    check(foreign(text(path)) === 0, `${path}: ${foreign(text(path))} imports from outside`);
  }
});

const LEGACY_PREFIX = "3367f5675f6a2486";
function privacyHits(words, prefix = LEGACY_PREFIX, names = {}) {
  const low = words.toLowerCase();
  let hits = 0;
  for (const [length, digests] of Object.entries(names)) {
    for (let place = 0; place + Number(length) <= low.length; place += 1) if (digests.includes(sha256(low.slice(place, place + Number(length))))) hits += 1;
  }
  return {
    names: hits,
    legacyTerm: [...low.matchAll(/(?<![a-z])[a-z]{7}(?![a-z])/gu)].filter(([word]) => sha256(word).startsWith(prefix)).length,
    absolutePaths: [...words.matchAll(/(?<![A-Za-z0-9_.~-])\/(?:Users|home|private|root)\//gu)].length,
    emails: [...words.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu)].length,
  };
}

test("S4 no file tells about a person or a computer", () => {
  const file = process.env.R15_NAME_DIGESTS;
  const names = file ? quiet("R15_NAME_DIGESTS", () => JSON.parse(readFileSync(file, "utf8"))) : {};
  check(Object.entries(names).every(([length, all]) => /^[1-9][0-9]?$/u.test(length) && Array.isArray(all) && all.length > 0 && all.every((one) => /^[0-9a-f]{64}$/u.test(one))), "R15_NAME_DIGESTS: shape");
  for (const path of PACKET.filter((one) => !TRANSPORT.includes(one))) {
    const hits = privacyHits(text(path), LEGACY_PREFIX, names);
    check(Object.values(hits).every((count) => count === 0), `${path}: ${JSON.stringify(hits)}`);
  }
  // The scanner itself, on made-up words that are put together here so that this file stays clean.
  const planted = ["Example:", ["", "home", "somebody", ""].join("/"), ["somebody", "example.org"].join("@"), "nobody"].join(" ");
  check(same(privacyHits(planted, sha256("example").slice(0, 16), { 6: [sha256("nobody")] }), { names: 1, legacyTerm: 2, absolutePaths: 1, emails: 1 }), "the scanner misses a planted word");
  // Nor does a failure quote a file that cannot be read.
  let said = "";
  try { quiet("a file", () => JSON.parse("nobody")); } catch (error) { said = error.message; }
  check(said === "a file: cannot be read or used", "a failure says more than a path");
});

const { breakpoints } = dist;
const medium = "@media (--bp-medium) { .a { color: red; } }";
const wide = "@media (--bp-wide) { .a { color: blue; } }";

test("M1 named breakpoints become the smallest widths, smallest first", () => {
  const found = tokens.filter(({ group }) => group === "breakpoint").map(({ name, light }) => ({ name: name.slice(5), px: Number.parseInt(light, 10), query: `(min-width: ${light})` })).sort((one, two) => one.px - two.px);
  check(same(breakpoints, found), `tokens.js: ${breakpoints.length} breakpoints, source has ${found.length}`);
  const [first, second] = found.map(({ query }) => query);
  const written = `/* @media (--bp-none) { */ .a { max-width: 40rem; content: "} (--bp-wide) {"; }\n.b\\:c { color: red }\n${medium}\n@media screen and ( --bp-wide ) { .a { max-width: 60rem } }\n`;
  const expected = `/* @media (--bp-none) { */ .a { max-width: 40rem; content: "} (--bp-wide) {"; }\n.b\\:c { color: red }\n${medium.replace("(--bp-medium)", first)}\n@media screen and ${second} { .a { max-width: 60rem } }\n`;
  check(resolveMedia(written, breakpoints) === expected, "a style sheet with both breakpoints");
  check(resolveMedia(`@media not (--bp-medium) { .a { color: red } } ${wide}`, breakpoints).startsWith(`@media not ${first} {`), "the narrow layout by itself");
  check(resolveMedia(`@media (prefers-color-scheme: dark) { .a { color: red } } ${medium} ${medium}`, breakpoints).split(first).length === 3, "one breakpoint twice, after another condition");
});

test("M2 what could break the order is refused", () => {
  const wrong = {
    "an unknown name": "@media (--bp-huge) { .a { color: red } }",
    "a name that is no breakpoint": "@media (--tap) { .a { color: red } }",
    "a width by hand": "@media (min-width: 768px) { .a { color: red } }",
    "a width by hand beside a name": "@media (--bp-medium) and (min-width: 800px) { .a { color: red } }",
    "a largest width": "@media (max-width: 767px) { .a { color: red } }",
    "a largest width in capitals": "@MEDIA (MAX-WIDTH: 767px) { .a { color: red } }",
    "a width as a range": "@media (width < 768px) { .a { color: red } }",
    "blocks out of order": `${wide} ${medium}`,
    "a base rule after a breakpoint": `${medium} .b { color: red }`,
    "a base rule after a breakpoint, inside a layer": `@layer x { ${medium} .b { color: red } }`,
    "the narrow layout after a breakpoint": `${medium} @media not (--bp-medium) { .a { color: red } }`,
    "a breakpoint in a breakpoint": `@media (--bp-medium) { ${wide} }`,
    "two breakpoints in one condition": "@media (--bp-medium), (--bp-wide) { .a { color: red } }",
    "two breakpoints at once": "@media (--bp-medium) and (--bp-wide) { .a { color: red } }",
    "a breakpoint or another medium": "@media (--bp-medium), print { .a { color: red } }",
    "another medium or a breakpoint": "@media print, (--bp-medium) { .a { color: red } }",
    "a breakpoint or another condition": "@media (--bp-medium) OR (hover) { .a { color: red } }",
    "the narrow layout in a breakpoint": "@media (--bp-medium) { @media not (--bp-medium) { .a { color: red } } }",
    "the narrow layout of the wider one in a breakpoint": "@media (--bp-medium) { @media not (--bp-wide) { .a { color: red } } }",
    "another style sheet with a width": "@import 'a.css' (max-width: 767px);",
    "another style sheet, without an end": "@IMPORT 'a.css'",
    "an escaped width": "@media (min-\\77 idth: 768px) { .a { color: red } }",
    "an escaped media condition": "@\\6d edia (min-width: 768px) { .a { color: red } }",
    "a negated list": "@media not all and (--bp-medium) { .a { color: red } }",
    "a breakpoint as a value": ".a { width: var(--bp-medium) }",
    "a block without its end": "@media (--bp-medium) { .a { color: red }",
    "an end without its block": ".a { color: red } }",
    "an end before its block": "} .a { color: red",
    "a comment without its end": ".a { color: red } /* x",
    "a string without its end": ".a { content: \"x }",
    "a string that ends with its line": ".a { content: \"x;\n}",
  };
  for (const [words, sheet] of Object.entries(wrong)) refuses(() => resolveMedia(sheet, breakpoints), words, "style sheet: ");
});

test("M3 generated style sheets hold no other width than the breakpoints", () => {
  const widths = tokens.filter(({ group }) => group === "breakpoint").map(({ light }) => light);
  const trouble = (sheet) => {
    let count = /\(\s*--bp-/u.test(sheet) ? 1 : 0;
    for (const [, prelude] of sheet.matchAll(/@media([^{]*)\{/giu)) {
      for (const [condition] of prelude.matchAll(/\([^()]*\)/gu)) if (/width|inline-size/iu.test(condition) && !widths.some((width) => condition === `(min-width: ${width})`)) count += 1;
    }
    return count;
  };
  check(trouble(css) === 0, `tokens.css: ${trouble(css)} other widths`);
  const sheet = resolveMedia(`.a { max-width: 40rem } ${medium} ${wide}`, breakpoints);
  check(trouble(sheet) === 0 && sheet.split("(min-width: ").length === 3, "a resolved style sheet");
  check(trouble(medium) === 1 && trouble("@media (max-width: 767px) {}") === 1 && trouble("@media (min-width: 700px) {}") === 1, "this check misses a planted width");
});
