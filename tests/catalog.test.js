// Real hardware catalog: validation, and compatibility scenarios built from researched
// manufacturer data (public/data/catalog). Each expectation follows from the cited documents;
// see docs/catalog-source-report.md. If the catalog is re-verified and a source changes,
// these scenarios must be reviewed together with the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateCatalog, KINDS } from "../public/assets/js/finder/schema.js";
import { createCatalog, CATALOG_FILES } from "../public/assets/js/finder/data.js";
import { catalogPart, userPart, noGpu, createBuild } from "../public/assets/js/finder/model.js";
import { evaluateBuild } from "../public/assets/js/finder/engine.js";

const TODAY = "2026-12-21";
const dir = new URL("../public/data/catalog/", import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const data = { meta: load("meta.json") };
for (const [kind, file] of Object.entries(CATALOG_FILES)) if (kind !== "meta") data[kind] = load(file).entries;
const catalog = createCatalog(data);

const P = (id) => { const e = catalog.get(id); assert.ok(e, `catalog entry ${id} exists`); return catalogPart(e); };
const U = (kind, specs) => userPart(kind, specs, {});
function run(parts) {
  const r = evaluateBuild(createBuild(parts), { today: TODAY });
  r.by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  return r;
}
function expect(check, status, { reason, message, label } = {}) {
  assert.equal(check.status, status, `${check.id}: expected ${status}, got ${check.status} — ${check.message}`);
  if (reason) assert.equal(check.reasonKind, reason, `${check.id}: reason`);
  if (message) assert.match(check.message, message, check.id);
  if (label) assert.equal(check.label, label, check.id);
}

// ── The catalog itself ─────────────────────────────────────────────────────
test("the real catalog validates with no errors or warnings", () => {
  const r = validateCatalog(data, { today: TODAY });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.count, 37);
});

test("every catalog value cites a manufacturer source of the right publisher", () => {
  for (const kind of KINDS) for (const e of data[kind]) {
    assert.ok(!e.synthetic, `${e.id} is not synthetic`);
    for (const s of e.sources) {
      assert.ok(data.meta.manufacturerDomains[s.publisher], `${e.id}/${s.id} publisher ${s.publisher} approved`);
      assert.equal(s.accessed, TODAY, `${e.id}/${s.id} accessed date`);
      if (s.publisher !== e.manufacturer) {
        // The only cross-publisher citation allowed is a GPU chip vendor's reference figure (D1).
        const cited = Object.entries(e.specs).filter(([, c]) => c && c.src === s.id).map(([k]) => k);
        assert.deepEqual(cited, ["chipVendorPsuReference"], `${e.id}/${s.id} cross-publisher source used only for the chip vendor reference`);
      }
    }
  }
});

test("unknown values are explicit, never guessed", () => {
  // Spot checks of values the sources don't state.
  assert.equal(catalog.get("amd-ryzen-5-8600g").specs.launchDate, null, "AMD gives only Q1 2024");
  assert.equal(catalog.get("amd-ryzen-5-8600g").specs.boxedCooler, null);
  assert.equal(catalog.get("corsair-rm850x-2024").specs.cable12v2x6.v[0].ratedW, undefined, "included cable rating undocumented");
  assert.equal(catalog.get("corsair-rm850x-2024").specs.formFactor, null);
  assert.equal(catalog.get("seasonic-focus-gx-650").specs.pcieDaisyChain, null);
  assert.equal(catalog.get("gskill-f5-6000j3036g32gx2-tz5nrw").appearance.finish, null, "colour not stated on the page");
  for (const id of ["asus-tuf-gaming-b850-plus-wifi", "asus-prime-x870-p-wifi"])
    for (const e of catalog.get(id).cpuSupport.entries) assert.equal(e.minBios, null, `${id} ${e.cpuId}: ASUS "all" is not treated as the initial BIOS`);
});

