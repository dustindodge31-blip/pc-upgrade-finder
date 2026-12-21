// Engine: verdicts, group summaries, labels, provenance, catalog loading, and invariants
// checked across a large set of generated builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { evaluateBuild, summarize, displayLabel, NOT_CHECKED_BY_TOOL } from "../public/assets/js/finder/engine.js";
import { RULES, GROUPS } from "../public/assets/js/finder/rules/index.js";
import { catalogPart, userPart, noGpu, createBuild, buildFromSelection } from "../public/assets/js/finder/model.js";
import { createCatalog, loadCatalog } from "../public/assets/js/finder/data.js";
import { cpus, boards, gpus, memory, psus, syntheticCatalog, f, userCase, userCooler, FIXTURE_TODAY } from "./fixtures/synthetic.js";

const P = (slug) => catalogPart(f(slug));
const evalB = (parts) => evaluateBuild(createBuild(parts), { today: FIXTURE_TODAY });

test("there are exactly 17 checks with unique ids in three groups", () => {
  assert.equal(RULES.length, 17);
  assert.equal(new Set(RULES.map((r) => r.id)).size, 17);
  const groupIds = GROUPS.map((g) => g.id);
  assert.deepEqual(groupIds, ["core", "power", "fit"]);
  for (const r of RULES) {
    assert.ok(groupIds.includes(r.group), r.id);
    if (r.informational) assert.equal(r.critical, false, `${r.id}: informational checks can't be critical`);
  }
  assert.deepEqual(RULES.filter((r) => r.informational).map((r) => r.id).sort(), ["memory-speed", "pcie-link"]);
});

test("an empty build is Not checked, with every check explaining what to add", () => {
  const r = evalB({});
  assert.equal(r.verdict.status, "not-checked");
  for (const g of r.groups) assert.equal(g.status, "not-checked");
  for (const c of r.checks) { assert.equal(c.status, "not-checked"); assert.match(c.message, /^Add the /); }
  assert.ok(r.notCheckedByTool.length >= 5);
});

test("manufacturer-only platform: Core is Compatible, but the build can't be Compatible while fit is unchecked", () => {
  const r = evalB({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: P("ram-ddr5-ecc"), gpu: P("gpu-long-12v"), psu: P("psu-850-native"), installedBios: "7Z99vAC" });
  const core = r.groups.find((g) => g.id === "core");
  const power = r.groups.find((g) => g.id === "power");
  const fit = r.groups.find((g) => g.id === "fit");
  assert.equal(power.label, "Compatible");
  // BIOS comparison uses the visitor's installed version → provisional
  assert.equal(core.status, "needs-verification");
  assert.equal(core.provisional, true);
  assert.equal(fit.status, "not-checked");
  assert.equal(r.verdict.status, "needs-verification");
  assert.ok(r.verdict.items.includes("gpu-length"));
});

