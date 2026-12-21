// Recommendation engine: plan generation, co-replacements, exclusions, pricing, ordering and
// the guarantees in technical plan section 7 (D5). Uses synthetic fixtures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { recommend, specComparison, planLabel, comparePlans, MAX_PLANS, PERFORMANCE_NOTICE, SLOW_AREAS } from "../public/assets/js/finder/recommend.js";
import { evaluateBuild } from "../public/assets/js/finder/engine.js";
import { catalogPart, userPart, noGpu, createBuild } from "../public/assets/js/finder/model.js";
import { createCatalog } from "../public/assets/js/finder/data.js";
import { syntheticCatalog, syn, f, userCase, userCooler, FIXTURE_TODAY } from "./fixtures/synthetic.js";

const catalog = createCatalog(syntheticCatalog);
const P = (slug) => catalogPart(f(slug));
const today = FIXTURE_TODAY;
const run = (parts, prefs = {}, cat = catalog) => recommend(createBuild(parts), cat, prefs, { today });

// A typical AM4 system: older processor, DDR4, small 8-pin card, 650 W legacy PSU.
const am4 = (extra = {}) => ({
  cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb"), memory: [P("ram-ddr4-2x16")], gpu: P("gpu-short-8pin"), psu: P("psu-650-legacy"),
  case: userPart("case", userCase), cooler: userPart("cooler", userCooler), installedBios: "F62", ...extra
});
const roles = (plan) => plan.changes.map((c) => c.role).sort();

// ── Basics ────────────────────────────────────────────────────────────────
test("needs the current processor and motherboard before suggesting anything", () => {
  for (const parts of [{}, { cpu: P("cpu-am4-a") }, { motherboard: P("board-am4-gb") }]) {
    const r = run(parts, { targets: ["cpu"] });
    assert.equal(r.status, "need-parts");
    assert.equal(r.plans.length, 0);
    assert.match(r.notices[0], /processor and motherboard/);
  }
});

test("does not change the visitor's build or the catalog", () => {
  const build = createBuild(am4());
  const before = JSON.stringify(build);
  const catBefore = JSON.stringify(syntheticCatalog);
  recommend(build, catalog, { targets: ["cpu", "gpu", "memory", "psu"], scope: "platform", prices: { "synthetic-cpu-am5-a": 300 } }, { today });
  assert.equal(JSON.stringify(build), before);
  assert.equal(JSON.stringify(syntheticCatalog), catBefore);
});

test("returns at most five plans and never pads the list", () => {
  const r = run(am4(), { targets: ["cpu", "gpu", "memory", "psu"], scope: "platform" });
  assert.ok(r.plans.length >= 1 && r.plans.length <= MAX_PLANS);
  assert.equal(new Set(r.plans.map((p) => p.id)).size, r.plans.length, "no duplicate plans");
  // Every part in every plan is a real catalog entry
  for (const p of r.plans) for (const c of p.changes) assert.ok(catalog.get(c.id), `${c.id} is a catalog entry`);
});

test("shows fewer plans, with a notice, when the catalog only supports a few", () => {
  // Only one AM4 processor improves on cpu-am4-a's published specs (cpu-am4-new); the APU doesn't.
  const r = run(am4(), { targets: ["cpu"], scope: "drop-in" });
  assert.equal(r.plans.length, 1);
  assert.equal(r.plans[0].changes[0].id, "synthetic-cpu-am4-new");
  assert.ok(r.notices.some((n) => /Only 1 plan .*No options were invented/.test(n)));
});

test("a part with no higher published headline spec is not offered as an upgrade", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "drop-in" });
  assert.ok(!r.plans.some((p) => p.changes.some((c) => c.id === "synthetic-cpu-am4-apu")), "same cores, threads and boost: not an upgrade");
  const cmp = specComparison("cpu", P("cpu-am4-a"), P("cpu-am4-apu"));
  assert.equal(cmp.comparable, true);
  assert.equal(cmp.improved, false);
});

test("a catalog part whose headline specs are all unknown is not suggested", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "platform" });
  assert.ok(!r.plans.some((p) => p.changes.some((c) => c.id === "synthetic-cpu-am5-unknowns")));
});

