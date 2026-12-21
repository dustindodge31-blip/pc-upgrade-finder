// Validates the hardware catalog in public/data/catalog against the schema.
// Development only. Not part of the website. No dependencies.
//
// Usage: node tools/validate-data.js [--today YYYY-MM-DD] [--dir <catalog folder>]
// Exit code 0 when there are no errors (warnings are reported but don't fail).

import { readFile } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validateCatalog, KINDS, todayIso, isIsoDate } from "../public/assets/js/finder/schema.js";
import { CATALOG_FILES } from "../public/assets/js/finder/data.js";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i !== -1 ? args[i + 1] : d; };
const DIR = resolve(REPO, opt("--dir", "public/data/catalog"));
const today = opt("--today", todayIso());
if (!isIsoDate(today)) { console.error("--today must be YYYY-MM-DD"); process.exit(2); }

const errors = [];
async function load(file) {
  try { return JSON.parse(await readFile(join(DIR, file), "utf8")); }
  catch (e) { errors.push(`${file}: ${e.message}`); return null; }
}

const meta = await load("meta.json");
const catalog = { meta: meta || {} };
for (const kind of KINDS) {
  const f = await load(CATALOG_FILES[kind]);
  if (!f) { catalog[kind] = []; continue; }
  if (f.schemaVersion !== 1) errors.push(`${CATALOG_FILES[kind]}: schemaVersion must be 1`);
  if (f.kind !== kind) errors.push(`${CATALOG_FILES[kind]}: kind must be "${kind}"`);
  if (!Array.isArray(f.entries)) errors.push(`${CATALOG_FILES[kind]}: entries must be a list`);
  catalog[kind] = Array.isArray(f.entries) ? f.entries : [];
}

const r = validateCatalog(catalog, { today });
errors.push(...r.errors);
for (const w of r.warnings) console.log("WARN  " + w);
for (const e of errors) console.log("ERROR " + e);
console.log(`\n${r.count} entries checked as of ${today}: ${errors.length} error(s), ${r.warnings.length} warning(s).`);
process.exit(errors.length ? 1 : 0);
