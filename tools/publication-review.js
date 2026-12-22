// Generates the per-entry tables in docs/publication-review.md from the catalog: exact model names,
// part numbers, verification status, unknown values, source URLs, and the issues each entry carries
// that visitors must be told about. Only the text between the GENERATED markers is rewritten.
//
//   node tools/publication-review.js           rewrite the generated section
//   node tools/publication-review.js --check   exit 1 if the generated section is out of date
//   node tools/publication-review.js --today YYYY-MM-DD
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validateCatalog, KINDS } from "../public/assets/js/finder/schema.js";
import { loadCatalog } from "./source-report.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const DOC = join(root, "docs/publication-review.md");
const START = "<!-- GENERATED:START (tools/publication-review.js) -->";
const END = "<!-- GENERATED:END -->";
const KIND_TITLES = { cpu: "Processors", motherboard: "Motherboards", gpu: "Graphics cards", memory: "Memory kits", psu: "Power supplies" };
const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
const short = (f) => f.replace(/^specs\./, "").replace(/^appearance\./, "appearance ");

/** Issues on one entry that the site has to disclose, each with where the visitor sees it. */
export function disclosures(e, data) {
  const out = [];
  const unknown = new Set(e.verification.unknownFields || []);
  const name = (id) => { for (const k of KINDS) { const x = data[k].find((y) => y.id === id); if (x) return x.model; } return id; };
  if (e.kind === "motherboard" && e.cpuSupport) {
    const unclear = e.cpuSupport.entries.filter((s) => s.minBiosIssue === "unclear-value").map((s) => name(s.cpuId));
    const conflict = e.cpuSupport.entries.filter((s) => s.minBiosIssue === "conflicting-rows").map((s) => `${name(s.cpuId)} (${s.listedAs.join(" vs ")})`);
    if (unclear.length) out.push(`Minimum BIOS unknown ("all") for ${unclear.join(", ")}: BIOS check is Needs Verification (report 5.1)`);
    if (conflict.length) out.push(`Contradictory support-list rows for ${conflict.join(", ")}: never conclusive (report 5.2)`);
  }
  for (const c of e.documentConflicts || []) if (c.field === "maxMemoryGB")
    out.push(`Maximum memory: ${e.specs.maxMemoryGB.v} GB on the spec page, ${c.value} GB in another official document: totals above ${c.value} GB are Needs Verification (report 5.3)`);
  if (e.kind === "gpu") {
    if (unknown.has("specs.lengthMm")) out.push("Length unknown (maker's dimensions unlabeled, quoted in notes): case-length check is Needs Verification (report 5.15)");
    for (const a of e.specs.includedAdapters?.v || []) if (a.makerWording)
      out.push(a.connectorsDocumented === true
        ? `Adapter recorded from the maker's wording "${a.makerWording}" (report 5.10)`
        : `Adapter "${a.makerWording}": plugs not documented by the maker, so power-connector results that need it are Needs Verification (report 5.10)`);
    if (unknown.has("specs.boardPowerW")) out.push("Board power not published");
    if (e.specs.psuGuidance?.v?.kind === "recommended") out.push("Power supply figure is the maker's recommendation: falling short gives Needs Verification, not Incompatible (report 5.8)");
  }
  if (e.kind === "psu" && unknown.has("specs.pcieConnectors") && /seasonic/i.test(e.manufacturer))
    out.push("PCIe connector counts unknown (datasheet values not on the model rows; no second Seasonic source readable): card power checks are Needs Verification (report 5.14)");
  if (e.verification.flags?.length) out.push("Flags: " + e.verification.flags.join(", "));
  return out;
}

export function generate(data, today) {
  const v = validateCatalog(data, { today });
  const out = [];
  out.push(`Generated from \`public/data/catalog/\` (catalog version ${data.meta.catalogVersion}). Validation as of ${today}: **${v.count} entries, ${v.errors.length} errors, ${v.warnings.length} warnings.**`, "");
  for (const k of KINDS) {
    out.push(`### ${KIND_TITLES[k]} (${data[k].length})`, "");
    out.push("| # | Exact model | Part numbers | Status | Unknown values | Must be disclosed | Sources |", "|---|---|---|---|---|---|---|");
    data[k].forEach((e, i) => {
      const unk = (e.verification.unknownFields || []).map(short);
      const src = e.sources.map((s) => `[${esc(s.publisher)}: ${esc(s.title)}](${s.url})`).join("<br>");
      const d = disclosures(e, data);
      out.push(`| ${i + 1} | ${esc(e.manufacturer)} ${esc(e.model)}<br>\`${e.id}\` | ${esc(e.partNumbers.join(", ") || "none published")} | ${e.verification.status} (${e.verification.verifiedOn}) | ${unk.length ? esc(unk.join(", ")) : "none"} | ${d.length ? d.map(esc).join("<br>") : "nothing beyond the general notices"} | ${src} |`);
    });
    out.push("");
  }
  const all = KINDS.flatMap((k) => data[k]);
  const sources = new Set(all.flatMap((e) => e.sources.map((s) => s.url)));
  const flagged = all.filter((e) => disclosures(e, data).length);
  out.push(`**Totals:** ${all.length} entries; ${all.filter((e) => e.verification.status === "verified").length} fully verified, ${all.filter((e) => e.verification.status === "partial").length} partial; ${sources.size} distinct source URLs; ${flagged.length} entries carry an entry-specific disclosure.`);
  return out.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
function main() {
const data = loadCatalog();
const today = opt("--today") || data.meta.updated;
const doc = readFileSync(DOC, "utf8");
const a = doc.indexOf(START), b = doc.indexOf(END);
if (a < 0 || b < 0) { console.error("Markers not found in docs/publication-review.md"); process.exit(1); }
const next = doc.slice(0, a + START.length) + "\n\n" + generate(data, today) + "\n\n" + doc.slice(b);
if (args.includes("--check")) {
  if (next !== doc) { console.error("docs/publication-review.md is out of date: run node tools/publication-review.js"); process.exit(1); }
  console.log("docs/publication-review.md is up to date.");
} else {
  writeFileSync(DOC, next);
  console.log("Updated docs/publication-review.md");
}
}