// ── BIOS requirements on AM4 ───────────────────────────────────────────────
test("Ryzen 5000 on a B450 board: BIOS minimum from the ASUS CPU support list", () => {
  const base = { cpu: P("amd-ryzen-7-5800x3d"), motherboard: P("asus-prime-b450m-a-ii") };
  expect(run(base).by["board-cpu-support"], "compatible");
  expect(run(base).by["bios-requirement"], "needs-verification", { reason: "setup-dependent", message: /needs BIOS 3211 or later/ });
  const old = run({ ...base, installedBios: "2409" });
  expect(old.by["bios-requirement"], "incompatible", { reason: "update-required" });
  assert.equal(old.verdict.label, "Incompatible · BIOS update required");
  assert.match(old.by["bios-requirement"].action, /Flashback/i, "the board has BIOS FlashBack");
  expect(run({ ...base, installedBios: "3211" }).by["bios-requirement"], "compatible");
  // The 5600X needs an older minimum on the same board.
  expect(run({ cpu: P("amd-ryzen-5-5600x"), motherboard: P("asus-prime-b450m-a-ii"), installedBios: "2409" }).by["bios-requirement"], "compatible");
});

test("ASUS 'all' entries leave the BIOS minimum unknown instead of assuming support", () => {
  const r = run({ cpu: P("amd-ryzen-7-9800x3d"), motherboard: P("asus-tuf-gaming-b650-plus-wifi"), installedBios: "0821" });
  expect(r.by["board-cpu-support"], "compatible");
  expect(r.by["bios-requirement"], "needs-verification");
  assert.notEqual(r.verdict.status, "compatible");
  // A stated minimum is compared exactly.
  expect(run({ cpu: P("amd-ryzen-7-7800x3d"), motherboard: P("asus-prime-a620m-a"), installedBios: "0404" }).by["bios-requirement"], "compatible");
  expect(run({ cpu: P("amd-ryzen-7-9800x3d"), motherboard: P("asus-prime-a620m-a"), installedBios: "1807" }).by["bios-requirement"], "incompatible", { reason: "update-required" });
});

