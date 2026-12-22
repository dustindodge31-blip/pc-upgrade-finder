// Catalog safety corrections (catalog 0.1.3, publication review issues 6, 8 and 9a), with
// controlled dates. All parts are synthetic fixtures; nothing here is a real product.
//  - issue 8: a result that relies on manufacturer data past its re-verification date is never
//    conclusive, and an outdated entry can never produce a Compatible verdict;
//  - issue 6: a card adapter whose plugs aren't documented never makes a power check Compatible;
//  - issue 9a: a maximum-memory value that another official document contradicts is not confirmed
//    above the lower value, and is not called a conflict either.
import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogPart, userPart, noGpu, createBuild } from "../public/assets/js/finder/model.js";
import { evaluateBuild, outdatedParts, STATUS, REASON } from "../public/assets/js/finder/engine.js";
import { recommend } from "../public/assets/js/finder/recommend.js";
import { createCatalog } from "../public/assets/js/finder/data.js";
import { validateEntry, reverifyDueOn, addMonths } from "../public/assets/js/finder/schema.js";
import { REASON_TEXT } from "../public/assets/js/finder/ui/format.js";
import { syntheticCatalog, f, userCase, userCooler, FIXTURE_TODAY } from "./fixtures/synthetic.js";

const clone = (x) => structuredClone(x);
const P = (slug) => catalogPart(f(slug));
const by = (r) => Object.fromEntries(r.checks.map((c) => [c.id, c]));
const evalOn = (parts, today) => { const r = evaluateBuild(createBuild(parts), { today }); r.by = by(r); return r; };
const dayBefore = (iso) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

const BOARD_DUE = reverifyDueOn(f("board-am5-msi"));
const OTHER_DUE = reverifyDueOn(f("cpu-am5-a"));
const LATEST_DUE = [...Object.values(syntheticCatalog).flatMap((v) => Array.isArray(v) ? v : [])].map(reverifyDueOn).filter(Boolean).sort().at(-1);

// A complete AM5 build on manufacturer data only (except the visitor's case and cooler).
const am5 = (extra = {}) => ({
  cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: [P("ram-ddr5-2x16")], gpu: P("gpu-long-12v"), psu: P("psu-850-native"), ...extra
});

// ── Issue 8: re-verification dates ─────────────────────────────────────────
test("reverifyDueOn: boards still receiving BIOS updates are due after 6 months, other entries after 12", () => {
  assert.equal(BOARD_DUE, addMonths("2026-11-01", 6));
  assert.equal(BOARD_DUE, "2027-05-01");
  assert.equal(OTHER_DUE, "2027-11-01");
  assert.equal(reverifyDueOn(f("board-am4-gb")), "2027-11-01", "a board no longer receiving BIOS updates uses the 12-month period");
  assert.equal(reverifyDueOn(f("psu-850-native")), "2027-11-01");
  // A CPU support list checked earlier than the specs brings the date forward.
  const e = clone(f("board-am5-msi"));
  e.cpuSupport.listCheckedOn = "2026-09-15";
  assert.equal(reverifyDueOn(e), "2027-03-15");
  assert.equal(reverifyDueOn({ kind: "cpu" }), null);
  // The part summary carries the date through to the engine.
  assert.deepEqual(P("board-am5-msi").verification, { verifiedOn: "2026-11-01", status: f("board-am5-msi").verification.status, dueOn: "2027-05-01" });
});

