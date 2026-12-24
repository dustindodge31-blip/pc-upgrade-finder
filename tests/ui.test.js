// Finder UI logic that runs without a browser: manual-entry parsing (ui/fields.js) and
// plain-language formatting (ui/format.js). DOM behaviour is covered by tools/finder-browser-test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collect, collectCooler, hasAnyValue, MANUAL_FIELDS, rangeOf } from "../public/assets/js/finder/ui/fields.js";
import { formatValue, fieldMeta, countStatuses, countsText, REASON_TEXT, STATUS_TEXT } from "../public/assets/js/finder/ui/format.js";
import { SPEC_FIELDS } from "../public/assets/js/finder/schema.js";
import { REASON, STATUS } from "../public/assets/js/finder/rules/util.js";
import { userPart, createBuild } from "../public/assets/js/finder/model.js";
import { evaluateBuild } from "../public/assets/js/finder/engine.js";

test("every manual field maps to a real schema field", () => {
  for (const [kind, defs] of Object.entries(MANUAL_FIELDS)) {
    const keys = new Set();
    for (const f of defs) {
      assert.ok(SPEC_FIELDS[kind][f.name], `${kind}.${f.name} exists in the schema`);
      for (const c of f.controls) { assert.ok(!keys.has(c.key), `${kind}: control key ${c.key} unique`); keys.add(c.key); }
    }
    assert.ok(defs.some((f) => f.essential), `${kind} has essential fields`);
  }
});

test("blank entries stay unknown; nothing is filled in for the visitor", () => {
  for (const kind of Object.keys(MANUAL_FIELDS)) assert.deepEqual(collect(kind, {}), { specs: {}, errors: [] }, kind);
  const r = collect("cpu", { socket: "", integratedGraphics: "", memoryTypes: [] });
  assert.deepEqual(r.specs, {});
});

test("manual values are converted to schema values", () => {
  const cpu = collect("cpu", { socket: "AM5", memoryTypes: ["DDR5"], integratedGraphics: "no", boxedCooler: "none" });
  assert.deepEqual(cpu, { specs: { socket: "AM5", memoryTypes: ["DDR5"], integratedGraphics: false, boxedCooler: "none" }, errors: [] });
  const mb = collect("motherboard", { eps8: "1", eps4: "", slotGen: "4.0", slotLanes: "16", memorySlots: "4" });
  assert.deepEqual(mb.specs, { cpuPowerConnectors: { eps8: 1, eps4: 0 }, primaryPcieSlot: { gen: "4.0", lanes: 16 }, memorySlots: 4 });
  const mem = collect("memory", { type: "DDR5", moduleCount: "2", capacityPerModuleGB: "16" });
  assert.equal(mem.specs.totalGB, 32, "kit total derived from the visitor's own entries");
  const gpu = collect("gpu", { p8: "", p6: "", p12: "1", adapter: "3", psuWatts: "850", psuKind: "recommended", required12v2x6RatingW: "450" });
  assert.deepEqual(gpu.specs.powerConnectors, [{ type: "12V-2x6", count: 1 }]);
  assert.deepEqual(gpu.specs.includedAdapters, [{ from: "8-pin PCIe", fromCount: 3, to: "12V-2x6" }]);
  assert.deepEqual(gpu.specs.psuGuidance, { watts: 850, kind: "recommended", wording: "Entered by you", appliesTo: "this-model" });
  assert.equal(gpu.specs.required12v2x6RatingW, 450);
  assert.deepEqual(collect("gpu", { p8: "0", p6: "0", p12: "0" }).specs.powerConnectors, [], "explicit zeros mean slot-powered");
  assert.deepEqual(collect("gpu", { adapter: "none" }).specs.includedAdapters, []);
  const psu = collect("psu", { pcieConnectors: "4", perCable: "2", h12Count: "1", h12Rating: "600" });
  assert.deepEqual(psu.specs.pcieCableRuns, [{ connectorsPerCable: 2, count: 2 }]);
  assert.deepEqual(psu.specs.cable12v2x6, [{ count: 1, ratedW: 600 }]);
  assert.deepEqual(collect("psu", { h12Count: "1" }).specs.cable12v2x6, [{ count: 1 }], "an unknown rating stays unknown");
  assert.deepEqual(collect("psu", { h12Count: "0" }).specs.cable12v2x6, []);
});