// ── Drop-in vs platform ───────────────────────────────────────────────────
test("drop-in memory suggestions match the motherboard's memory type", () => {
  const r = run(am4(), { targets: ["memory"] });
  assert.ok(r.plans.length >= 1);
  for (const p of r.plans) assert.equal(catalog.get(p.changes[0].id).specs.type.v, "DDR4");
  assert.ok(!r.excluded.some((e) => /DDR5/.test(e.title)), "wrong-type kits aren't even tried");
});

test("results based on the visitor's own entries are listed separately from unknowns", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "drop-in" });
  const p = r.plans[0];
  assert.ok(p.fromEntries.some((c) => c.id === "board-form-factor"), "the case was entered by the visitor");
  assert.ok(!p.open.some((c) => c.id === "board-form-factor"));
  assert.match(p.label.text, /provisionally|Needs Verification/);
});

test("drop-in scope never changes the motherboard, and says how to include platform changes", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "drop-in" });
  for (const p of r.plans) { assert.equal(p.kind, "drop-in"); assert.ok(!roles(p).includes("motherboard")); }
  assert.ok(r.notices.some((n) => /Allow a new platform/.test(n)));
});

test("AM4 to AM5 plans include the processor, an AM5 motherboard and DDR5 memory", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "platform" });
  const platform = r.plans.filter((p) => p.kind === "platform");
  assert.ok(platform.length >= 1);
  for (const p of platform) {
    assert.deepEqual(roles(p).filter((x) => x !== "psu"), ["cpu", "memory", "motherboard"]);
    const board = catalog.get(p.changes.find((c) => c.role === "motherboard").id);
    const kit = catalog.get(p.changes.find((c) => c.role === "memory").id);
    assert.equal(board.specs.socket.v, "AM5");
    assert.equal(kit.specs.type.v, "DDR5");
    assert.equal(p.changes.find((c) => c.role === "motherboard").required, true);
    assert.equal(p.changes.find((c) => c.role === "memory").required, true);
    assert.ok(p.why.some((w) => /DDR4 memory can't be used/.test(w)));
    // Every plan is run through the full engine on the resulting build
    assert.equal(p.report.checks.length, 17);
    assert.ok(!p.report.checks.some((c) => c.status === "incompatible"));
  }
});

test("platform plans include DDR5 memory even when the current memory wasn't entered", () => {
  const r = run(am4({ memory: null }), { targets: ["cpu"], scope: "platform" });
  const platform = r.plans.filter((p) => p.kind === "platform");
  assert.ok(platform.length >= 1);
  for (const p of platform) assert.ok(roles(p).includes("memory"));
});

test("a power supply is added when the new parts need more connectors", () => {
  // board-am5-msi requires two CPU power connectors; psu-650-legacy has one. Make it the only AM5 board.
  const cat = createCatalog({ ...syntheticCatalog, motherboard: syntheticCatalog.motherboard.filter((b) => b.id !== "synthetic-board-am5-asus") });
  const r = run(am4(), { targets: ["cpu"], scope: "platform" }, cat);
  const plan = r.plans.find((p) => p.kind === "platform" && p.changes.some((c) => c.id === "synthetic-board-am5-msi"));
  assert.ok(plan, "platform plan on the two-connector board");
  const psu = plan.changes.find((c) => c.role === "psu");
  assert.ok(psu && psu.required, "PSU co-replacement");
  const cpuPower = plan.report.checks.find((c) => c.id === "cpu-power-connectors");
  assert.notEqual(cpuPower.status, "incompatible", "the new PSU covers both CPU power connectors (directly or with its included official cable)");
  assert.notEqual(cat.get(psu.id).id, "synthetic-psu-650-legacy");
  assert.match(psu.why, /CPU power|EPS|connector/i);
  assert.deepEqual(roles(plan), ["cpu", "memory", "motherboard", "psu"]);
});

test("a graphics card upgrade adds a power supply when the current one can't power it", () => {
  const big = { ...userCase, maxGpuLengthMm: 400 };
  const r = run(am4({ case: userPart("case", big) }), { targets: ["gpu"] });
  const plan = r.plans.find((p) => p.changes.some((c) => c.id === "synthetic-gpu-long-12v"));
  assert.ok(plan, "the 12V-2x6 card is offered once a capable PSU is included");
  const psu = plan.changes.find((c) => c.role === "psu");
  assert.ok(psu && psu.required);
  assert.ok(plan.why.some((w) => /Power supply also changes/.test(w)));
  const psuEntry = catalog.get(psu.id);
  assert.ok(psuEntry.specs.wattage.v >= 850);
});

