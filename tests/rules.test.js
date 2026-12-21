// Compatibility rules: valid configurations, conflicts, missing information, edge cases and
// misleading specification combinations. All parts are synthetic fixtures or visitor-entered specs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogPart, userPart, noGpu, createBuild } from "../public/assets/js/finder/model.js";
import { evaluateBuild } from "../public/assets/js/finder/engine.js";
import { f, userCase, userCooler, FIXTURE_TODAY } from "./fixtures/synthetic.js";

const P = (slug) => catalogPart(f(slug));
const U = (kind, specs, label) => userPart(kind, specs, { label });
function run(parts) {
  const r = evaluateBuild(createBuild(parts), { today: FIXTURE_TODAY });
  r.by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  return r;
}
function expect(check, status, { label, reason, message, basis } = {}) {
  assert.equal(check.status, status, `${check.id}: expected ${status}, got ${check.status} — ${check.message}`);
  if (label) assert.equal(check.label, label, check.id);
  if (reason) assert.equal(check.reasonKind, reason, check.id);
  if (message) assert.match(check.message, message, check.id);
  if (basis !== undefined) assert.equal(check.basis, basis, check.id);
}
const AM4 = { cpu: "cpu-am4-a", motherboard: "board-am4-gb", memory: "ram-ddr4-2x16" };

