// Generates the per-entry source tables in docs/catalog-source-report.md from the catalog.
// Only the text between the GENERATED markers is rewritten; the research findings around it
// are written by hand.
//
//   node tools/source-report.js            rewrite the generated section
//   node tools/source-report.js --check    exit 1 if the generated section is out of date
//   node tools/source-report.js --today YYYY-MM-DD
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validateCatalog, addMonths, REVERIFY_MONTHS, KINDS } from "../public/assets/js/finder/schema.js";
import { CATALOG_FILES } from "../public/assets/js/finder/data.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const REPORT = join(root, "docs/catalog-source-report.md");
const START = "<!-- GENERATED:START (tools/source-report.js) -->";
const END = "<!-- GENERATED:END -->";
const KIND_TITLES = { cpu: "Processors", motherboard: "Motherboards", gpu: "Graphics cards", memory: "Memory kits", psu: "Power supplies" };

export function loadCatalog(dir = join(root, "public/data/catalog")) {
  const read = (f) => JSON.parse(readFileSync(join(dir, f), "utf8"));
  const data = { meta: read("meta.json") };
  for (const k of KINDS) data[k] = read(CATALOG_FILES[k]).entries;
  return data;
}

const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

export function generate(data, today) {
  const v = validateCatalog(data, { today });
  const out = [];
  out.push(`Generated from \`public/data/catalog/\` (catalog version ${data.meta.catalogVersion}). Validation as of ${today}: **${v.count} entries, ${v.errors.length} errors, ${v.warnings.length} warnings.**`, "");
  for (const e of v.errors) out.push(`- ERROR: ${esc(e)}`);
  for (const w of v.warnings) out.push(`- Warning: ${esc(w)}`);
  if (v.errors.length || v.warnings.length) out.push("");

  out.push("| Kind | Entries | Fully verified | Partial | Unknown values |", "|---|---|---|---|---|");
  for (const k of KINDS) {
    const list = data[k];
    const unknown = list.reduce((n, e) => n + e.verification.unknownFields.length, 0);
    out.push(`| ${KIND_TITLES[k]} | ${list.length} | ${list.filter((e) => e.verification.status === "verified").length} | ${list.filter((e) => e.verification.status === "partial").length} | ${unknown} |`);
  }
  out.push("");

  for (const k of KINDS) {
    out.push(`### ${KIND_TITLES[k]}`, "");
    for (const e of data[k]) {
      const ver = e.verification;
      const due = addMonths(ver.verifiedOn, ver.reverifyWindowMonths);
      out.push(`#### ${esc(e.manufacturer)} ${esc(e.model)} (\`${e.id}\`)`, "");
      if (e.partNumbers.length) out.push(`Part numbers: ${e.partNumbers.map((p) => "`" + p + "`").join(", ")}. `);
      out.push(`Status: **${ver.status}**. Verified ${ver.verifiedOn}; re-verify by ${due} (${ver.reverifyWindowMonths}-month window).`
        + (e.cpuSupport ? ` CPU support list checked ${e.cpuSupport.listCheckedOn}; re-check by ${addMonths(e.cpuSupport.listCheckedOn, REVERIFY_MONTHS.biosSupport)}.` : ""), "");
      out.push("| Source | Type | Publisher | Accessed | Cited for |", "|---|---|---|---|---|");
      for (const s of e.sources) {
        const cited = [
          ...Object.entries(e.specs).filter(([, c]) => c && c.src === s.id).map(([f]) => f),
          ...Object.entries(e.appearance || {}).filter(([, c]) => c && c.src === s.id).map(([f]) => "appearance." + f),
          ...(e.cpuSupport && e.cpuSupport.src === s.id ? ["cpuSupport"] : [])
        ];
        out.push(`| [${esc(s.title)}](${s.url}) | ${s.type} | ${esc(s.publisher)} | ${s.accessed} | ${cited.join(", ")} |`);
      }
      out.push("");
      out.push(`Unknown: ${ver.unknownFields.length ? ver.unknownFields.map((f) => "`" + f.replace(/^specs\./, "") + "`").join(", ") : "none"}.`, "");
      if (e.cpuSupport) {
        out.push("| Processor | Minimum BIOS | Note |", "|---|---|---|");
        for (const c of e.cpuSupport.entries) out.push(`| \`${c.cpuId}\` | ${c.minBios === null ? "unknown" : c.minBios} | ${c.notes ? esc(c.notes) : ""} |`);
        out.push("");
      }
      if (ver.notes) out.push(`Notes: ${esc(ver.notes)}`, "");
    }
  }
  return out.join("\n").trimEnd() + "\n";
}

export function render(existing, generated) {
  const a = existing.indexOf(START), b = existing.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${REPORT} must contain the ${START} and ${END} markers`);
  return existing.slice(0, a + START.length) + "\n\n" + generated + "\n" + existing.slice(b);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const data = loadCatalog();
  const today = opt("--today") || data.meta.updated;
  const existing = readFileSync(REPORT, "utf8");
  const next = render(existing, generate(data, today));
  if (args.includes("--check")) {
    if (next !== existing) { console.error("docs/catalog-source-report.md is out of date: run node tools/source-report.js"); process.exit(1); }
    console.log("catalog source report is up to date");
  } else {
    writeFileSync(REPORT, next);
    console.log("Wrote " + REPORT);
  }
}