test("a processor without a boxed cooler adds a stated cooler requirement when the boxed cooler is in use", () => {
  const r = run(am4({ cooler: userPart("cooler", { boxed: true }) }), { targets: ["cpu"], scope: "drop-in" });
  const plan = r.plans.find((p) => p.changes[0].id === "synthetic-cpu-am4-new");
  assert.ok(plan);
  assert.equal(plan.requirements.length, 1);
  assert.match(plan.requirements[0].item, /CPU cooler/);
  assert.equal(plan.price.fullyPriced, false, "a requirement outside the catalog can't be priced");
  assert.ok(plan.price.missing.some((m) => /CPU cooler/.test(m)));
});

// ── Exclusions ─────────────────────────────────────────────────────────────
test("plans with any Incompatible result are dropped, with the reason recorded", () => {
  // gpu-long-12v is 340 mm; the case allows 330 mm.
  const r = run(am4(), { targets: ["gpu"] });
  assert.ok(!r.plans.some((p) => p.changes.some((c) => c.id === "synthetic-gpu-long-12v")));
  const ex = r.excluded.find((e) => /GX 900|gpu gpu-long-12v/i.test(e.title));
  assert.ok(ex, "excluded with a reason");
  assert.match(ex.reason, /length/i);
  for (const p of r.plans) assert.ok(!p.report.checks.some((c) => c.status === "incompatible"));
});

test("an existing conflict that every option keeps explains why there are no plans", () => {
  const tiny = { ...userCase, supportedFormFactors: ["Mini-ITX"] }; // the ATX board doesn't fit
  const r = run(am4({ case: userPart("case", tiny) }), { targets: ["gpu"] });
  assert.equal(r.plans.length, 0);
  assert.equal(r.status, "none");
  assert.ok(r.notices.some((n) => /already have a conflict/.test(n)));
});

test("a BIOS update is kept only when the update path is documented, with the steps", () => {
  // cpu-am4-new needs F60 on board-am4-gb (no BIOS FlashBack). The current processor runs on F50, so it can do the update.
  const r = run(am4({ installedBios: "F50" }), { targets: ["cpu"], scope: "drop-in" });
  const plan = r.plans.find((p) => p.changes[0].id === "synthetic-cpu-am4-new");
  assert.ok(plan);
  assert.ok(plan.biosSteps && plan.biosSteps.length >= 2);
  assert.match(plan.biosSteps[0], /F60/);
  assert.match(plan.biosSteps[1], /current processor/);
  assert.notEqual(plan.label.status, "compatible");
  assert.match(plan.label.text, /BIOS update required first/);
});

test("a BIOS update with no documented update path drops the plan", () => {
  // The current APU needs F40 but the BIOS is F30, so it can't run the update; the board has no FlashBack.
  const r = run(am4({ cpu: P("cpu-am4-apu"), installedBios: "F30" }), { targets: ["cpu"], scope: "drop-in" });
  assert.ok(!r.plans.some((p) => p.changes[0].id === "synthetic-cpu-am4-new"));
  assert.ok(r.excluded.some((e) => /no documented way/.test(e.reason)));
});

test("a new motherboard's BIOS version is unknown, and the plan says so", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "platform" });
  const plan = r.plans.find((p) => p.kind === "platform" && p.changes.some((c) => c.id === "synthetic-board-am5-msi"))
    || r.plans.find((p) => p.kind === "platform");
  const bios = plan.report.checks.find((c) => c.id === "bios-requirement");
  assert.equal(bios.status, "needs-verification");
  assert.match(bios.message, /new board's installed BIOS version can't be known/);
  assert.ok(plan.open.some((o) => o.id === "bios-requirement"));
});

// ── Labels never overstate ─────────────────────────────────────────────────
test("a plan is never labelled compatible unless the engine's verdict for the new build is", () => {
  const prefsList = [];
  for (const scope of ["drop-in", "platform"]) for (const priority of ["performance", "balance", "appearance"])
    for (const targets of [["cpu"], ["gpu"], ["memory"], ["psu"], ["cpu", "gpu", "memory", "psu"], []]) prefsList.push({ scope, priority, targets });
  const builds = [am4(), am4({ installedBios: null }), am4({ case: null, cooler: null }), am4({ cpu: userPart("cpu", { socket: "AM4", cores: 4 }) }),
    am4({ gpu: noGpu() }), am4({ psu: userPart("psu", { wattage: 500 }) })];
  let plans = 0;
  for (const parts of builds) for (const prefs of prefsList) {
    const r = run(parts, prefs);
    for (const p of r.plans) {
      plans++;
      if (p.label.status === "compatible") {
        assert.equal(p.verdict.status, "compatible");
        assert.equal(p.open.length, 0);
      }
      if (p.verdict.status !== "compatible") assert.notEqual(p.label.status, "compatible");
      if (p.verdict.provisional) assert.match(p.label.text, /provisionally/);
      assert.ok(!p.report.checks.some((c) => c.status === "incompatible" && c.reasonKind !== "update-required"));
    }
  }
  assert.ok(plans > 50, `exercised ${plans} plans`);
});