test("ASUS BIOS column: 'all' and contradictory duplicate rows never give a conclusive BIOS result", () => {
  const entry = (board, cpu) => catalog.get(board).cpuSupport.entries.find((e) => e.cpuId === cpu);
  // "all" was confirmed in the "Validated since BIOS" column (not only the PCB column).
  assert.deepEqual(entry("asus-tuf-gaming-b850-plus-wifi", "amd-ryzen-5-7600").listedAs, ["all"]);
  assert.equal(entry("asus-tuf-gaming-b850-plus-wifi", "amd-ryzen-5-7600").minBiosIssue, "unclear-value");
  // Duplicate 9800X3D rows: two boards disagree with themselves, two agree.
  assert.deepEqual(entry("asus-tuf-gaming-b650-plus-wifi", "amd-ryzen-7-9800x3d").listedAs, ["all", "2613"]);
  assert.deepEqual(entry("asus-rog-strix-b650e-i-gaming-wifi", "amd-ryzen-7-9800x3d").listedAs, ["all", "2611"]);
  for (const b of ["asus-tuf-gaming-b650-plus-wifi", "asus-rog-strix-b650e-i-gaming-wifi"]) {
    assert.equal(entry(b, "amd-ryzen-7-9800x3d").minBiosIssue, "conflicting-rows");
    // Even a BIOS newer than every listed version gets no conclusive result while the rows disagree.
    for (const bios of [undefined, "0821", "3001"]) {
      const c = run({ cpu: P("amd-ryzen-7-9800x3d"), motherboard: P(b), installedBios: bios }).by["bios-requirement"];
      expect(c, "needs-verification", { reason: "ambiguous", message: /different minimum BIOS versions \("all" and "26\d\d"\).*doesn't give a BIOS result/ });
      assert.match(c.action, /Flashback/i);
    }
  }
  assert.equal(entry("asus-prime-a620m-a", "amd-ryzen-7-9800x3d").minBios, "2613", "both rows give 2613");
  assert.deepEqual(entry("asus-prime-x870-p-wifi", "amd-ryzen-7-9800x3d").listedAs, ["all", "all"]);
  expect(run({ cpu: P("amd-ryzen-5-7600"), motherboard: P("asus-prime-x870-p-wifi"), installedBios: "1001" }).by["bios-requirement"],
    "needs-verification", { reason: "ambiguous", message: /shows "all" as the first BIOS.*minimum BIOS version is unknown/ });
});

test("GPU dimensions: only axes the maker labels are recorded; slot width drives the thickness check", () => {
  for (const id of ["sapphire-pulse-rx-9070-xt", "sapphire-pure-rx-9070-xt-oc", "sapphire-pulse-rx-9060-xt-oc-16gb",
    "powercolor-red-devil-spectral-white-rx-9070-xt", "asus-tuf-gaming-geforce-rtx-5070-ti-oc", "asus-prime-geforce-rtx-5070", "asus-dual-geforce-rtx-5060-white"]) {
    const s = catalog.get(id).specs;
    assert.equal(s.thicknessMm, null, `${id}: thickness axis not labeled by the maker`);
    assert.equal(s.heightMm, null, `${id}: height axis not labeled by the maker`);
    assert.ok(s.slotWidth, `${id}: slot width recorded`);
  }
  for (const id of ["sapphire-pulse-rx-9070-xt", "sapphire-pure-rx-9070-xt-oc", "sapphire-pulse-rx-9060-xt-oc-16gb"])
    assert.ok(catalog.get(id).specs.lengthMm, `${id}: Sapphire labels length "(L)"`);
});

test("GPU length (0.1.2): unlabeled ASUS/PowerColor dimensions are not treated as a confirmed length", () => {
  const published = {
    "powercolor-red-devil-spectral-white-rx-9070-xt": "340mm*132mm*69mm",
    "asus-tuf-gaming-geforce-rtx-5070-ti-oc": "329 x 140 x 62.5 mm",
    "asus-prime-geforce-rtx-5070": "304 x 126 x 50 mm",
    "asus-dual-geforce-rtx-5060-white": "228 x 123 x 50 mm"
  };
  for (const [id, dims] of Object.entries(published)) {
    const e = catalog.get(id);
    assert.equal(e.specs.lengthMm, null, `${id}: length unknown`);
    assert.ok(e.verification.unknownFields.includes("specs.lengthMm"));
    assert.ok(e.verification.notes.includes(dims), `${id}: the maker's unlabeled dimensions are quoted for the visitor`);
    // Neither a very large nor a very small case gives a conclusive result.
    for (const max of [600, 150]) {
      const c = run({ gpu: P(id), case: U("case", { maxGpuLengthMm: max }) }).by["gpu-length"];
      expect(c, "needs-verification", { reason: "data-missing" });
    }
  }
  for (const id of ["nvidia-geforce-rtx-5090-founders-edition", "nvidia-geforce-rtx-5080-founders-edition", "nvidia-geforce-rtx-5070-founders-edition"])
    assert.equal(catalog.get(id).specs.heightMm, null, `${id}: NVIDIA's "Width" is not recorded as height`);
  const gpu = P("sapphire-pulse-rx-9070-xt");
  expect(run({ gpu, case: U("case", { maxGpuSlots: 3 }) }).by["gpu-thickness"], "compatible", { label: "Compatible · based on your entries" });
  expect(run({ gpu, case: U("case", { maxGpuSlots: 2 }) }).by["gpu-thickness"], "incompatible");
  // A case limit in millimetres can't be compared with a slot count.
  expect(run({ gpu, case: U("case", { maxGpuThicknessMm: 70 }) }).by["gpu-thickness"], "needs-verification", { reason: "ambiguous" });
});

// ── AM4 → AM5 upgrade paths ────────────────────────────────────────────────
test("AM4 to AM5: socket and memory generation conflicts are explained", () => {
  const r = run({ cpu: P("amd-ryzen-7-9800x3d"), motherboard: P("asus-tuf-gaming-b550-plus"), memory: P("gskill-f4-3600c16d-32gvkc") });
  expect(r.by["cpu-socket"], "incompatible", { message: /AM5.*AM4/ });
  expect(r.by["memory-generation"], "incompatible");
  assert.equal(r.verdict.status, "incompatible");
  // Keeping DDR4 on a new AM5 board is a conflict too.
  expect(run({ cpu: P("amd-ryzen-5-7600"), motherboard: P("asus-prime-a620m-a"), memory: P("gskill-f4-3600c16d-32gvkc") }).by["memory-generation"], "incompatible");
  // A complete AM5 platform swap passes the core checks that have data.
  const swap = run({ cpu: P("amd-ryzen-5-7600"), motherboard: P("asus-prime-a620m-a"), memory: P("gskill-f5-6000j3038f16gx2-fx5"), installedBios: "0602" });
  for (const id of ["cpu-socket", "board-cpu-support", "bios-requirement", "memory-generation", "memory-slots-capacity"]) expect(swap.by[id], "compatible");
});

test("memory slots: a four-module kit doesn't fit a two-slot Mini-ITX board", () => {
  expect(run({ motherboard: P("asus-rog-strix-b550-i-gaming"), memory: P("gskill-f4-3200c16q-64gvk") }).by["memory-slots-capacity"], "incompatible", { message: /4 modules|slots/ });
  expect(run({ motherboard: P("asus-tuf-gaming-b550-plus"), memory: P("gskill-f4-3200c16q-64gvk") }).by["memory-slots-capacity"], "compatible");
});

test("display output: integrated graphics vs discrete card required", () => {
  expect(run({ cpu: P("amd-ryzen-5-8600g"), motherboard: P("asus-prime-a620m-a"), gpu: noGpu() }).by["display-output"], "compatible");
  expect(run({ cpu: P("amd-ryzen-5-5600x"), motherboard: P("asus-tuf-gaming-b550-plus"), gpu: noGpu() }).by["display-output"], "incompatible");
});

// ── D2: additional CPU power connectors, from the board manuals ────────────
test("D2: documented-optional second CPU connector on real ASUS boards", () => {
  const oneEps = U("psu", { epsConnectors: 1 });
  for (const id of ["asus-tuf-gaming-b650-plus-wifi", "asus-tuf-gaming-b850-plus-wifi", "asus-prime-x870-p-wifi"]) {
    const c = run({ motherboard: P(id), psu: oneEps }).by["cpu-power-connectors"];
    expect(c, "compatible", { message: /documents the additional connector as optional/ });
    assert.ok(c.evidence.some((e) => e.field === "secondaryCpuPower" && e.source && e.source.type === "manual-pdf"), `${id}: cites the manual`);
  }
  expect(run({ motherboard: P("asus-prime-x870-p-wifi"), psu: P("seasonic-focus-gx-650") }).by["cpu-power-connectors"], "compatible");
  expect(run({ motherboard: P("asus-prime-a620m-a"), psu: P("corsair-sf750-2024") }).by["cpu-power-connectors"], "compatible");
});

// ── D3: PCIe connectors vs cable runs on real power supplies ───────────────
test("D3: three-input card on daisy-chained Seasonic cables", () => {
  const card = P("powercolor-red-devil-spectral-white-rx-9070-xt"); // three 8-pin inputs
  // 6 connectors on 3 cables: one cable per input is possible.
  expect(run({ gpu: card, psu: P("seasonic-focus-gx-850") }).by["gpu-power-connectors"], "compatible");
  // 4 connectors on 2 cables, no documented daisy-chain guidance → can't be confirmed.
  expect(run({ gpu: card, psu: P("seasonic-focus-gx-650") }).by["gpu-power-connectors"], "needs-verification", { reason: "ambiguous", message: /only 2 separate cables/ });
  // Only 2 PCIe connectors at all → incompatible.
  expect(run({ gpu: card, psu: P("corsair-sf750-2024") }).by["gpu-power-connectors"], "incompatible", { message: /3 PCIe 8-pin\/6-pin inputs needed; the power supply has 2/ });
  // Two-input card on two daisy-chained cables: one cable per input is still possible.
  expect(run({ gpu: P("sapphire-pulse-rx-9070-xt"), psu: P("seasonic-focus-gx-650") }).by["gpu-power-connectors"], "compatible");
});

test("D3: 12V-2x6 cards, cable ratings and the card maker's adapter", () => {
  const C = (gpu, psu) => run({ gpu: P(gpu), psu: P(psu) }).by["gpu-power-connectors"];
  // RM1000x documents a 600 W native cable; the RTX 5090 requires 600 W.
  expect(C("nvidia-geforce-rtx-5090-founders-edition", "corsair-rm1000x-2024"), "compatible", { message: /provides/ });
  // RM850x: the native cable's rating isn't documented and only 3 PCIe connectors exist for a 4-input adapter.
  expect(C("nvidia-geforce-rtx-5090-founders-edition", "corsair-rm850x-2024"), "needs-verification", { reason: "ambiguous", message: /rating isn't documented/ });
  // RTX 5070 FE: the in-box adapter needs two 8-pin cables, which the RM850x has as separate cables.
  expect(C("nvidia-geforce-rtx-5070-founders-edition", "corsair-rm850x-2024"), "compatible", { message: /included adapter/ });
  // RTX 5090 FE on a Seasonic FOCUS GX-850: 6 connectors on 3 cables for a 4-input adapter → unconfirmed.
  expect(C("nvidia-geforce-rtx-5090-founders-edition", "seasonic-focus-gx-850"), "needs-verification", { reason: "ambiguous" });
  // SF750: only 2 PCIe connectors for a 3-input adapter, and its native cable's rating is undocumented → unconfirmed.
  expect(C("asus-tuf-gaming-geforce-rtx-5070-ti-oc", "corsair-sf750-2024"), "needs-verification", { reason: "ambiguous", message: /rating isn't documented/ });
  // The card maker's adapter is quoted as the maker lists it, and fed from separate cables (3 cables on the GX-850).
  const tuf = C("asus-tuf-gaming-geforce-rtx-5070-ti-oc", "seasonic-focus-gx-850");
  expect(tuf, "compatible", { message: /included adapter \(listed as "1 x Adpater Cable \(1 to 3\)", 3× 8-pin PCIe to 12V-2x6\)/ });
  assert.ok(tuf.notes.some((n) => /Uses 3 separate PCIe cables/.test(n)), "daisy-chained cables are not assumed");
  expect(C("asus-prime-geforce-rtx-5070", "seasonic-focus-gx-650"), "compatible", { message: /"1 x Adapter Cable \(1 to 2\)"/ });
  expect(C("nvidia-geforce-rtx-5080-founders-edition", "seasonic-focus-gx-650"), "needs-verification", { reason: "ambiguous" });
  // Modular cables from other models are never counted.
  assert.ok(C("sapphire-pulse-rx-9060-xt-oc-16gb", "corsair-rm850x-2024").notes.some((n) => /aren't interchangeable/.test(n)));
});

// ── D1: power supply wattage ───────────────────────────────────────────────
test("D1: card makers' PSU figures; no estimates; chip vendor figures are reference only", () => {
  const W = (gpu, psu) => run({ cpu: P("amd-ryzen-7-9800x3d"), gpu: P(gpu), psu: P(psu) }).by["psu-wattage"];
  // Sapphire states a minimum; below it is a documented conflict.
  expect(W("sapphire-pulse-rx-9070-xt", "seasonic-focus-gx-650"), "incompatible", { message: /below the 750 W the card maker states as the minimum/ });
  expect(W("sapphire-pulse-rx-9070-xt", "corsair-rm850x-2024"), "compatible");
  // PowerColor's stated minimum is 900 W.
  expect(W("powercolor-red-devil-spectral-white-rx-9070-xt", "corsair-rm850x-2024"), "incompatible", { message: /900 W/ });
  // NVIDIA's configuration-dependent figure is a recommendation: below it is Needs Verification.
  expect(W("nvidia-geforce-rtx-5090-founders-edition", "corsair-rm850x-2024"), "needs-verification", { message: /recommended 1000 W/ });
  expect(W("nvidia-geforce-rtx-5090-founders-edition", "corsair-rm1000x-2024"), "compatible");
  // A partner card is judged by its own maker's figure; NVIDIA's reference figure is listed but not used.
  const prime = W("asus-prime-geforce-rtx-5070", "seasonic-focus-gx-650");
  expect(prime, "needs-verification", { message: /recommended 750 W/ });
  assert.ok(prime.evidence.every((e) => e.field !== "chipVendorPsuReference" || /reference/i.test(String(e.value))));
  for (const c of [prime, W("asus-prime-geforce-rtx-5070", "corsair-rm850x-2024")]) assert.doesNotMatch(c.message, /\d+ W total|estimate[ds]? (system|total)/i);
});

test("a full real build never reads as fully compatible: user-checked items stay listed", () => {
  const r = run({
    cpu: P("amd-ryzen-7-9800x3d"), motherboard: P("asus-tuf-gaming-b850-plus-wifi"), memory: P("gskill-f5-6000j3038f16gx2-tz5nr"),
    gpu: P("sapphire-pulse-rx-9070-xt"), psu: P("corsair-rm850x-2024"), installedBios: "1001"
  });
  assert.notEqual(r.verdict.status, "incompatible", JSON.stringify(r.checks.filter((c) => c.status === "incompatible").map((c) => c.message)));
  assert.ok(r.notCheckedByTool.length >= 8);
  expect(r.by["bios-requirement"], "needs-verification"); // ASUS lists "all"
  expect(r.by["gpu-power-connectors"], "compatible");
  expect(r.by["cpu-power-connectors"], "compatible");
});

test("the generated source report is up to date", async () => {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, ["tools/source-report.js", "--check"], { cwd: new URL("..", import.meta.url), stdio: "pipe" });
});
