// Generates docs/data-schema.md from the schema code, so the reference can't drift from the code.
// Development only. Usage: node tools/schema-doc.js [--check]
//   --check: exit 1 if docs/data-schema.md is out of date (used by the tests).

import { readFile, writeFile } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SPEC_FIELDS, APPEARANCE_FIELDS, KINDS, USER_ONLY_KINDS, SOURCE_TYPES, REVERIFY_MONTHS, SCHEMA_VERSION } from "../public/assets/js/finder/schema.js";
import { SCHEMES } from "../public/assets/js/finder/bios.js";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(REPO, "docs", "data-schema.md");
const esc = (s) => String(s).replace(/\|/g, "\\|");

const lines = [];
const L = (s = "") => lines.push(s);
L("# Hardware data schema reference");
L();
L(`Schema version ${SCHEMA_VERSION}. **Generated from \`public/assets/js/finder/schema.js\` by \`node tools/schema-doc.js\`. Don't edit by hand.**`);
L();
L("## Rules for every catalog entry");
L();
L("- Each spec value is `{ \"v\": value, \"src\": \"<source id>\" }`, or `null` when unknown. Unknown is never filled with a default or typical value.");
L("- `verification.unknownFields` must list exactly the fields that are `null`. `status` is `verified` only when every spec is known, and `partial` otherwise.");
L(`- Source types: ${SOURCE_TYPES.map((t) => "`" + t + "`").join(", ")}. URLs must be https, on a domain approved for that manufacturer in \`public/data/catalog/meta.json\`.`);
L("- Source URLs are references for people. The site never requests them.");
L(`- Re-verification: every ${REVERIFY_MONTHS.standard} months; motherboard CPU support lists every ${REVERIFY_MONTHS.biosSupport} months while the board receives BIOS updates. Open \`verification.flags\` fail validation until resolved.`);
L("- Fields marked **identity** must be known for an entry to be listed.");
L("- Synthetic or test data (`synthetic: true`, test domains) is rejected.");
L();
L("Envelope: `id`, `kind`, `manufacturer`, `model`, `partNumbers`, `revision`, `series`, `specs`, `appearance` (optional), `sources`, `verification`, and `cpuSupport` (motherboards only).");
L();
L("Motherboard `cpuSupport`: `{ src, listCheckedOn, entries: [{ cpuId, minBios, notes, listedAs?, minBiosIssue? }] }`. `minBios` is a version in the board's BIOS format, `\"initial\"` (supported from the first BIOS), or `null` (unknown). `listedAs` holds the raw value of each row the maker's list shows for the CPU. `minBiosIssue` explains an unknown minimum: `\"unclear-value\"` (the list shows a value it doesn't define, such as \"all\") or `\"conflicting-rows\"` (rows give different versions; no conclusive BIOS result is given). `cpuSupport` is `null` when the list couldn't be read.");
L();
for (const kind of [...KINDS, ...USER_ONLY_KINDS]) {
  L(`## ${kind}${USER_ONLY_KINDS.includes(kind) ? " (visitor-entered only in Phase 2)" : ""}`);
  L();
  L("| Field | Label | Allowed values | Notes |");
  L("|---|---|---|---|");
  for (const [name, def] of Object.entries(SPEC_FIELDS[kind])) L(`| \`${name}\` | ${esc(def.label)} | ${esc(def.type.doc)} | ${def.identity ? "**identity**" : ""} |`);
  L();
}
L("## appearance (optional, any catalog kind)");
L();
L("| Field | Label | Allowed values |");
L("|---|---|---|");
for (const [name, def] of Object.entries(APPEARANCE_FIELDS)) L(`| \`${name}\` | ${esc(def.label)} | ${esc(def.type.doc)} |`);
L();
L("## BIOS version formats");
L();
L("| Scheme | Manufacturer | Example |");
L("|---|---|---|");
for (const [k, s] of Object.entries(SCHEMES)) L(`| \`${k}\` | ${s.label} | ${s.example} |`);
L();
L("Versions are compared only when both parse unambiguously under the board's scheme and belong to the same board; otherwise the BIOS check returns Needs Verification.");
const text = lines.join("\n") + "\n";

if (process.argv.includes("--check")) {
  const current = await readFile(OUT, "utf8").catch(() => "");
  if (current.replace(/\r\n/g, "\n") !== text) { console.error("docs/data-schema.md is out of date: run node tools/schema-doc.js"); process.exit(1); }
  console.log("docs/data-schema.md is up to date.");
} else {
  await writeFile(OUT, text);
  console.log("Wrote " + OUT);
}