test("Core platform reaches plain Compatible on manufacturer data alone", () => {
  const r = evalB({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb"), memory: P("ram-ddr4-4x32"), gpu: P("gpu-short-8pin") });
  const core = r.groups.find((g) => g.id === "core");
  assert.equal(core.status, "compatible");
  assert.equal(core.label, "Compatible");
});

test("a complete build that passes on visitor entries is only provisionally compatible", () => {
  const r = evalB({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: P("ram-ddr5-ecc"), gpu: P("gpu-short-8pin"), psu: P("psu-850-native"),
    case: userPart("case", userCase), cooler: userPart("cooler", userCooler), installedBios: "7Z99vAC" });
  assert.equal(r.verdict.status, "needs-verification");
  assert.equal(r.verdict.provisional, true);
  assert.equal(r.verdict.label, "Needs Verification · provisionally compatible based on your entries");
  assert.ok(r.verdict.items.includes("gpu-length") && r.verdict.items.includes("bios-requirement"));
  assert.equal(r.groups.find((g) => g.id === "fit").provisional, true);
});

test("a BIOS-only conflict is reported as fixable by an update", () => {
  const r = evalB({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb"), memory: P("ram-ddr4-2x16"), installedBios: "F40" });
  assert.equal(r.verdict.status, "incompatible");
  assert.equal(r.verdict.label, "Incompatible · BIOS update required");
  assert.match(r.verdict.message, /may work together after the BIOS is updated/);
  const both = evalB({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb"), memory: P("ram-ddr5-2x16"), installedBios: "F40" });
  assert.equal(both.verdict.label, "Incompatible");
});

test("an incompatibility outranks open checks; non-critical notices don't block", () => {
  const r = evalB({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb"), gpu: noGpu() });
  assert.equal(r.verdict.status, "incompatible");
  // cpu-am4-apu is supported from BIOS F40 on this board; the BIOS check needs the installed version
  const notice = evalB({ cpu: P("cpu-am4-apu"), motherboard: P("board-am4-gb"), memory: P("ram-ddr4-2x16"), gpu: P("gpu-short-8pin"), installedBios: "F62" });
  const core = notice.groups.find((g) => g.id === "core");
  assert.equal(notice.checks.find((c) => c.id === "memory-speed").status, "needs-verification");
  assert.equal(notice.checks.find((c) => c.id === "pcie-link").status, "needs-verification");
  assert.equal(core.status, "needs-verification", "the visitor-entered BIOS makes the group provisional");
  assert.equal(core.provisional, true);
  assert.deepEqual(core.items, ["bios-requirement"], "only the BIOS result is open; the two notices don't count");
});

test("summarize: the four verdict paths and not-applicable checks", () => {
  const c = (status, extra = {}) => ({ id: Math.random().toString(36), status, critical: true, basis: "manufacturer", reasonKind: "verified", ...extra });
  assert.equal(summarize([c("compatible"), c("compatible")]).label, "Compatible");
  assert.equal(summarize([c("compatible"), c("compatible", { basis: "mixed" })]).provisional, true);
  assert.equal(summarize([c("compatible"), c("needs-verification", { reasonKind: "data-missing" })]).status, "needs-verification");
  assert.equal(summarize([c("compatible"), c("not-checked", { reasonKind: "input-missing" })]).status, "needs-verification");
  assert.equal(summarize([c("needs-verification"), c("incompatible", { reasonKind: "conflict" })]).status, "incompatible");
  assert.equal(summarize([c("compatible"), c("not-checked", { reasonKind: "not-applicable" })]).label, "Compatible");
  assert.equal(summarize([c("compatible"), c("incompatible", { critical: false, reasonKind: "conflict" })]).status, "incompatible", "non-critical conflicts still count");
});

test("display labels", () => {
  assert.equal(displayLabel({ status: "compatible", basis: "manufacturer" }), "Compatible");
  assert.equal(displayLabel({ status: "compatible", basis: "user" }), "Compatible · based on your entries");
  assert.equal(displayLabel({ status: "compatible", basis: "mixed" }), "Compatible · based on your entries");
  assert.equal(displayLabel({ status: "incompatible", basis: "mixed", reasonKind: "conflict" }), "Incompatible · based on your entries");
  assert.equal(displayLabel({ status: "incompatible", basis: "mixed", reasonKind: "update-required" }), "Incompatible · BIOS update required");
  assert.equal(displayLabel({ status: "needs-verification", reasonKind: "advisory" }), "Needs Verification · notice");
  assert.equal(displayLabel({ status: "not-checked" }), "Not checked");
});

test("invalid visitor input is dropped, reported, and never trusted", () => {
  const r = evalB({ gpu: userPart("gpu", { gpuChip: "My card", lengthMm: "very long", colour: "red" }), case: userPart("case", { maxGpuLengthMm: -5 }) });
  assert.ok(r.inputWarnings.some((w) => /Length \(mm\): must be a number/.test(w)));
  assert.ok(r.inputWarnings.some((w) => /"colour" isn't a recognised gpu field/.test(w)));
  assert.ok(r.inputWarnings.some((w) => /Maximum graphics card length/.test(w)));
  assert.equal(r.checks.find((c) => c.id === "gpu-length").status, "needs-verification");
});

test("buildFromSelection resolves catalog ids, visitor specs and 'no graphics card'", () => {
  const catalog = createCatalog(syntheticCatalog);
  const b = buildFromSelection({ cpu: { catalogId: "synthetic-cpu-am4-apu" }, motherboard: { user: { socket: "AM4", formFactor: "ATX" }, label: "My board" }, gpu: "none", memory: [{ catalogId: "synthetic-ram-ddr4-2x16" }], installedBios: " F40 " }, catalog);
  assert.equal(b.cpu.provenance, "catalog");
  assert.equal(b.motherboard.provenance, "user");
  assert.equal(b.motherboard.label, "My board");
  assert.equal(b.gpu.none, true);
  assert.equal(b.memory.length, 1);
  assert.equal(b.installedBios.v, "F40");
  assert.throws(() => buildFromSelection({ cpu: { catalogId: "nope" } }, catalog), /Unknown catalog id/);
  assert.throws(() => createBuild({ cpu: P("board-am4-gb") }), /expected a cpu part/);
});

test("loadCatalog: same-site relative URLs only, validates file kinds", async () => {
  const files = { "meta.json": syntheticCatalog.meta, "cpus.json": { kind: "cpu", entries: cpus }, "motherboards.json": { kind: "motherboard", entries: boards },
    "gpus.json": { kind: "gpu", entries: gpus }, "memory.json": { kind: "memory", entries: memory }, "psus.json": { kind: "psu", entries: psus } };
  const requested = [];
  const fakeFetch = async (url) => { requested.push(url); const name = url.split("/").pop(); return { ok: !!files[name], status: 200, json: async () => files[name] }; };
  const cat = await loadCatalog("/data/catalog/", fakeFetch);
  assert.equal(cat.size, 29);
  assert.ok(requested.every((u) => u.startsWith("/data/catalog/")));
  await assert.rejects(loadCatalog("https://elsewhere.example.net/", fakeFetch), /relative URL only/);
  files["gpus.json"] = { kind: "cpu", entries: [] };
  await assert.rejects(loadCatalog("/data/catalog/", fakeFetch), /gpus.json has kind cpu/);
});

test("engine modules are pure: no DOM, storage or network access", async () => {
  const dir = "public/assets/js/finder";
  const files = [...(await readdir(dir)).filter((x) => x.endsWith(".js")).map((x) => join(dir, x)), ...(await readdir(join(dir, "rules"))).map((x) => join(dir, "rules", x))];
  for (const file of files) {
    const src = (await readFile(file, "utf8")).replace(/\/\/.*$/gm, "");
    assert.doesNotMatch(src, /\b(document|window|localStorage|sessionStorage|XMLHttpRequest|navigator|WebSocket|sendBeacon)\b/, file);
    if (!file.endsWith("data.js")) assert.doesNotMatch(src, /\bfetch\s*\(/, file);
    assert.doesNotMatch(src, /https?:\/\//, file);
  }
});

// ── Invariants over many generated builds ──────────────────────────────────
test("invariants hold across 1,400 generated builds", () => {
  const cases = [null, userCase, { maxGpuLengthMm: 250, maxGpuSlots: 2, supportedFormFactors: ["Mini-ITX"], maxCpuCoolerHeightMm: 60, psuFormFactors: ["SFX"] }, { supportedFormFactors: ["ATX"] }];
  const coolers = [null, userCooler, { boxed: true }, { sockets: ["AM4"] }];
  const bioses = [null, "F51", "F62", "3.30", "7Z99vAC", "1813", "garbage"];
  const gpuOptions = [...gpus.map((g) => () => catalogPart(g)), () => noGpu(), () => userPart("gpu", { gpuChip: "Visitor card", lengthMm: 280, powerConnectors: [{ type: "8-pin PCIe", count: 2 }] })];
  let n = 0;
  const seen = { compatible: 0, incompatible: 0, "needs-verification": 0, "not-checked": 0 };
  for (const cpu of cpus) for (const mb of boards) for (const gpuF of gpuOptions) for (const psu of psus) {
    const i = n++;
    const drop = i % 9 === 0 ? ["memory"] : i % 13 === 0 ? ["psu", "cpu"] : [];
    const parts = {
      cpu: drop.includes("cpu") ? null : catalogPart(cpu),
      motherboard: catalogPart(mb),
      memory: drop.includes("memory") ? null : catalogPart(memory[i % memory.length]),
      gpu: gpuF(),
      psu: drop.includes("psu") ? null : catalogPart(psu),
      case: cases[i % cases.length] ? userPart("case", cases[i % cases.length]) : null,
      cooler: coolers[(i >> 2) % coolers.length] ? userPart("cooler", coolers[(i >> 2) % coolers.length]) : null,
      installedBios: bioses[i % bioses.length]
    };
    const r = evaluateBuild(createBuild(parts), { today: FIXTURE_TODAY });
    for (const c of r.checks) {
      seen[c.status]++;
      const where = `build ${i} ${c.id}: ${c.message}`;
      assert.ok(["compatible", "incompatible", "needs-verification", "not-checked"].includes(c.status), where);
      assert.ok(c.message && c.message.length > 10, where);
      assert.equal(c.label, displayLabel(c), where);
      assert.doesNotMatch(c.message, /internal error|undefined|NaN|\[object Object\]/, where);
      if (c.status === "compatible" || c.status === "incompatible") assert.ok(c.evidence.length > 0, "conclusive results must cite evidence: " + where);
      if (c.status === "needs-verification" && c.reasonKind !== "advisory") assert.ok(c.missing.length || c.action || c.evidence.length, "open results must say what's missing: " + where);
      if (c.informational) assert.notEqual(c.status, "incompatible", where);
      for (const e of c.evidence) {
        if (e.basis === "manufacturer") assert.ok(e.source && e.source.url && e.source.accessed, "manufacturer evidence needs a source: " + where);
        else assert.equal(e.source, null, where);
      }
      if (c.id === "psu-wattage" && (c.status === "compatible" || c.status === "incompatible"))
        assert.ok(c.evidence.some((e) => e.field === "psuGuidance"), "wattage conclusions require manufacturer guidance: " + where);
    }
    // A plain Compatible verdict can never rest on visitor data or open checks
    if (r.verdict.status === "compatible") {
      for (const c of r.checks.filter((x) => x.critical && x.reasonKind !== "not-applicable")) {
        assert.equal(c.status, "compatible", `build ${i}`);
        assert.equal(c.basis, "manufacturer", `build ${i}`);
      }
    }
    if (r.groups.some((g) => g.status === "incompatible")) assert.equal(r.verdict.status, "incompatible", `build ${i}`);
  }
  assert.equal(n, 5 * 5 * 8 * 7);
  for (const [k, v] of Object.entries(seen)) assert.ok(v > 50, `the generated builds should exercise every status (${k}: ${v})`);
});

test("the tool's unchecked items are always reported", () => {
  assert.ok(NOT_CHECKED_BY_TOOL.some((x) => /M\.2/.test(x)));
  assert.ok(NOT_CHECKED_BY_TOOL.some((x) => /power draw/.test(x)));
  assert.deepEqual(evalB({ cpu: P("cpu-am4-a") }).notCheckedByTool, NOT_CHECKED_BY_TOOL);
});