test("missing critical information is listed as still needing verification", () => {
  const r = run(am4({ case: null }), { targets: ["gpu"] });
  assert.ok(r.plans.length >= 1);
  for (const p of r.plans) {
    assert.ok(p.open.some((o) => o.id === "gpu-length"), "case not entered: length can't be checked");
    assert.notEqual(p.label.status, "compatible");
  }
});

test("planLabel follows the verdict", () => {
  const ok = { verdict: { status: "compatible", label: "Compatible" }, checks: [] };
  assert.equal(planLabel(ok).status, "compatible");
  const prov = { verdict: { status: "needs-verification", provisional: true, label: "x" }, checks: [] };
  assert.match(planLabel(prov).text, /provisionally/);
  const nv = { verdict: { status: "needs-verification", label: "Needs Verification" }, checks: [] };
  assert.equal(planLabel(nv).status, "needs-verification");
});

// ── Prices and budget ──────────────────────────────────────────────────────
test("plans without visitor prices are marked not fully priced; nothing is estimated", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "platform", budget: 500 });
  assert.ok(r.plans.length >= 2);
  for (const p of r.plans) {
    assert.equal(p.price.fullyPriced, false);
    assert.equal(p.price.total, null);
    assert.equal(p.price.withinBudget, null);
    assert.equal(p.price.missing.length, p.changes.length + p.requirements.length);
  }
  assert.ok(r.notices.some((n) => /Budget only applies/.test(n)));
});

test("totals use only the visitor's prices, multiplied by quantity", () => {
  const prices = { "synthetic-cpu-am5-a": 300, "synthetic-board-am5-msi": 200, "synthetic-board-am5-asus": 150, "synthetic-board-am5-nolist": 100,
    "synthetic-ram-ddr5-2x16": 100, "synthetic-ram-ddr5-2x64": 400, "synthetic-ram-ddr5-ecc": 250, "synthetic-ram-ddr5-sodimm": 90,
    "synthetic-psu-850-native": 130, "synthetic-psu-1000-450cable": 180, "synthetic-psu-750-official-cable": 110, "synthetic-psu-daisy-silent": 90, "synthetic-psu-sfx-600": 120, "synthetic-psu-unknown-connectors": 60 };
  const r = run(am4(), { targets: ["cpu"], scope: "platform", prices, budget: 700 });
  const platform = r.plans.filter((p) => p.kind === "platform");
  assert.ok(platform.length);
  for (const p of platform) {
    const expected = p.changes.reduce((s, c) => s + prices[c.id] * c.qty, 0);
    assert.equal(p.price.fullyPriced, true);
    assert.equal(p.price.total, expected);
    assert.equal(p.price.withinBudget, expected <= 700);
  }
});

test("invalid prices are ignored, not guessed", () => {
  for (const bad of [-5, NaN, Infinity, "300", null]) {
    const r = run(am4(), { targets: ["cpu"], scope: "drop-in", prices: { "synthetic-cpu-am4-new": bad } });
    assert.equal(r.plans[0].price.fullyPriced, false, String(bad));
  }
});

test("within budget ranks ahead of over budget when everything else is equal", () => {
  const a = { title: "A", id: "a", kind: "drop-in", addressesTargets: true, open: [], changes: [], requirements: [], appearance: { net: 0 }, price: { fullyPriced: true, withinBudget: false, overBudget: true } };
  const b = { ...a, title: "B", id: "b", price: { fullyPriced: true, withinBudget: true, overBudget: false } };
  const c = { ...a, title: "C", id: "c", price: { fullyPriced: false, withinBudget: null, overBudget: false } };
  const sorted = [a, c, b].sort((x, y) => comparePlans(x, y, { priority: "balance" }));
  assert.deepEqual(sorted.map((x) => x.id), ["b", "c", "a"]);
});