// ── 1 CPU socket ───────────────────────────────────────────────────────────
test("rule 1: matching and mismatched sockets", () => {
  expect(run({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb") }).by["cpu-socket"], "compatible", { label: "Compatible", basis: "manufacturer" });
  const r = run({ cpu: P("cpu-am5-a"), motherboard: P("board-am4-gb") });
  expect(r.by["cpu-socket"], "incompatible", { reason: "conflict", message: /socket AM5 but the motherboard has socket AM4/ });
  expect(r.by["board-cpu-support"], "not-checked", { reason: "not-applicable" });
  expect(r.by["bios-requirement"], "not-checked", { reason: "not-applicable" });
  expect(run({ cpu: U("cpu", { cores: 8 }), motherboard: P("board-am4-gb") }).by["cpu-socket"], "needs-verification", { reason: "data-missing", message: /Socket \(your processor\) is unknown/ });
  expect(run({ cpu: P("cpu-am4-a") }).by["cpu-socket"], "not-checked", { reason: "input-missing", message: /Add the motherboard/ });
});

// ── 2 CPU support list ─────────────────────────────────────────────────────
test("rule 2: support list listed, unlisted, unknown list, visitor-entered parts", () => {
  const listed = run({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb") }).by["board-cpu-support"];
  expect(listed, "compatible", { basis: "manufacturer" });
  assert.equal(listed.evidence[0].source.type, "cpu-support-list");
  expect(run({ cpu: P("cpu-am4-apu"), motherboard: P("board-am4-itx") }).by["board-cpu-support"], "needs-verification", { message: /isn't on our copy/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-nolist") }).by["board-cpu-support"], "needs-verification", { reason: "data-missing" });
  expect(run({ cpu: U("cpu", { socket: "AM4" }), motherboard: P("board-am4-gb") }).by["board-cpu-support"], "needs-verification", { reason: "setup-dependent" });
  expect(run({ cpu: P("cpu-am4-a"), motherboard: U("motherboard", { socket: "AM4" }) }).by["board-cpu-support"], "needs-verification", { reason: "setup-dependent" });
});

test("rule 2: an out-of-date copy of the support list is flagged", () => {
  const r = evaluateBuild(createBuild({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi") }), { today: "2027-06-01" });
  assert.ok(r.checks.find((c) => c.id === "board-cpu-support").notes.some((n) => /due for re-checking/.test(n)));
});

// ── 3 BIOS ─────────────────────────────────────────────────────────────────
test("rule 3: BIOS supported from first release, meets minimum, below minimum, not given", () => {
  expect(run({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb") }).by["bios-requirement"], "compatible", { message: /first BIOS release/ });
  expect(run({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb"), installedBios: "F62" }).by["bios-requirement"], "compatible", { label: "Compatible · based on your entries", basis: "mixed" });
  const below = run({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb"), installedBios: "F51" });
  expect(below.by["bios-requirement"], "incompatible", { label: "Incompatible · BIOS update required", reason: "update-required", message: /needs BIOS F60 or later, and yours is F51. The combination may work after updating/ });
  assert.match(below.by["bios-requirement"].action, /can't update its BIOS without a working CPU/);
  expect(run({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-itx"), installedBios: "3.30" }).by["bios-requirement"], "incompatible", { reason: "update-required" });
  assert.match(run({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-itx"), installedBios: "3.30" }).by["bios-requirement"].action, /BIOS Flashback/);
  const notGiven = run({ cpu: P("cpu-am4-new"), motherboard: P("board-am4-gb") }).by["bios-requirement"];
  expect(notGiven, "needs-verification", { reason: "setup-dependent", message: /needs BIOS F60 or later/ });
  assert.match(notGiven.action, /e\.g\. F31/);
});

test("rule 3: ambiguous BIOS versions are never guessed", () => {
  const cases = [
    ["cpu-am4-new", "board-am4-gb", "1813"],          // ASUS-style number on a GIGABYTE board
    ["cpu-am4-new", "board-am4-itx", "L3.51"],        // ASRock beta
    ["cpu-am5-a", "board-am5-msi", "7Z99v1C"],        // MSI different series
    ["cpu-am5-a", "board-am5-msi", "7C91vAC"],        // MSI other board
    ["cpu-am5-a", "board-am5-msi", "7Z99vAC1"]        // MSI beta
  ];
  for (const [cpu, mb, bios] of cases)
    expect(run({ cpu: P(cpu), motherboard: P(mb), installedBios: bios }).by["bios-requirement"], "needs-verification", { reason: "ambiguous", message: /Can't reliably compare/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), installedBios: "7Z99vAC" }).by["bios-requirement"], "compatible");
  expect(run({ cpu: P("cpu-am5-unknowns"), motherboard: P("board-am5-msi"), installedBios: "7Z99vAC" }).by["bios-requirement"], "needs-verification", { reason: "data-missing", message: /doesn't state a minimum/ });
});

// ── 4–6 Memory ─────────────────────────────────────────────────────────────
test("rule 4: DDR generation", () => {
  expect(run({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb"), memory: P("ram-ddr4-2x16") }).by["memory-generation"], "compatible");
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: P("ram-ddr4-2x16") }).by["memory-generation"], "incompatible", { message: /DDR4 but .* takes DDR5/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: U("memory", { totalGB: 32 }) }).by["memory-generation"], "needs-verification");
  expect(run({ motherboard: P("board-am5-msi"), memory: P("ram-ddr5-2x16") }).by["memory-generation"], "not-checked", { reason: "input-missing" });
});

test("rule 5: module type and ECC (misleading: right DDR generation, wrong module type)", () => {
  const am5 = { cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi") };
  const r = run({ ...am5, memory: P("ram-ddr5-sodimm") });
  expect(r.by["memory-generation"], "compatible");
  expect(r.by["memory-module-type"], "incompatible", { message: /SO-DIMM/ });
  expect(run({ ...am5, memory: P("ram-ddr5-ecc") }).by["memory-module-type"], "compatible");
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-nolist"), memory: P("ram-ddr5-ecc") }).by["memory-module-type"], "needs-verification", { message: /ECC support is unknown/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-asus"), memory: P("ram-ddr5-ecc") }).by["memory-module-type"], "needs-verification");
});

test("rule 6: slots, total capacity and per-slot capacity", () => {
  expect(run({ ...map(AM4), memory: P("ram-ddr4-4x32") }).by["memory-slots-capacity"], "compatible");
  expect(run({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-itx"), memory: P("ram-ddr4-4x32") }).by["memory-slots-capacity"], "incompatible", { message: /4 modules but the board has 2 slots.*128 GB total exceeds the board's 64 GB maximum/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: P("ram-ddr5-2x64") }).by["memory-slots-capacity"], "incompatible", { message: /64 GB modules; the board supports up to 48 GB per slot/ });
  expect(run({ ...map(AM4), memory: [P("ram-ddr4-2x16"), P("ram-ddr4-4x32")] }).by["memory-slots-capacity"], "incompatible", { message: /6 modules/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-nolist"), memory: P("ram-ddr5-2x16") }).by["memory-slots-capacity"], "compatible");
  expect(run({ ...map(AM4), memory: U("memory", { type: "DDR4", moduleCount: 2 }) }).by["memory-slots-capacity"], "needs-verification", { message: /Capacity per module/ });
});

test("rule 7 (informational): faster-than-official memory is never Incompatible", () => {
  const r = run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: P("ram-ddr5-2x16") });
  expect(r.by["memory-speed"], "needs-verification", { label: "Needs Verification · notice", reason: "advisory", message: /isn't guaranteed.*QVL/ });
  assert.equal(r.by["memory-speed"].critical, false);
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), memory: P("ram-ddr5-ecc") }).by["memory-speed"], "compatible");
});

// ── 8 Display output ───────────────────────────────────────────────────────
test("rule 8: no graphics card needs integrated graphics", () => {
  expect(run({ cpu: P("cpu-am4-a"), gpu: noGpu() }).by["display-output"], "incompatible", { message: /no integrated graphics/ });
  expect(run({ cpu: P("cpu-am4-apu"), gpu: noGpu() }).by["display-output"], "compatible");
  expect(run({ cpu: U("cpu", { socket: "AM4" }), gpu: noGpu() }).by["display-output"], "needs-verification");
  expect(run({ cpu: P("cpu-am4-a"), gpu: P("gpu-short-8pin") }).by["display-output"], "compatible", { basis: "manufacturer" });
  expect(run({ cpu: P("cpu-am4-a") }).by["display-output"], "not-checked", { reason: "input-missing" });
});

// ── 9–12, 16 Physical fit ──────────────────────────────────────────────────
test("rule 9: graphics card length", () => {
  const ok = run({ gpu: P("gpu-short-8pin"), case: U("case", userCase) }).by["gpu-length"];
  expect(ok, "compatible", { label: "Compatible · based on your entries", basis: "mixed" });
  expect(run({ gpu: P("gpu-long-12v"), case: U("case", userCase) }).by["gpu-length"], "incompatible", { label: "Incompatible · based on your entries", message: /10 mm too long/ });
  const tight = run({ gpu: P("gpu-long-12v"), case: U("case", { ...userCase, maxGpuLengthMm: 340 }) }).by["gpu-length"];
  expect(tight, "compatible", { message: /0 mm to spare/ });
  assert.ok(tight.notes.some((n) => /Only 0 mm to spare/.test(n)));
  expect(run({ gpu: P("gpu-long-12v"), case: U("case", { supportedFormFactors: ["ATX"] }) }).by["gpu-length"], "needs-verification", { reason: "data-missing" });
  expect(run({ gpu: noGpu(), case: U("case", userCase) }).by["gpu-length"], "not-checked", { reason: "not-applicable" });
  expect(run({ gpu: P("gpu-long-12v") }).by["gpu-length"], "not-checked", { reason: "input-missing" });
});

test("rule 10: thickness in mm, in slots, mixed units and missing limit", () => {
  expect(run({ gpu: P("gpu-long-12v"), case: U("case", userCase) }).by["gpu-thickness"], "compatible");
  expect(run({ gpu: P("gpu-long-12v"), case: U("case", { maxGpuThicknessMm: 60 }) }).by["gpu-thickness"], "incompatible");
  expect(run({ gpu: P("gpu-12v-unknown-box"), case: U("case", { maxGpuSlots: 3 }) }).by["gpu-thickness"], "compatible");
  expect(run({ gpu: P("gpu-long-12v"), case: U("case", { maxGpuSlots: 3 }) }).by["gpu-thickness"], "incompatible", { message: /3.5 slots/ });
  expect(run({ gpu: P("gpu-12v-unknown-box"), case: U("case", { maxGpuThicknessMm: 60 }) }).by["gpu-thickness"], "needs-verification", { reason: "ambiguous" });
  expect(run({ gpu: P("gpu-long-12v"), case: U("case", { maxGpuLengthMm: 400 }) }).by["gpu-thickness"], "needs-verification", { reason: "data-missing" });
});

test("rule 11: motherboard size", () => {
  expect(run({ motherboard: P("board-am4-gb"), case: U("case", userCase) }).by["board-form-factor"], "compatible", { basis: "mixed" });
  expect(run({ motherboard: P("board-am4-gb"), case: U("case", { supportedFormFactors: ["Mini-ITX"] }) }).by["board-form-factor"], "incompatible", { message: /ATX; the case supports Mini-ITX/ });
  expect(run({ motherboard: P("board-am4-gb"), case: U("case", { maxGpuLengthMm: 300 }) }).by["board-form-factor"], "needs-verification");
});

test("rule 12: CPU cooler socket, height and boxed cooler", () => {
  expect(run({ cpu: P("cpu-am5-a"), cooler: U("cooler", userCooler), case: U("case", userCase) }).by["cpu-cooler"], "compatible", { label: "Compatible · based on your entries" });
  expect(run({ cpu: P("cpu-am5-a"), cooler: U("cooler", { sockets: ["AM4"], heightMm: 150 }), case: U("case", userCase) }).by["cpu-cooler"], "incompatible", { message: /supports AM4 but the processor uses AM5/ });
  expect(run({ cpu: P("cpu-am5-a"), cooler: U("cooler", { sockets: ["AM5"], heightMm: 170 }), case: U("case", userCase) }).by["cpu-cooler"], "incompatible", { message: /170 mm tall; the case allows 165 mm/ });
  expect(run({ cpu: P("cpu-am5-a"), cooler: U("cooler", userCooler) }).by["cpu-cooler"], "needs-verification", { message: /case wasn't entered/ });
  // Misleading: choosing the boxed cooler for a processor sold without one
  expect(run({ cpu: P("cpu-am5-a"), cooler: U("cooler", { boxed: true }) }).by["cpu-cooler"], "incompatible", { message: /doesn't include a cooler/ });
  expect(run({ cpu: P("cpu-am4-a"), cooler: U("cooler", { boxed: true }), case: U("case", userCase) }).by["cpu-cooler"], "needs-verification", { message: /boxed cooler's height isn't recorded/ });
  expect(run({ cpu: P("cpu-am4-a"), cooler: U("cooler", { boxed: true }) }).by["cpu-cooler"], "compatible");
  expect(run({ cpu: P("cpu-am4-a"), cooler: U("cooler", { heightMm: 150 }), case: U("case", userCase) }).by["cpu-cooler"], "needs-verification", { message: /Supported sockets/ });
});

test("rule 16: PSU size", () => {
  expect(run({ psu: P("psu-850-native"), case: U("case", userCase) }).by["psu-form-factor"], "compatible");
  expect(run({ psu: P("psu-sfx-600"), case: U("case", userCase) }).by["psu-form-factor"], "needs-verification", { message: /bracket/ });
  expect(run({ psu: P("psu-850-native"), case: U("case", { psuFormFactors: ["SFX"] }) }).by["psu-form-factor"], "incompatible");
});

// ── 13–15 Power ────────────────────────────────────────────────────────────
test("rule 13: manufacturer guidance — recommended vs stated minimum", () => {
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-850-native") }).by["psu-wattage"], "compatible", { basis: "manufacturer" });
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-650-legacy") }).by["psu-wattage"], "needs-verification", { message: /200 W below the card maker's recommended 850 W.*recommendation/ });
  expect(run({ gpu: P("gpu-12v-unknown-box"), psu: P("psu-650-legacy") }).by["psu-wattage"], "incompatible", { message: /below the 750 W the card maker states as the minimum/ });
  expect(run({ gpu: P("gpu-12v-unknown-box"), psu: P("psu-850-native") }).by["psu-wattage"], "compatible");
});

test("rule 13: without a manufacturer figure there is no estimate and no conclusion", () => {
  for (const psu of ["psu-650-legacy", "psu-1000-450cable", "psu-sfx-600"]) {
    const c = run({ cpu: P("cpu-am4-a"), gpu: P("gpu-no-guidance"), psu: P(psu) }).by["psu-wattage"];
    expect(c, "needs-verification", { reason: "data-missing", message: /doesn't estimate total system power/ });
    assert.ok(c.notes.some((n) => /aren't added up/.test(n)), "reference figures must be labeled as not summed");
    assert.ok(!/\d+ W total|estimated/i.test(c.message), "no total or estimate in the message");
  }
  expect(run({ cpu: P("cpu-am4-apu"), gpu: noGpu(), psu: P("psu-650-legacy") }).by["psu-wattage"], "needs-verification");
  expect(run({ gpu: U("gpu", { gpuChip: "Visitor card", boardPowerW: 300 }), psu: P("psu-850-native") }).by["psu-wattage"], "needs-verification", { message: /No power supply figure from the card maker is recorded for your graphics card/ });
  expect(run({ gpu: P("gpu-long-12v"), psu: U("psu", { formFactor: "ATX" }) }).by["psu-wattage"], "needs-verification", { message: /Wattage/ });
});

test("rule 13 (D1): a GPU chip vendor's reference figure is informational only", () => {
  // Even a power supply far above the reference figure is not confirmed by it.
  for (const psu of ["psu-650-legacy", "psu-1000-450cable"]) {
    const c = run({ gpu: P("gpu-separate-cables"), psu: P(psu) }).by["psu-wattage"];
    expect(c, "needs-verification", { reason: "data-missing" });
    assert.ok(c.evidence.some((e) => e.field === "chipVendorPsuReference"), "reference figure shown as evidence");
    assert.ok(c.notes.some((n) => /reference design.*isn't used to confirm/.test(n)));
  }
});

test("rule 14: graphics card power connectors", () => {
  expect(run({ gpu: P("gpu-short-8pin"), psu: P("psu-650-legacy") }).by["gpu-power-connectors"], "compatible");
  expect(run({ gpu: P("gpu-slot-powered"), psu: P("psu-650-legacy") }).by["gpu-power-connectors"], "compatible", { message: /needs no power cable/ });
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-850-native") }).by["gpu-power-connectors"], "compatible", { message: /native 12V-2x6|provides/ });
  // Included adapter (card maker) needs 3 free 8-pin cables
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-750-official-cable") }).by["gpu-power-connectors"], "compatible", { message: /included adapter/ });
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-650-legacy") }).by["gpu-power-connectors"], "incompatible", { message: /adapter needs 3 PCIe connectors in addition to the card's other inputs; 2 available/ });
  // Official PSU cable (sold separately), no adapter known
  expect(run({ gpu: P("gpu-12v-unknown-box"), psu: P("psu-750-official-cable") }).by["gpu-power-connectors"], "compatible", { message: /power supply maker's Synthetic 12V-2x6 modular cable \(600 W, sold separately\)/ });
  // Unknown box contents and no native/official solution → incompatible, with a note that box contents could change it
  const unknownBox = run({ gpu: P("gpu-12v-unknown-box"), psu: P("psu-650-legacy") }).by["gpu-power-connectors"];
  expect(unknownBox, "incompatible");
  assert.ok(unknownBox.notes.some((n) => /box contents aren't recorded/.test(n)));
  // Misleading: 1000 W unit but its 12V-2x6 cable is rated below the card's documented requirement
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-1000-450cable") }).by["gpu-power-connectors"], "incompatible", { message: /requires a 12V-2x6 cable rated 600 W; the power supply's cable is rated 450 W/ });
  // Requirement unknown + 450 W cable → ambiguous
  expect(run({ gpu: P("gpu-12v-unknown-box"), psu: P("psu-1000-450cable") }).by["gpu-power-connectors"], "needs-verification", { reason: "ambiguous" });
  expect(run({ gpu: P("gpu-no-guidance"), psu: U("psu", { wattage: 750, pcieConnectors: 1, pcieCableRuns: [{ connectorsPerCable: 1, count: 1 }] }) }).by["gpu-power-connectors"], "incompatible", { label: "Incompatible · based on your entries" });
  expect(run({ gpu: P("gpu-long-12v"), psu: P("psu-unknown-connectors") }).by["gpu-power-connectors"], "needs-verification", { reason: "data-missing" });
  // Modular PSUs: cables from other models are never counted.
  assert.ok(run({ gpu: P("gpu-short-8pin"), psu: P("psu-850-native") }).by["gpu-power-connectors"].notes.some((n) => /other models or makers aren't interchangeable/.test(n)));
});

test("rule 14 (D3): physical connectors vs independent cable runs", () => {
  const C = (gpu, psu) => run({ gpu: P(gpu), psu: typeof psu === "string" ? P(psu) : psu }).by["gpu-power-connectors"];
  // Two separate cables for two inputs.
  expect(C("gpu-no-guidance", "psu-650-legacy"), "compatible", { message: /provides/ });
  // One daisy-chained cable, explicitly supported by the PSU maker → allowed, with a note.
  const pig = C("gpu-no-guidance", "psu-sfx-600");
  expect(pig, "compatible");
  assert.ok(pig.notes.some((n) => /daisy-chained PCIe cable, which the power supply maker explicitly allows/.test(n)));
  assert.ok(pig.evidence.some((e) => e.field === "pcieDaisyChain"));
  // Four connectors on two daisy-chained cables, documentation silent → can't be confirmed.
  expect(C("gpu-no-guidance", "psu-daisy-silent"), "compatible", { message: /provides/ }); // 2 inputs, 2 separate cables
  const silent = C("gpu-long-12v", "psu-daisy-silent"); // adapter needs 3 inputs, only 2 cables
  expect(silent, "needs-verification", { reason: "ambiguous", message: /only 2 separate cables.*Neither maker's documentation confirms/ });
  // The card maker requires separate cables and the PSU has only one cable → incompatible.
  expect(C("gpu-separate-cables", "psu-sfx-600"), "incompatible", { message: /card maker requires separate PCIe cables/ });
  expect(C("gpu-separate-cables", "psu-850-native"), "compatible");
  // Enough physical connectors but the cable layout is unknown → Needs Verification, never compatible.
  const unknownRuns = U("psu", { wattage: 750, pcieConnectors: 2 });
  expect(C("gpu-no-guidance", unknownRuns), "needs-verification", { reason: "ambiguous", message: /split across cables isn't recorded/ });
  expect(C("gpu-short-8pin", unknownRuns), "compatible"); // a single input needs a single cable
  // A native 12V-2x6 cable without a documented rating never confirms compatibility.
  const unratedCable = U("psu", { wattage: 1000, cable12v2x6: [{ count: 1 }] });
  expect(C("gpu-long-12v", unratedCable), "needs-verification", { reason: "ambiguous", message: /rating isn't documented.*requires a cable rated 600 W/ });
  expect(C("gpu-12v-unknown-box", unratedCable), "needs-verification", { reason: "ambiguous" });
  // A daisy-chain cable never counts as two independent cables.
  const oneCable = U("psu", { wattage: 750, pcieConnectors: 2, pcieCableRuns: [{ connectorsPerCable: 2, count: 1 }] });
  expect(C("gpu-no-guidance", oneCable), "needs-verification", { reason: "ambiguous" });
  expect(C("gpu-separate-cables", oneCable), "incompatible");
});

test("rule 15: CPU power connectors", () => {
  expect(run({ motherboard: P("board-am5-msi"), psu: P("psu-850-native") }).by["cpu-power-connectors"], "compatible");
  // D2: documented required → incompatible; documented optional → compatible; unclear → Needs Verification.
  expect(run({ motherboard: P("board-am5-msi"), psu: P("psu-650-legacy") }).by["cpu-power-connectors"], "incompatible", { message: /states they must all be connected/ });
  expect(run({ motherboard: P("board-am5-nolist"), psu: P("psu-650-legacy") }).by["cpu-power-connectors"], "needs-verification", { reason: "ambiguous", message: /doesn't make clear/ });
  expect(run({ motherboard: P("board-am5-nolist"), psu: P("psu-850-native") }).by["cpu-power-connectors"], "compatible");
  expect(run({ motherboard: P("board-am4-gb"), psu: U("psu", { epsConnectors: 0 }) }).by["cpu-power-connectors"], "incompatible", { message: /has none/ });
  expect(run({ motherboard: U("motherboard", { cpuPowerConnectors: { eps8: 1, eps4: 1 } }), psu: P("psu-650-legacy") }).by["cpu-power-connectors"], "needs-verification", { reason: "ambiguous" });
  expect(run({ motherboard: P("board-am5-asus"), psu: P("psu-650-legacy") }).by["cpu-power-connectors"], "compatible", { message: /optional/ });
  expect(run({ motherboard: P("board-am5-msi"), psu: P("psu-750-official-cable") }).by["cpu-power-connectors"], "compatible", { message: /Synthetic EPS cable/ });
  expect(run({ motherboard: P("board-am5-msi"), psu: P("psu-unknown-connectors") }).by["cpu-power-connectors"], "needs-verification");
});

// ── 17 PCIe ────────────────────────────────────────────────────────────────
test("rule 17 (informational): PCIe link never Incompatible", () => {
  const narrow = run({ cpu: P("cpu-am4-apu"), motherboard: P("board-am4-gb"), gpu: P("gpu-short-8pin") }).by["pcie-link"];
  expect(narrow, "needs-verification", { reason: "advisory", message: /PCIe 3.0 x8/ });
  expect(run({ cpu: P("cpu-am5-a"), motherboard: P("board-am5-msi"), gpu: P("gpu-long-12v") }).by["pcie-link"], "compatible", { message: /PCIe 5.0 x16/ });
  expect(run({ cpu: P("cpu-am4-a"), motherboard: P("board-am4-gb"), gpu: P("gpu-long-12v") }).by["pcie-link"], "compatible", { message: /backward compatible/ });
});

// ── Provenance ─────────────────────────────────────────────────────────────
test("visitor entries can't pose as manufacturer data", () => {
  const forged = userPart("gpu", { gpuChip: "Anything", lengthMm: { v: 250, src: "s1" }, psuGuidance: { v: { watts: 500, kind: "minimum-required", wording: "x", appliesTo: "this-model" }, src: "s1" } });
  assert.equal(forged.fields.lengthMm.basis, "user");
  assert.equal(forged.fields.lengthMm.source, null);
  const r = run({ gpu: forged, case: U("case", userCase), psu: P("psu-850-native") });
  expect(r.by["gpu-length"], "compatible", { label: "Compatible · based on your entries", basis: "user" });
  expect(r.by["psu-wattage"], "compatible", { label: "Compatible · based on your entries" });
  for (const c of r.checks) for (const e of c.evidence) if (e.basis === "user") assert.equal(e.source, null);
});

function map(sel) { return Object.fromEntries(Object.entries(sel).map(([k, v]) => [k, P(v)])); }