test("before the re-verification date nothing changes; from the due date on, results that use the data are Needs Verification", () => {
  const before = evalOn(am5(), dayBefore(BOARD_DUE));
  assert.equal(before.by["cpu-socket"].status, STATUS.COMPATIBLE);
  assert.equal(before.by["memory-slots-capacity"].status, STATUS.COMPATIBLE);
  assert.ok(before.checks.every((c) => c.reasonKind !== REASON.OUTDATED));

  for (const today of [BOARD_DUE, "2027-08-01"]) {
    const r = evalOn(am5(), today);
    for (const id of ["cpu-socket", "board-cpu-support", "memory-generation", "memory-module-type", "memory-slots-capacity", "cpu-power-connectors"]) {
      const c = r.by[id];
      assert.equal(c.status, STATUS.VERIFY, `${today} ${id}: ${c.status}`);
      assert.equal(c.reasonKind, REASON.OUTDATED, id);
      assert.equal(c.previousStatus, STATUS.COMPATIBLE, id);
      assert.match(c.label, /Needs Verification/);
      assert.match(c.message, /^Not confirmed: the specifications this check uses are due to be rechecked\. On the data we have, it would pass: /);
      assert.ok(c.notes.some((n) => n.includes("(checked 2026-11-01, due for re-check 2027-05-01)")), id);
      assert.match(c.action, /Check the current specifications on the manufacturer's pages/);
      assert.deepEqual(c.outdated.map((o) => o.dueOn), ["2027-05-01"]);
    }
    // Checks that don't use the board are unaffected until their own parts are due.
    assert.equal(r.by["gpu-power-connectors"].status, STATUS.COMPATIBLE);
    assert.equal(r.by["display-output"].status, STATUS.COMPATIBLE);
    assert.notEqual(r.verdict.status, STATUS.COMPATIBLE);
  }
  assert.match(REASON_TEXT[REASON.OUTDATED], /due to be rechecked/);
});

test("an outdated entry can never produce a Compatible verdict, even with every other check passing", () => {
  const parts = am5({ case: userPart("case", userCase), cooler: userPart("cooler", userCooler) });
  for (const today of [BOARD_DUE, OTHER_DUE, LATEST_DUE, "2030-01-01"]) {
    const r = evalOn(parts, today);
    assert.notEqual(r.verdict.status, STATUS.COMPATIBLE, today);
    assert.ok(r.checks.some((c) => c.reasonKind === REASON.OUTDATED), today);
    // A check left Compatible never uses an outdated catalog part.
    const rules = Object.fromEntries(r.checks.map((c) => [c.id, c]));
    for (const c of r.checks) if (c.status === STATUS.COMPATIBLE) assert.ok(!c.outdated, `${today} ${c.id}`);
    assert.ok(rules["cpu-socket"].status !== STATUS.COMPATIBLE, today);
  }
  assert.deepEqual(outdatedParts({ needs: ["cpu", "motherboard"] }, createBuild(parts), dayBefore(BOARD_DUE)), []);
  assert.deepEqual(outdatedParts({ needs: ["cpu", "motherboard"] }, createBuild(parts), BOARD_DUE).map((p) => p.id), [P("board-am5-msi").id]);
  // After every catalog entry is due, no check that uses catalog data stays Compatible or Incompatible.
  const r = evalOn(parts, LATEST_DUE);
  for (const c of r.checks) {
    if (c.status === STATUS.NOT_CHECKED || c.reasonKind === REASON.NOT_APPLICABLE) continue;
    if (c.basis === "user") continue; // visitor-entered parts have no re-verification date
    assert.equal(c.status, STATUS.VERIFY, `${c.id}: ${c.status} — ${c.message}`);
  }
});

test("conflicts: an outdated one becomes Needs Verification (keeping what the data shows); a current one is preserved", () => {
  const due = reverifyDueOn(f("board-am4-gb"));
  // Socket conflict that relies on an outdated board.
  const old = evalOn({ cpu: P("cpu-am5-a"), motherboard: P("board-am4-gb") }, due);
  const socket = old.by["cpu-socket"];
  assert.equal(socket.status, STATUS.VERIFY);
  assert.equal(socket.reasonKind, REASON.OUTDATED);
  assert.equal(socket.previousStatus, STATUS.INCOMPATIBLE);
  assert.match(socket.message, /would show a conflict: .*socket AM5 but the motherboard has socket AM4/);
  assert.equal(old.verdict.status, STATUS.VERIFY, "never Compatible");
  // The same conflict before the due date is conclusive.
  assert.equal(evalOn({ cpu: P("cpu-am5-a"), motherboard: P("board-am4-gb") }, dayBefore(due)).by["cpu-socket"].status, STATUS.INCOMPATIBLE);

  // A conflict between current parts stays Incompatible while another part in the build is outdated.
  const mixed = evalOn(am5({ psu: P("psu-650-legacy") }), BOARD_DUE);
  assert.equal(mixed.by["gpu-power-connectors"].status, STATUS.INCOMPATIBLE);
  assert.equal(mixed.by["gpu-power-connectors"].reasonKind, REASON.CONFLICT);
  assert.equal(mixed.by["cpu-socket"].reasonKind, REASON.OUTDATED);
  assert.equal(mixed.verdict.status, STATUS.INCOMPATIBLE);
  // Display output with no graphics card and a processor without graphics: current data → still a conflict.
  const noGraphics = clone(f("cpu-am5-a"));
  noGraphics.specs.integratedGraphics.v = false;
  const display = evalOn({ cpu: catalogPart(noGraphics), motherboard: P("board-am5-msi"), gpu: noGpu() }, BOARD_DUE);
  assert.equal(display.by["display-output"].status, STATUS.INCOMPATIBLE);
  assert.equal(display.verdict.status, STATUS.INCOMPATIBLE);

  // BIOS-update results on outdated data say so and are not conclusive.
  const bios = evalOn({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb"), installedBios: "F50" }, due).by["bios-requirement"];
  assert.equal(bios.status, STATUS.VERIFY);
  assert.match(bios.message, /would need a BIOS update/);
});

test("Needs Verification results on outdated data keep their reason and gain the dates", () => {
  const r = evalOn({ cpu: P("cpu-am5-unknowns"), motherboard: P("board-am5-msi") }, BOARD_DUE);
  const c = r.checks.find((x) => x.status === STATUS.VERIFY && x.reasonKind !== REASON.OUTDATED && x.outdated);
  assert.ok(c, "a check that already needed verification");
  assert.ok(c.notes.some((n) => /due for re-check 2027-05-01/.test(n)));
});

test("recommendations: no plan is Compatible on outdated data, and none is built on an outdated conflict", () => {
  const catalog = createCatalog(syntheticCatalog);
  const current = { cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb"), memory: [P("ram-ddr4-2x16")], gpu: P("gpu-short-8pin"), psu: P("psu-650-legacy"),
    case: userPart("case", userCase), cooler: userPart("cooler", userCooler), installedBios: "F62" };
  let plans = 0;
  for (const today of [FIXTURE_TODAY, BOARD_DUE, OTHER_DUE, LATEST_DUE]) {
    for (const prefs of [{ targets: ["gpu"] }, { targets: ["cpu"], scope: "platform" }, { targets: ["psu"] }, { targets: ["memory"] }]) {
      const r = recommend(createBuild(current), catalog, prefs, { today });
      for (const p of r.plans) {
        plans++;
        const outdated = p.report.checks.filter((c) => c.reasonKind === REASON.OUTDATED);
        if (outdated.length) assert.notEqual(p.label.status, STATUS.COMPATIBLE, `${today} ${p.id}`);
        if (today >= LATEST_DUE) assert.notEqual(p.label.status, STATUS.COMPATIBLE, `${today} ${p.id}`);
        assert.ok(!outdated.some((c) => c.previousStatus === STATUS.INCOMPATIBLE), `${today} ${p.id} built on an outdated conflict`);
        for (const c of outdated.filter((x) => x.critical)) assert.ok(p.open.some((o) => o.id === c.id), `${p.id}: ${c.id} listed as an open item`);
      }
    }
  }
  assert.ok(plans > 0);
});

// ── Issue 6: card adapters whose plugs aren't documented ──────────────────
test("an included adapter whose plugs aren't documented never makes the card power check Compatible", () => {
  const documented = P("gpu-long-12v");
  const viaAdapter = { gpu: documented, psu: P("psu-750-official-cable") };
  assert.equal(evalOn(viaAdapter, FIXTURE_TODAY).by["gpu-power-connectors"].status, STATUS.COMPATIBLE);
  for (const flag of [false, undefined]) {
    const e = clone(f("gpu-long-12v"));
    if (flag === undefined) delete e.specs.includedAdapters.v[0].connectorsDocumented; else e.specs.includedAdapters.v[0].connectorsDocumented = flag;
    const card = catalogPart(e);
    for (const psu of ["psu-750-official-cable", "psu-1000-450cable", "psu-daisy-silent"]) {
      const c = evalOn({ gpu: card, psu: P(psu) }, FIXTURE_TODAY).by["gpu-power-connectors"];
      assert.notEqual(c.status, STATUS.COMPATIBLE, `${psu}: ${c.message}`);
    }
    const c = evalOn({ gpu: card, psu: P("psu-750-official-cable") }, FIXTURE_TODAY).by["gpu-power-connectors"];
    assert.equal(c.status, STATUS.VERIFY);
    assert.equal(c.reasonKind, REASON.AMBIGUOUS);
    assert.match(c.message, /adapter's plugs aren't documented, so this isn't confirmed/);
    assert.match(c.action, /takes 3 PCIe 8-pin \(6\+2-pin\) plugs and outputs one 12V-2x6 \(16-pin\) plug/);
    assert.match(c.action, /Don't use a daisy-chained cable/);
    // A native cable of the right rating doesn't need the adapter, so the result is unaffected.
    assert.equal(evalOn({ gpu: card, psu: P("psu-850-native") }, FIXTURE_TODAY).by["gpu-power-connectors"].status, STATUS.COMPATIBLE);
    // A real shortage of connectors is still a conflict.
    assert.equal(evalOn({ gpu: card, psu: P("psu-650-legacy") }, FIXTURE_TODAY).by["gpu-power-connectors"].status, STATUS.INCOMPATIBLE);
  }
});

// ── Issue 9a: official documents that disagree on maximum memory ───────────
function conflictedBoard() {
  const e = clone(f("board-am5-msi"));
  e.specs.maxMemoryPerSlotGB.v = 64; // so 2 × 64 GB modules are within the per-slot limit
  e.documentConflicts = [{ field: "maxMemoryGB", value: 128, src: "s2", statement: "The synthetic manual gives 128 GB; the synthetic spec page gives 192 GB." }];
  return e;
}

test("maximum memory: above the lower documented value is Needs Verification, not a conflict; up to it is Compatible", () => {
  const board = catalogPart(conflictedBoard());
  const at = (kits) => evalOn({ cpu: P("cpu-am5-a"), motherboard: board, memory: kits.map(P) }, FIXTURE_TODAY).by["memory-slots-capacity"];
  assert.equal(at(["ram-ddr5-2x64"]).status, STATUS.COMPATIBLE, "128 GB is within both documents");
  const over = at(["ram-ddr5-2x64", "ram-ddr5-2x16"]); // 160 GB
  assert.equal(over.status, STATUS.VERIFY);
  assert.equal(over.reasonKind, REASON.AMBIGUOUS);
  assert.match(over.message, /160 GB is more than one of ASUS's documents allows|160 GB is more than one of/);
  assert.match(over.message, /synthetic manual gives 128 GB/);
  assert.match(over.action, /Up to 128 GB is supported by both documents/);
  assert.ok(over.evidence.some((ev) => /other official source/.test(ev.fieldLabel || "") && /128 GB/.test(String(ev.value))));
  // Above the higher recorded value the conflict stands: both documents rule it out.
  const e = conflictedBoard(); e.specs.maxMemoryGB.v = 128; e.documentConflicts[0].value = 64;
  const both = evalOn({ cpu: P("cpu-am5-a"), motherboard: catalogPart(e), memory: [P("ram-ddr5-2x64"), P("ram-ddr5-2x16")] }, FIXTURE_TODAY).by["memory-slots-capacity"];
  assert.equal(both.status, STATUS.INCOMPATIBLE);
  // Without a documented disagreement the result is unchanged.
  const plain = conflictedBoard(); delete plain.documentConflicts;
  assert.equal(evalOn({ cpu: P("cpu-am5-a"), motherboard: catalogPart(plain), memory: [P("ram-ddr5-2x64"), P("ram-ddr5-2x16")] }, FIXTURE_TODAY).by["memory-slots-capacity"].status, STATUS.COMPATIBLE);
});

test("documentConflicts schema: field, value, source and statement are checked", () => {
  const errs = (e) => validateEntry(e, { today: FIXTURE_TODAY, allowSynthetic: true }).errors;
  assert.deepEqual(errs(conflictedBoard()), []);
  const bad = (mut, re) => { const e = conflictedBoard(); mut(e); const list = errs(e); assert.ok(list.some((x) => re.test(x)), `${re}: ${list.join(" | ") || "(no errors)"}`); };
  bad((e) => { e.documentConflicts = []; }, /non-empty list/);
  bad((e) => { e.documentConflicts[0].field = "memorySlots"; }, /field must be one of maxMemoryGB/);
  bad((e) => { e.documentConflicts[0].value = 256; }, /must be lower than the recorded one/);
  bad((e) => { e.documentConflicts[0].value = "128"; }, /value/);
  bad((e) => { e.documentConflicts[0].src = "s9"; }, /unknown source "s9"/);
  bad((e) => { e.documentConflicts[0].src = e.specs.maxMemoryGB.src; }, /src|source/);
  bad((e) => { e.documentConflicts[0].statement = " "; }, /statement is required/);
  bad((e) => { e.documentConflicts[0].note = "x"; }, /unknown keys note/);
  bad((e) => { e.specs.maxMemoryGB = { v: null, src: null }; }, /recorded value is unknown|maxMemoryGB/);
  const cpu = clone(f("cpu-am5-a")); cpu.documentConflicts = [{ field: "maxMemoryGB", value: 1, src: "s1", statement: "x" }];
  assert.ok(errs(cpu).some((x) => /none for this kind/.test(x)));
});