// ── Ordering ──────────────────────────────────────────────────────────────
test("plans that address the chosen components come first", () => {
  const a = { title: "A", id: "a", kind: "drop-in", addressesTargets: false, open: [], changes: [], requirements: [], appearance: { net: 0 }, price: { fullyPriced: false } };
  const b = { ...a, title: "B", id: "b", addressesTargets: true, open: [{}, {}, {}] };
  assert.deepEqual([a, b].sort((x, y) => comparePlans(x, y, { priority: "balance" })).map((x) => x.id), ["b", "a"]);
});

test("fewer items to verify, then fewer co-replacements (drop-in before platform)", () => {
  const base = { kind: "drop-in", addressesTargets: true, requirements: [], appearance: { net: 0 }, price: { fullyPriced: false } };
  const few = { ...base, title: "Z few", id: "1", open: [{}], changes: [{ required: false }] };
  const many = { ...base, title: "A many", id: "2", open: [{}, {}], changes: [{ required: false }] };
  const platform = { ...base, title: "B platform", id: "3", kind: "platform", open: [{}], changes: [{ required: false }, { required: true }, { required: true }] };
  for (const priority of ["performance", "balance"])
    assert.deepEqual([many, platform, few].sort((x, y) => comparePlans(x, y, { priority })).map((x) => x.id), ["1", "3", "2"]);
});

test("appearance priority puts a matching look ahead of fewer verification items; performance does not", () => {
  const app = (f) => ({ finish: { v: [f], src: "s1" }, rgb: null });
  const white = { ...syn("gpu", "gpu-white", { gpuChip: "Synthetic GX 300", memoryGB: 12, powerConnectors: [{ type: "8-pin PCIe", count: 1 }], includedAdapters: [], boardPowerW: 150 }), appearance: app("white") };
  const black = { ...syn("gpu", "gpu-black", { gpuChip: "Synthetic GX 300", memoryGB: 12, lengthMm: 250, thicknessMm: 45, slotWidth: 2, powerConnectors: [{ type: "8-pin PCIe", count: 1 }], includedAdapters: [], boardPowerW: 150,
    psuGuidance: { watts: 550, kind: "recommended", wording: "550 W", appliesTo: "this-model" } }), appearance: app("black") };
  const cat = createCatalog({ ...syntheticCatalog, gpu: [white, black] });
  const prefs = { targets: ["gpu"], appearance: { finish: "white" } };
  const byLook = run(am4(), { ...prefs, priority: "appearance" }, cat);
  const byPerf = run(am4(), { ...prefs, priority: "performance" }, cat);
  assert.equal(byLook.plans[0].changes[0].id, "synthetic-gpu-white");
  assert.ok(byLook.plans[0].appearance.matches.length);
  assert.ok(byLook.plans[0].why.some((w) => /Matches your appearance preference/.test(w)));
  assert.equal(byPerf.plans[0].changes[0].id, "synthetic-gpu-black", "the white card has more unknowns (length, thickness, PSU guidance)");
  assert.ok(byPerf.plans.find((p) => p.changes[0].id === "synthetic-gpu-black").appearance.mismatches.length);
});

test("undocumented appearance is reported as unknown, not assumed", () => {
  const r = run(am4({ case: null }), { targets: ["gpu"], appearance: { finish: "white", rgb: "no" } });
  assert.ok(r.plans.length >= 1);
  for (const p of r.plans) {
    assert.equal(p.appearance.matches.length, 0);
    assert.ok(p.appearance.unknown.length >= 1);
  }
});

test("ties break alphabetically so the order is stable", () => {
  const r1 = run(am4(), { targets: ["memory", "psu"], scope: "drop-in" });
  const r2 = run(am4(), { targets: ["memory", "psu"], scope: "drop-in" });
  assert.deepEqual(r1.plans.map((p) => p.id), r2.plans.map((p) => p.id));
});

// ── Explanations and D5 ────────────────────────────────────────────────────
test("each plan explains why, lists every change and what still needs verification", () => {
  const r = run(am4(), { targets: ["cpu", "gpu"], scope: "platform" });
  for (const p of r.plans) {
    assert.ok(p.why.length >= 1);
    for (const c of p.changes) { assert.ok(c.to); assert.ok(c.roleName); if (c.required) assert.ok(c.why, `${c.role}: required changes say why`); }
    for (const o of p.open) { assert.ok(o.title); assert.ok(o.message); }
    assert.ok(p.label.text);
    assert.ok(Array.isArray(p.comparisons));
  }
});