test("invalid entries are reported and left out", () => {
  const e1 = collect("memory", { moduleCount: "99", capacityPerModuleGB: "16" });
  assert.equal(e1.specs.moduleCount, undefined);
  assert.equal(e1.specs.totalGB, undefined);
  assert.deepEqual(e1.errors, [{ key: "moduleCount", field: "moduleCount", message: "Enter a whole number from 1 to 8." }]);
  assert.match(collect("gpu", { lengthMm: "abc" }).errors[0].message, /Enter a number/);
  assert.match(collect("gpu", { lengthMm: "20" }).errors[0].message, /from 50 to 500/);
  assert.match(collect("psu", { pcieConnectors: "3", perCable: "2" }).errors[0].message, /can't be split evenly/);
  assert.match(collect("psu", { perCable: "2" }).errors[0].message, /number of PCIe power connectors first/);
  assert.match(collect("psu", { h12Rating: "600" }).errors[0].message, /how many 12V-2x6 cables/);
  const half = collect("motherboard", { slotGen: "4.0" });
  assert.equal(half.errors[0].key, "slotLanes");
  assert.equal(half.specs.primaryPcieSlot, undefined);
  assert.match(collect("gpu", { p8: "1.5" }).errors[0].message, /whole number/);
});

test("ranges shown in the form come from the schema", () => {
  assert.deepEqual(rangeOf("motherboard", "memorySlots"), { min: 1, max: 8, integer: true });
  assert.deepEqual(rangeOf("gpu", "lengthMm"), { min: 50, max: 500, integer: false });
  assert.equal(rangeOf("cpu", "socket"), null);
});

test("cooler modes and the any-value test", () => {
  assert.deepEqual(collectCooler("", {}), { specs: null, errors: [] });
  assert.deepEqual(collectCooler("boxed", { heightMm: "160" }).specs, { boxed: true });
  assert.deepEqual(collectCooler("separate", { heightMm: "155", sockets: ["AM5"] }).specs, { boxed: false, heightMm: 155, sockets: ["AM5"] });
  assert.equal(hasAnyValue({ a: "", b: [] }), false);
  assert.equal(hasAnyValue({ a: " 3 " }), true);
  assert.equal(hasAnyValue({ b: ["ATX"] }), true);
});

test("collected values always produce visitor-basis parts", () => {
  const r = collect("cpu", { socket: "AM4", memoryTypes: ["DDR4"], integratedGraphics: "no" });
  const part = userPart("cpu", r.specs);
  assert.ok(Object.values(part.fields).every((c) => c === null || c.basis === "user"));
  assert.deepEqual(part.warnings, []);
  const rep = evaluateBuild(createBuild({ cpu: part, motherboard: userPart("motherboard", collect("motherboard", { socket: "AM4" }).specs) }));
  assert.equal(rep.checks.find((c) => c.id === "cpu-socket").label, "Compatible · based on your entries");
  assert.notEqual(rep.verdict.status, STATUS.COMPATIBLE);
});

test("values are formatted in plain language", () => {
  assert.equal(formatValue("gpu", "lengthMm", 320), "320 mm");
  assert.equal(formatValue("gpu", "slotWidth", 3), "3 slots");
  assert.equal(formatValue("gpu", "powerConnectors", [{ type: "8-pin PCIe", count: 2 }]), "2× 8-pin PCIe");
  assert.equal(formatValue("gpu", "powerConnectors", []), "None (powered by the motherboard slot)");
  assert.equal(formatValue("gpu", "includedAdapters", [{ from: "8-pin PCIe", fromCount: 3, to: "12V-2x6", makerWording: "1 x Adpater Cable (1 to 3)" }]),
    '3× 8-pin PCIe to 12V-2x6 adapter (listed as "1 x Adpater Cable (1 to 3)")');
  assert.equal(formatValue("motherboard", "cpuPowerConnectors", { eps8: 1, eps4: 1 }), "1× 8-pin + 1× 4-pin");
  assert.equal(formatValue("motherboard", "primaryPcieSlot", { gen: "5.0", lanes: 16 }), "PCIe 5.0 x16");
  assert.equal(formatValue("psu", "cable12v2x6", [{ count: 1 }]), "1 cable, power rating not documented");
  assert.equal(formatValue("psu", "pcieCableRuns", [{ connectorsPerCable: 2, count: 3 }]), "3 cables with 2 connectors each");
  assert.equal(formatValue("cpu", "integratedGraphics", false), "No");
  assert.equal(formatValue("cpu", "boxedCooler", "none"), "None included");
  assert.equal(formatValue("cpu", "launchDate", "2024-11"), "November 2024");
  assert.equal(formatValue("cpu", "memoryTypes", ["DDR5"]), "DDR5");
  assert.equal(formatValue("gpu", "psuGuidance", "750 W (recommended): \"…\""), "750 W (recommended): \"…\"", "pre-formatted rule text is kept");
  assert.equal(formatValue("cpu", "socket", null), "Unknown");
  assert.deepEqual(fieldMeta("gpu", "lengthMm"), { label: "Length", unit: "mm", full: "Length (mm)", known: true });
  assert.equal(fieldMeta("cpu", "boxedCooler").label, "Boxed cooler");
});

test("every status and reason has plain-language text; counts skip checks that don't apply", () => {
  for (const s of Object.values(STATUS)) assert.ok(STATUS_TEXT[s], s);
  for (const r of Object.values(REASON)) assert.ok(REASON_TEXT[r], r);
  const checks = [{ status: "compatible", reasonKind: "verified" }, { status: "incompatible", reasonKind: "conflict" },
    { status: "not-checked", reasonKind: "not-applicable" }, { status: "needs-verification", reasonKind: "ambiguous" }];
  assert.deepEqual(countStatuses(checks), { compatible: 1, incompatible: 1, "needs-verification": 1, "not-checked": 0 });
  assert.equal(countsText(countStatuses(checks)), "1 conflict · 1 to verify · 1 passed");
});

test("the finder page loads only same-site scripts and styles, with no inline code", () => {
  const html = readFileSync(new URL("../public/finder/index.html", import.meta.url), "utf8");
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), "no inline scripts");
  assert.ok(!/\sstyle=/i.test(html), "no inline styles");
  assert.ok(!/(src|href)=["']https?:/i.test(html.replace(ANALYTICS_SNIPPET, "").replace('<link rel="canonical" href="https://pc-upgrade-finder.pages.dev/finder/">', "")), "no external assets apart from Cloudflare Web Analytics (and the page's own canonical link)");
  assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\(|document\.write\(/.test(["app.js", "results.js", "parts.js", "dom.js"].map((f) =>
    readFileSync(new URL("../public/assets/js/finder/ui/" + f, import.meta.url), "utf8")).join("\n")), "UI never injects markup");
});

// ── Price display (final pre-release review) ───────────────────────────────
import { money, priceLines } from "../public/assets/js/finder/ui/plans.js";
import { ANALYTICS_SNIPPET } from "../tools/lib/analytics.js";

const priceOf = (over) => ({ subtotal: 0, pricedCount: 0, itemCount: 3, missing: [], unpricedRequired: [], possibleExtras: [], fullyPriced: false, budget: null, remainingBudget: null, ...over });
const allText = (L) => [L.subtotal, L.count, L.budget, ...L.warnings].filter(Boolean).join(" ");

test("money shows US dollars with a dollar sign", () => {
  assert.equal(money(442), "$442");
  assert.equal(money(1234.5), "$1,234.50");
  assert.equal(money(0), "$0");
  assert.equal(money(99.999), "$100");
});

test("price lines: nothing priced shows no figure, only what's unpriced", () => {
  const L = priceLines(priceOf({ missing: ["CPU A", "Board B", "Kit C"], unpricedRequired: ["Board B", "Kit C"] }));
  assert.equal(L.subtotal, null);
  assert.equal(L.budget, null);
  assert.match(L.warnings[0], /^Needed with this upgrade and not priced yet: Board B, Kit C\. The cost will be higher once they're added\.$/);
  assert.match(L.warnings[1], /^Not priced yet: CPU A\.$/);
  assert.ok(!L.warnings.some((w) => /Shipping/.test(w)), "no price shown, so no cost caveat needed yet");
});

test("price lines: a partial subtotal is labelled as such, with remaining budget before unpriced parts", () => {
  const L = priceLines(priceOf({ subtotal: 189, pricedCount: 1, missing: ["Board B", "Kit C"], unpricedRequired: ["Board B", "Kit C"], budget: 600, remainingBudget: 411 }));
  assert.equal(L.subtotal, "Subtotal for priced parts: $189");
  assert.equal(L.count, "1 of 3 parts priced");
  assert.equal(L.budget, "Budget $600 · $411 remaining before the unpriced parts");
  assert.equal(L.budgetState, "partial");
  assert.ok(L.warnings.some((w) => /Needed with this upgrade and not priced yet: Board B, Kit C/.test(w)));
  assert.equal(L.warnings.at(-1), "Shipping, taxes and other costs aren't included. This is not the full cost of the upgrade.");
});

test("price lines: fully priced is still a parts subtotal, never a total or complete cost", () => {
  const L = priceLines(priceOf({ subtotal: 442, pricedCount: 3, fullyPriced: true, budget: 600, remainingBudget: 158, possibleExtras: ["a CPU cooler that supports AM5, if your current one doesn't (it wasn't entered)"] }));
  assert.equal(L.subtotal, "Subtotal for priced parts: $442");
  assert.equal(L.count, "all 3 parts priced");
  assert.equal(L.budget, "Budget $600 · $158 remaining");
  assert.equal(L.budgetState, "within");
  assert.ok(L.warnings.includes("You may also need a CPU cooler that supports AM5, if your current one doesn't (it wasn't entered)."));
  assert.ok(L.warnings.some((w) => /Shipping, taxes and other costs aren't included/.test(w)));
  assert.doesNotMatch(allText(L), /\btotal\b|complete|full cost of (?:the|your) build|final cost:/i);
});

test("price lines: over budget, including before the unpriced parts", () => {
  const full = priceLines(priceOf({ subtotal: 700, pricedCount: 3, fullyPriced: true, budget: 600, remainingBudget: -100 }));
  assert.equal(full.budget, "$100 over your budget of $600");
  assert.equal(full.budgetState, "over");
  const partial = priceLines(priceOf({ subtotal: 650, pricedCount: 1, missing: ["Board B", "Kit C"], unpricedRequired: ["Board B"], budget: 600, remainingBudget: -50 }));
  assert.equal(partial.budget, "$50 over your budget of $600, before the unpriced parts");
  assert.ok(partial.warnings.some((w) => /^Needed with this upgrade and not priced yet: Board B\. The cost will be higher once it's added\.$/.test(w)));
  assert.ok(partial.warnings.some((w) => /^Not priced yet: Kit C\.$/.test(w)));
});

test("price lines: a budget with no prices asks for prices and still warns about other costs", () => {
  const L = priceLines(priceOf({ missing: ["CPU A"], budget: 500, remainingBudget: 500 }));
  assert.equal(L.subtotal, null);
  assert.equal(L.budget, "Budget $500 · enter prices to compare");
  assert.ok(L.warnings.some((w) => /Shipping, taxes/.test(w)));
});

test("every public page carries the Cloudflare Web Analytics snippet exactly once, just before </body>", () => {
  for (const f of ["index.html", "finder/index.html", "404.html"]) {
    const html = readFileSync(new URL("../public/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    assert.equal(html.split("static.cloudflareinsights.com").length - 1, 1, f + ": one analytics script");
    assert.equal(html.split(ANALYTICS_SNIPPET).length - 1, 1, f + ": the exact official snippet");
    assert.match(html, new RegExp(ANALYTICS_SNIPPET.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*</body>"), f + ": placed before </body>");
  }
});
