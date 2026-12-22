// Release audit (Stage 6A): sweeps the real catalog and checks, for every combination, that results
// never overstate compatibility or performance when information is unknown or comes from the
// visitor. These are guarantees, not scenarios: they must hold for any data, so they're checked
// exhaustively over the real catalog rather than with a few hand-picked builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCatalog, CATALOG_FILES } from "../public/assets/js/finder/data.js";
import { catalogPart, userPart, noGpu, createBuild } from "../public/assets/js/finder/model.js";
import { evaluateBuild, STATUS, REASON } from "../public/assets/js/finder/engine.js";
import { recommend, PERFORMANCE_NOTICE, CLASSIFICATION_TEXT } from "../public/assets/js/finder/recommend.js";

const TODAY = "2026-12-21";
const dir = new URL("../public/data/catalog/", import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const data = { meta: load("meta.json") };
for (const [kind, file] of Object.entries(CATALOG_FILES)) if (kind !== "meta") data[kind] = load(file).entries;
const catalog = createCatalog(data);
const all = (kind) => data[kind].map(catalogPart);
const CPUS = all("cpu"), BOARDS = all("motherboard"), MEMORY = all("memory"), GPUS = all("gpu"), PSUS = all("psu");

const userCase = userPart("case", { maxGpuLengthMm: 360, maxGpuThicknessMm: 75, supportedFormFactors: ["ATX", "Micro-ATX", "Mini-ITX"], maxCpuCoolerHeightMm: 165, psuFormFactors: ["ATX"] });
const userCooler = userPart("cooler", { heightMm: 155, sockets: ["AM4", "AM5"] });

const usesVisitorData = (c) => c.basis === "user" || c.basis === "mixed";
const relevantCritical = (r) => r.checks.filter((c) => c.critical && c.reasonKind !== REASON.NOT_APPLICABLE);

/** The invariants every evaluated build must satisfy. */
function assertHonest(r, where) {
  const crit = relevantCritical(r);
  if (r.verdict.status === STATUS.COMPATIBLE) {
    for (const c of crit) {
      assert.equal(c.status, STATUS.COMPATIBLE, `${where}: verdict Compatible but ${c.id} is ${c.status}`);
      assert.ok(!usesVisitorData(c), `${where}: verdict Compatible but ${c.id} relies on visitor data`);
    }
  }
  for (const c of r.checks) {
    if (c.status === STATUS.COMPATIBLE && usesVisitorData(c)) assert.match(c.label, /based on your entries/, `${where}: ${c.id} label`);
    if (c.reasonKind === REASON.DATA_MISSING || c.reasonKind === REASON.INPUT_MISSING) assert.notEqual(c.status, STATUS.COMPATIBLE, `${where}: ${c.id} compatible with missing data`);
  }
}

// Every check in every catalog-only combination (one memory kit; with and without a graphics card).
test("catalog sweep: a Compatible verdict always rests on manufacturer data for every important check", () => {
  let n = 0, compatible = 0;
  for (const cpu of CPUS) for (const motherboard of BOARDS) for (const mem of MEMORY) for (const gpu of [...GPUS, noGpu()]) for (const psu of PSUS) {
    const r = evaluateBuild(createBuild({ cpu, motherboard, memory: [mem], gpu, psu }), { today: TODAY });
    assertHonest(r, `${cpu.id}/${motherboard.id}/${mem.id}/${gpu.id || "no-gpu"}/${psu.id}`);
    n++; if (r.verdict.status === STATUS.COMPATIBLE) compatible++;
  }
  assert.equal(n, 8 * 8 * 6 * 11 * 5);
  // Without a case and cooler the fit checks are Not checked, so nothing can be fully Compatible.
  assert.equal(compatible, 0, "no build is called Compatible while the case and cooler checks haven't run");
});

test("catalog sweep with a visitor-entered case and cooler: never Compatible, at best provisionally", () => {
  let passedOnEntries = 0;
  for (const cpu of CPUS) for (const motherboard of BOARDS) for (const gpu of GPUS) for (const psu of PSUS) {
    const r = evaluateBuild(createBuild({ cpu, motherboard, memory: [MEMORY.find((m) => m.fields.type.v === motherboard.fields.memoryType.v)], gpu, psu, case: userCase, cooler: userCooler, installedBios: "9999" }), { today: TODAY });
    assertHonest(r, `${cpu.id}/${motherboard.id}/${gpu.id}/${psu.id}`);
    assert.notEqual(r.verdict.status, STATUS.COMPATIBLE, "visitor-entered case and cooler can't give a Compatible verdict");
    passedOnEntries += r.checks.filter((c) => c.status === STATUS.COMPATIBLE && usesVisitorData(c)).length;
  }
  // The sweep does reach checks that pass on the visitor's entries, so the label guarantee is exercised.
  // (In this catalog, card thickness is published in slots and the case limit in mm, so gpu-thickness
  // stays Needs Verification and no full build reaches "provisionally compatible".)
  assert.ok(passedOnEntries > 1000, `${passedOnEntries} checks passed on visitor entries, all labelled as such`);
});

test("unknown GPU lengths never pass a physical-fit check", () => {
  for (const gpu of GPUS) {
    const len = gpu.fields.lengthMm;
    for (const maxGpuLengthMm of [150, 600]) {
      const r = evaluateBuild(createBuild({ gpu, case: userPart("case", { maxGpuLengthMm }) }), { today: TODAY });
      const c = r.checks.find((x) => x.id === "gpu-length");
      if (!len || len.v == null) assert.equal(c.status, STATUS.VERIFY, `${gpu.id} with ${maxGpuLengthMm} mm case`);
      // Known length against a visitor-entered case: a pass is always marked as based on the visitor's entries.
      else if (c.status === STATUS.COMPATIBLE) assert.ok(usesVisitorData(c) && /based on your entries/.test(c.label), `${gpu.id}: ${c.label}`);
    }
  }
});

test("replacing any catalog part with a visitor-entered one removes a Compatible verdict", () => {
  const userCpu = userPart("cpu", { socket: "AM5", memoryTypes: ["DDR5"], integratedGraphics: true, defaultTdpW: 65 });
  for (const motherboard of BOARDS.filter((b) => b.fields.socket.v === "AM5")) {
    const r = evaluateBuild(createBuild({ cpu: userCpu, motherboard, memory: [MEMORY[2]], gpu: GPUS[0], psu: PSUS[1] }), { today: TODAY });
    assertHonest(r, motherboard.id);
    assert.notEqual(r.verdict.status, STATUS.COMPATIBLE);
  }
});

// ── Recommendations ────────────────────────────────────────────────────────
// Phrases that would claim performance. Negated or factual uses that the engine is allowed to say
// are removed first ("isn't shown to be faster", rated memory speed against the official speed).
const ALLOWED = [PERFORMANCE_NOTICE, /isn't shown to be faster/g, /rated faster than the processor's official/g, /don't by themselves show better real-world performance/g];
const CLAIM = /\b(faster|fastest|quicker|outperform\w*|better performance|more powerful|best|benchmark\w*|fps|frame rates? (?:will|would)|score[sd]?|rank(?:ed|ing)?)\b/i;
const strip = (text) => ALLOWED.reduce((t, a) => (typeof a === "string" ? t.split(a).join("") : t.replace(a, "")), text);

function planText(plan) {
  return [plan.title, plan.label.text, ...plan.why, ...plan.notes, ...plan.requirements.map((r) => (typeof r === "string" ? r : JSON.stringify(r))),
    ...(plan.biosSteps ? [JSON.stringify(plan.biosSteps)] : []), ...plan.changes.map((c) => c.why || ""), ...plan.comparisons.map((c) => c.summary || "")].join("\n");
}

function assertPlanHonest(plan, where, { visitorParts }) {
  const crit = relevantCritical(plan.report);
  // 1. The label never says more than the checks support.
  if (plan.label.status === STATUS.COMPATIBLE) {
    assert.equal(plan.label.text, "Compatible on manufacturer data", where);
    assert.equal(plan.open.length, 0, `${where}: compatible label with open items`);
    assert.equal(plan.fromEntries.length, 0, `${where}: compatible label relying on visitor entries`);
    assert.equal(plan.biosSteps, null, `${where}: compatible label with a BIOS step`);
    assert.ok(crit.every((c) => c.status === STATUS.COMPATIBLE && !usesVisitorData(c)), `${where}: compatible label`);
    assert.ok(!visitorParts, `${where}: compatible label although the build has visitor-entered parts in the checks`);
  }
  assertHonest(plan.report, where);
  // 2. Every open item and visitor-based result is listed on the plan.
  const openIds = new Set(plan.open.map((o) => o.id));
  for (const c of crit) if ((c.status === STATUS.VERIFY || c.status === STATUS.NOT_CHECKED) && c.id !== "bios-requirement") assert.ok(openIds.has(c.id), `${where}: ${c.id} open but not listed`);
  const entryIds = new Set(plan.fromEntries.map((o) => o.id));
  for (const c of crit) if (c.status === STATUS.COMPATIBLE && usesVisitorData(c)) assert.ok(entryIds.has(c.id), `${where}: ${c.id} uses visitor data but isn't listed`);
  // 3. Classification is conservative and stated.
  assert.ok(Object.keys(CLASSIFICATION_TEXT).includes(plan.classification), `${where}: classification ${plan.classification}`);
  for (const cmp of plan.comparisons) {
    if (cmp.classification === "potential-upgrade") assert.match(cmp.summary, /don't by themselves show better real-world performance/, where);
    if (!cmp.comparable) assert.notEqual(cmp.classification, "potential-upgrade", `${where}: unknown current specs can't give a potential upgrade`);
  }
  // 4. No performance claims anywhere in the plan's visible text.
  const text = strip(planText(plan));
  assert.doesNotMatch(text, CLAIM, `${where}: performance claim in "${(text.match(CLAIM) || [])[0]}"`);
  // 5. No prices unless the visitor typed them.
  if (!where.includes("priced")) {
    assert.equal(plan.price.total, null, `${where}: price without visitor prices`);
    assert.equal(plan.price.partialTotal, 0, where);
  }
}

const PREF_SETS = [
  { targets: ["cpu", "gpu", "memory", "psu"], scope: "platform" },
  { targets: ["cpu", "gpu", "memory", "psu"], scope: "drop-in", priority: "appearance", finish: "white", rgb: "yes" },
  { targets: ["gpu"], slow: ["games"], scope: "drop-in" },
  { targets: ["cpu"], slow: ["creative"], scope: "platform", priority: "performance" }
];

test("recommendation sweep (catalog builds): labels, open items, classification and wording stay honest", () => {
  let plans = 0;
  for (const cpu of CPUS) for (const motherboard of BOARDS) {
    if (cpu.fields.socket.v !== motherboard.fields.socket.v) continue;
    const mem = MEMORY.find((m) => m.fields.type.v === motherboard.fields.memoryType.v);
    for (const gpu of [GPUS[2], noGpu()]) for (const prefs of PREF_SETS) {
      const r = recommend(createBuild({ cpu, motherboard, memory: [mem], gpu, psu: PSUS[3] }), catalog, prefs, { today: TODAY });
      assert.ok(r.plans.length <= 5);
      assert.ok(r.notices.includes(PERFORMANCE_NOTICE));
      for (const p of r.plans) { assertPlanHonest(p, `${cpu.id}/${motherboard.id}/${gpu.id || "no-gpu"}/${p.id}`, { visitorParts: false }); plans++; }
    }
  }
  assert.ok(plans > 100, `${plans} plans audited`);
});

test("recommendation sweep with visitor-entered parts: never Compatible on manufacturer data", () => {
  let plans = 0;
  const builds = [];
  for (const cpu of CPUS) for (const motherboard of BOARDS) {
    if (cpu.fields.socket.v !== motherboard.fields.socket.v) continue;
    const mem = MEMORY.find((m) => m.fields.type.v === motherboard.fields.memoryType.v);
    builds.push({ cpu, motherboard, memory: [mem], gpu: GPUS[2], psu: PSUS[3], case: userCase, cooler: userCooler });
  }
  // A visitor-entered processor with only a few known specs, on every board of its socket.
  for (const motherboard of BOARDS) {
    const am5 = motherboard.fields.socket.v === "AM5";
    builds.push({ cpu: userPart("cpu", { socket: motherboard.fields.socket.v, memoryTypes: [am5 ? "DDR5" : "DDR4"] }), motherboard,
      memory: [userPart("memory", { type: am5 ? "DDR5" : "DDR4", moduleCount: 2, capacityPerModuleGB: 8, totalGB: 16 })], gpu: userPart("gpu", { memoryGB: 8 }), psu: userPart("psu", { wattage: 650 }) });
  }
  for (const parts of builds) for (const prefs of PREF_SETS) {
    const r = recommend(createBuild(parts), catalog, prefs, { today: TODAY });
    for (const p of r.plans) {
      assertPlanHonest(p, `${parts.cpu.id || "user-cpu"}/${parts.motherboard.id}/${p.id}`, { visitorParts: true });
      assert.notEqual(p.label.status, STATUS.COMPATIBLE);
      plans++;
    }
  }
  assert.ok(plans > 100, `${plans} plans audited`);
});

test("a visitor-entered current part with unknown specs is never 'upgraded', only offered as an alternative", () => {
  let n = 0;
  for (const motherboard of BOARDS) {
    const am5 = motherboard.fields.socket.v === "AM5";
    const r = recommend(createBuild({ cpu: userPart("cpu", { socket: motherboard.fields.socket.v }), motherboard,
      memory: [MEMORY.find((m) => m.fields.type.v === (am5 ? "DDR5" : "DDR4"))] }), catalog, { targets: ["cpu"], scope: "drop-in" }, { today: TODAY });
    for (const p of r.plans) {
      assert.equal(p.classification, "alternative", `${motherboard.id}/${p.id}`);
      assert.match(p.why.join(" "), /published specifications aren't known/, p.id);
      n++;
    }
  }
  assert.ok(n >= 8, `${n} plans checked`);
});

test("visitor-entered prices are the only prices, and partial pricing is never presented as a total", () => {
  const cpu = CPUS.find((c) => c.id === "amd-ryzen-5-5600x");
  const motherboard = BOARDS.find((b) => b.id === "asus-tuf-gaming-b550-plus");
  const build = createBuild({ cpu, motherboard, memory: [MEMORY[0]], gpu: GPUS[2], psu: PSUS[3] });
  const base = recommend(build, catalog, { targets: ["cpu"], scope: "platform" }, { today: TODAY });
  const platform = base.plans.find((p) => p.kind === "platform");
  assert.ok(platform, "an AM5 platform plan exists");
  const first = platform.changes[0];
  const r = recommend(build, catalog, { targets: ["cpu"], scope: "platform", budget: 1000, prices: { [first.id]: 250 } }, { today: TODAY });
  const p = r.plans.find((x) => x.id === platform.id);
  assert.equal(p.price.fullyPriced, false);
  assert.equal(p.price.total, null, "no total while some parts are unpriced");
  assert.equal(p.price.subtotal, 250);
  assert.equal(p.price.remainingBudget, 750);
  assert.equal(p.price.withinBudget, null, "an incomplete price can't be called within budget");
  assert.ok(p.price.unpricedRequired.length >= 2, "the unpriced motherboard and memory are listed as required");
  for (const x of r.plans) assertPlanHonest(x, `priced/${x.id}`, { visitorParts: false });
  // Priced parts alone over the budget: over budget, so the plan ranks below the others (it may leave the top five).
  const over = recommend(build, catalog, { targets: ["cpu"], scope: "platform", budget: 100, prices: { [first.id]: 250 } }, { today: TODAY });
  const q = over.plans.find((x) => x.id === platform.id);
  if (q) { assert.equal(q.price.overBudget, true); assert.equal(q.price.remainingBudget, -150); assert.equal(q.price.withinBudget, null); assert.equal(over.plans.at(-1).id, q.id); }
  for (const x of over.plans) assertPlanHonest(x, `priced/${x.id}`, { visitorParts: false });
});