test("spec differences are facts: published values only, no invented figures", () => {
  const cmp = specComparison("cpu", P("cpu-am4-a"), P("cpu-am4-new"));
  const cores = cmp.rows.find((r) => r.field === "cores");
  assert.deepEqual([cores.from, cores.to, cores.higher], ["6", "8", true]);
  // cpu-am4-new's boost clock is unknown: no row is invented for it
  assert.ok(!cmp.rows.some((r) => r.field === "boostClockGHz"));
  const gpu = specComparison("gpu", noGpu(), P("gpu-short-8pin"));
  assert.equal(gpu.improved, true);
  assert.ok(gpu.rows.every((r) => r.from === "unknown"));
});

test("no performance scores, tiers, rankings or benchmark figures anywhere in the output", () => {
  const r = run(am4(), { targets: ["cpu", "gpu", "memory", "psu"], scope: "platform", priority: "performance" });
  const banned = /score|rank|tier|benchmark|fps|rating|percent/i;
  const walk = (o, path) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (path.includes("report") ) continue; // engine reports are covered by the engine tests (e.g. 12V-2x6 "ratedW")
      assert.ok(!banned.test(k), `field ${path}.${k}`);
      walk(v, `${path}.${k}`);
    }
  };
  for (const p of r.plans) { const { report, ...rest } = p; walk(rest, "plan"); }
  assert.ok(r.notices.includes(PERFORMANCE_NOTICE));
});

test("the performance notice appears whenever plans are shown", () => {
  for (const priority of ["performance", "balance", "appearance"]) {
    const r = run(am4(), { targets: ["cpu"], priority });
    if (r.plans.length) assert.ok(r.notices.includes(PERFORMANCE_NOTICE), priority);
  }
});

test("components not yet entered are named instead of guessed", () => {
  const r = run(am4({ memory: null }), { targets: ["memory"] });
  assert.ok(r.notices.some((n) => /Add your current memory/.test(n)));
  assert.equal(r.plans.length, 0);
});

test("without chosen components, processor, graphics and memory swaps are considered", () => {
  const r = run(am4(), {});
  const kinds = new Set(r.plans.map((p) => p.primary));
  assert.ok(kinds.size >= 2, [...kinds].join(","));
  for (const p of r.plans) assert.equal(p.addressesTargets, true);
});

test("every plan's report matches a fresh engine run on the same build", () => {
  const r = run(am4(), { targets: ["cpu"], scope: "platform" });
  assert.ok(r.plans.length >= 2);
  for (const p of r.plans) {
    const parts = am4();
    for (const c of p.changes) parts[c.role] = c.role === "memory" ? Array.from({ length: c.qty }, () => catalogPart(catalog.get(c.id))) : catalogPart(catalog.get(c.id));
    if (p.changes.some((c) => c.role === "motherboard")) parts.installedBios = null;
    const fresh = evaluateBuild(createBuild(parts), { today });
    assert.equal(fresh.verdict.status, p.verdict.status, p.title);
  }
});

test("what feels slow chooses which parts are looked at, only when none are chosen", () => {
  const games = run(am4(), { slow: ["games"] });
  assert.deepEqual(games.prefs.targets.sort(), ["cpu", "gpu"]);
  for (const p of games.plans) assert.ok(["cpu", "gpu"].includes(p.primary));
  assert.ok(games.plans.some((p) => p.why.some((w) => /games feels slow/.test(w))));
  const chosen = run(am4(), { slow: ["games"], targets: ["memory"] });
  assert.deepEqual(chosen.prefs.targets, ["memory"]);
  for (const p of chosen.plans) assert.equal(p.primary, "memory");
  for (const area of Object.values(SLOW_AREAS)) assert.ok(area.label && area.roles.length);
  assert.deepEqual(run(am4(), { slow: ["unknown-area"] }).prefs.targets, []);
});

test("when several kinds of change are possible, the best of each kind is shown before more of the same", () => {
  const r = run(am4(), { targets: ["cpu", "memory", "psu"], scope: "platform" });
  const kinds = r.plans.map((p) => (p.kind === "platform" ? "platform" : p.primary));
  assert.ok(kinds.includes("platform"), kinds.join(","));
  assert.ok(kinds.includes("cpu"));
});
