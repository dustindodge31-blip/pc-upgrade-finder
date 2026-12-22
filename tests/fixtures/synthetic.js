// SYNTHETIC TEST FIXTURES. These are invented parts for automated tests only.
// They are NOT real products, are marked synthetic: true, use the reserved example.invalid
// domain, and are rejected by the catalog validator and the release check if they ever
// appear in public/data. They live only under tests/, which is never published.

import { SPEC_FIELDS } from "../../public/assets/js/finder/schema.js";

export const FIXTURE_TODAY = "2026-12-21";
const VERIFIED_ON = "2026-11-01";

/** Build a complete, schema-valid synthetic entry. Unspecified fields are null (unknown). */
export function syn(kind, slug, specs, extra = {}) {
  const fields = SPEC_FIELDS[kind];
  const out = {};
  const unknown = [];
  for (const name of Object.keys(fields)) {
    if (specs[name] === undefined || specs[name] === null) { out[name] = null; unknown.push("specs." + name); }
    else out[name] = { v: specs[name], src: "s1" };
  }
  for (const k of Object.keys(specs)) if (!(k in fields)) throw new Error(`fixture ${slug}: unknown field ${k}`);
  const sources = [{ id: "s1", type: "manufacturer-spec", publisher: "Synthetic Test Co.", title: `Synthetic spec sheet for ${slug}`, url: `https://example.invalid/specs/${slug}`, accessed: VERIFIED_ON }];
  const entry = {
    id: `synthetic-${slug}`,
    kind,
    manufacturer: "Synthetic Test Co.",
    model: `Test ${kind} ${slug}`,
    partNumbers: [],
    revision: null,
    series: null,
    specs: out,
    sources,
    verification: {
      verifiedOn: VERIFIED_ON,
      method: "Synthetic fixture for automated tests",
      status: unknown.length ? "partial" : "verified",
      unknownFields: unknown,
      reverifyWindowMonths: 12,
      flags: [],
      notes: "Not a real product."
    },
    synthetic: true
  };
  if (kind === "motherboard") {
    entry.cpuSupport = extra.cpuSupport === null ? null : {
      src: "s2",
      listCheckedOn: VERIFIED_ON,
      entries: (extra.cpuSupport || []).map(([cpu, minBios]) => ({ cpuId: `synthetic-${cpu}`, minBios, notes: null }))
    };
    if (extra.cpuSupport !== null) sources.push({ id: "s2", type: "cpu-support-list", publisher: "Synthetic Test Co.", title: `Synthetic CPU support list for ${slug}`, url: `https://example.invalid/support/${slug}`, accessed: VERIFIED_ON });
    entry.verification.reverifyWindowMonths = specs.stillReceivingBiosUpdates === false ? 12 : 6;
  }
  return entry;
}

// ── Processors ─────────────────────────────────────────────────────────────
export const cpus = [
  syn("cpu", "cpu-am4-a", { socket: "AM4", memoryTypes: ["DDR4"], officialMemorySpeedMTs: 3200, cores: 6, threads: 12, baseClockGHz: 3.5, boostClockGHz: 4.4, l3CacheMB: 32, defaultTdpW: 65, integratedGraphics: false, pcieGeneration: "4.0", boxedCooler: "Synthetic Stock Cooler", launchDate: "2022-04" }),
  syn("cpu", "cpu-am4-apu", { socket: "AM4", memoryTypes: ["DDR4"], officialMemorySpeedMTs: 3200, cores: 6, threads: 12, baseClockGHz: 3.9, boostClockGHz: 4.4, defaultTdpW: 65, integratedGraphics: true, pcieGeneration: "3.0", boxedCooler: "Synthetic Stock Cooler" }),
  syn("cpu", "cpu-am4-new", { socket: "AM4", memoryTypes: ["DDR4"], officialMemorySpeedMTs: 3200, cores: 8, threads: 16, defaultTdpW: 105, integratedGraphics: false, pcieGeneration: "4.0", boxedCooler: "none" }),
  syn("cpu", "cpu-am5-a", { socket: "AM5", memoryTypes: ["DDR5"], officialMemorySpeedMTs: 5200, cores: 8, threads: 16, baseClockGHz: 4.2, boostClockGHz: 5.0, defaultTdpW: 120, integratedGraphics: true, pcieGeneration: "5.0", boxedCooler: "none" }),
  syn("cpu", "cpu-am5-unknowns", { socket: "AM5" })
];

// ── Motherboards ───────────────────────────────────────────────────────────
export const boards = [
  syn("motherboard", "board-am4-gb", {
    socket: "AM4", chipset: "SYN-450", formFactor: "ATX", memoryType: "DDR4", memoryModuleType: "UDIMM", memorySlots: 4, maxMemoryGB: 128, maxMemoryPerSlotGB: 32,
    eccSupport: "non-ecc-only", cpuPowerConnectors: { eps8: 1, eps4: 0 }, secondaryCpuPower: "not-applicable", primaryPcieSlot: { gen: "3.0", lanes: 16 }, biosFlashback: false, biosVendorScheme: "gigabyte", stillReceivingBiosUpdates: false
  }, { cpuSupport: [["cpu-am4-a", "initial"], ["cpu-am4-new", "F60"], ["cpu-am4-apu", "F40"]] }),
  syn("motherboard", "board-am4-itx", {
    socket: "AM4", chipset: "SYN-550", formFactor: "Mini-ITX", memoryType: "DDR4", memoryModuleType: "UDIMM", memorySlots: 2, maxMemoryGB: 64, maxMemoryPerSlotGB: 32,
    eccSupport: "ecc-unbuffered", cpuPowerConnectors: { eps8: 1, eps4: 0 }, secondaryCpuPower: "not-applicable", primaryPcieSlot: { gen: "4.0", lanes: 16 }, biosFlashback: true, biosVendorScheme: "asrock", stillReceivingBiosUpdates: false
  }, { cpuSupport: [["cpu-am4-a", "initial"], ["cpu-am4-new", "3.40"]] }),
  syn("motherboard", "board-am5-msi", {
    socket: "AM5", chipset: "SYN-650", formFactor: "ATX", memoryType: "DDR5", memoryModuleType: "UDIMM", memorySlots: 4, maxMemoryGB: 192, maxMemoryPerSlotGB: 48,
    eccSupport: "ecc-unbuffered", cpuPowerConnectors: { eps8: 2, eps4: 0 }, secondaryCpuPower: "required", primaryPcieSlot: { gen: "5.0", lanes: 16 }, biosFlashback: true, biosVendorScheme: "msi", biosBoardCode: "7Z99", stillReceivingBiosUpdates: true
  }, { cpuSupport: [["cpu-am5-a", "7Z99vAB"], ["cpu-am5-unknowns", null]] }),
  syn("motherboard", "board-am5-asus", {
    socket: "AM5", chipset: "SYN-620", formFactor: "Micro-ATX", memoryType: "DDR5", memoryModuleType: "UDIMM", memorySlots: 2, maxMemoryGB: 96, maxMemoryPerSlotGB: 48,
    cpuPowerConnectors: { eps8: 1, eps4: 1 }, secondaryCpuPower: "optional", primaryPcieSlot: { gen: "4.0", lanes: 16 }, biosFlashback: false, biosVendorScheme: "asus", stillReceivingBiosUpdates: true
  }, { cpuSupport: [["cpu-am5-a", "1813"]] }),
  syn("motherboard", "board-am5-nolist", {
    socket: "AM5", formFactor: "ATX", memoryType: "DDR5", memoryModuleType: "UDIMM", memorySlots: 4, maxMemoryGB: 192, cpuPowerConnectors: { eps8: 1, eps4: 1 }, biosVendorScheme: "gigabyte", stillReceivingBiosUpdates: true
  }, { cpuSupport: null })
];

// ── Graphics cards ─────────────────────────────────────────────────────────
export const gpus = [
  syn("gpu", "gpu-short-8pin", { gpuChip: "Synthetic GX 100", memoryGB: 8, lengthMm: 200, thicknessMm: 40, slotWidth: 2, powerConnectors: [{ type: "8-pin PCIe", count: 1 }], includedAdapters: [], boardPowerW: 160,
    psuGuidance: { watts: 550, kind: "recommended", wording: "Recommended PSU: 550 W", appliesTo: "this-model" }, pcieInterface: { gen: "4.0", lanes: 8 }, coolerDesign: "dual-fan", fanCount: 2 }),
  syn("gpu", "gpu-long-12v", { gpuChip: "Synthetic GX 900", memoryGB: 16, lengthMm: 340, thicknessMm: 70, slotWidth: 3.5, powerConnectors: [{ type: "12V-2x6", count: 1 }], required12v2x6RatingW: 600,
    includedAdapters: [{ from: "8-pin PCIe", fromCount: 3, to: "12V-2x6", connectorsDocumented: true }], boardPowerW: 320, psuGuidance: { watts: 850, kind: "recommended", wording: "Recommended system power: 850 W", appliesTo: "this-model" },
    pcieInterface: { gen: "5.0", lanes: 16 } }),
  syn("gpu", "gpu-12v-unknown-box", { gpuChip: "Synthetic GX 700", lengthMm: 300, slotWidth: 2.5, powerConnectors: [{ type: "12V-2x6", count: 1 }], boardPowerW: 250,
    psuGuidance: { watts: 750, kind: "minimum-required", wording: "Minimum power supply: 750 W", appliesTo: "this-model" }, pcieInterface: { gen: "4.0", lanes: 16 } }),
  syn("gpu", "gpu-no-guidance", { gpuChip: "Synthetic GX 500", lengthMm: 267, thicknessMm: 50, slotWidth: 2.5, powerConnectors: [{ type: "8-pin PCIe", count: 2 }], includedAdapters: [], boardPowerW: 220, pcieInterface: { gen: "4.0", lanes: 16 } }),
  syn("gpu", "gpu-separate-cables", { gpuChip: "Synthetic GX 600", lengthMm: 280, slotWidth: 2.5, powerConnectors: [{ type: "8-pin PCIe", count: 2 }], includedAdapters: [], boardPowerW: 260,
    pcieCableGuidance: { position: "separate-cables-required", wording: "Use two separate PCIe power cables." }, chipVendorPsuReference: { watts: 700, wording: "Reference design: 700 W system power" }, pcieInterface: { gen: "4.0", lanes: 16 } }),
  syn("gpu", "gpu-slot-powered", { gpuChip: "Synthetic GX 50", lengthMm: 170, slotWidth: 2, thicknessMm: 38, powerConnectors: [], includedAdapters: [], boardPowerW: 70, pcieInterface: { gen: "4.0", lanes: 8 } })
];

// ── Memory kits ────────────────────────────────────────────────────────────
export const memory = [
  syn("memory", "ram-ddr4-2x16", { type: "DDR4", moduleType: "UDIMM", ecc: false, moduleCount: 2, capacityPerModuleGB: 16, totalGB: 32, ratedSpeedMTs: 3600, profiles: ["XMP 2.0"], jedecSpeedMTs: 2133, heightMm: 44 }),
  syn("memory", "ram-ddr4-4x32", { type: "DDR4", moduleType: "UDIMM", ecc: false, moduleCount: 4, capacityPerModuleGB: 32, totalGB: 128, ratedSpeedMTs: 3200, profiles: ["XMP 2.0"], jedecSpeedMTs: 2400 }),
  syn("memory", "ram-ddr5-2x16", { type: "DDR5", moduleType: "UDIMM", ecc: false, moduleCount: 2, capacityPerModuleGB: 16, totalGB: 32, ratedSpeedMTs: 6000, profiles: ["EXPO", "XMP 3.0"], jedecSpeedMTs: 4800 }),
  syn("memory", "ram-ddr5-2x64", { type: "DDR5", moduleType: "UDIMM", ecc: false, moduleCount: 2, capacityPerModuleGB: 64, totalGB: 128, ratedSpeedMTs: 5200, profiles: [], jedecSpeedMTs: 5200 }),
  syn("memory", "ram-ddr5-sodimm", { type: "DDR5", moduleType: "SO-DIMM", ecc: false, moduleCount: 2, capacityPerModuleGB: 16, totalGB: 32, ratedSpeedMTs: 5600, profiles: [], jedecSpeedMTs: 5600 }),
  syn("memory", "ram-ddr5-ecc", { type: "DDR5", moduleType: "UDIMM", ecc: true, moduleCount: 2, capacityPerModuleGB: 32, totalGB: 64, ratedSpeedMTs: 4800, profiles: [], jedecSpeedMTs: 4800 })
];

// ── Power supplies ─────────────────────────────────────────────────────────
export const psus = [
  syn("psu", "psu-650-legacy", { wattage: 650, formFactor: "ATX", atxVersion: "2.x", epsConnectors: 1, pcieConnectors: 2, pcieCableRuns: [{ connectorsPerCable: 1, count: 2 }], cable12v2x6: [], officialCables: [], modular: "semi", lengthMm: 140 }),
  syn("psu", "psu-850-native", { wattage: 850, formFactor: "ATX", atxVersion: "3.1", epsConnectors: 2, pcieConnectors: 4, pcieCableRuns: [{ connectorsPerCable: 1, count: 4 }], cable12v2x6: [{ count: 1, ratedW: 600 }], officialCables: [], modular: "full", lengthMm: 150 }),
  syn("psu", "psu-1000-450cable", { wattage: 1000, formFactor: "ATX", atxVersion: "3.0", epsConnectors: 2, pcieConnectors: 2, pcieCableRuns: [{ connectorsPerCable: 1, count: 2 }], cable12v2x6: [{ count: 1, ratedW: 450 }], officialCables: [], modular: "full" }),
  syn("psu", "psu-750-official-cable", { wattage: 750, formFactor: "ATX", atxVersion: "2.x", epsConnectors: 1, pcieConnectors: 3, pcieCableRuns: [{ connectorsPerCable: 1, count: 3 }], cable12v2x6: [],
    officialCables: [{ provides: "12V-2x6", ratedW: 600, availability: "sold-separately", name: "Synthetic 12V-2x6 modular cable" }, { provides: "8-pin EPS", availability: "included", name: "Synthetic EPS cable" }], modular: "full" }),
  // One daisy-chained PCIe cable (two connectors), documented as supported by its maker.
  syn("psu", "psu-sfx-600", { wattage: 600, formFactor: "SFX", atxVersion: "3.0", epsConnectors: 1, pcieConnectors: 2, pcieCableRuns: [{ connectorsPerCable: 2, count: 1 }],
    pcieDaisyChain: { position: "supported", wording: "The dual-connector PCIe cable may power one graphics card." }, cable12v2x6: [], officialCables: [], modular: "full", lengthMm: 100 }),
  // One daisy-chained PCIe cable; the maker's documentation says nothing about using it for one card.
  syn("psu", "psu-daisy-silent", { wattage: 750, formFactor: "ATX", atxVersion: "3.1", epsConnectors: 2, pcieConnectors: 4, pcieCableRuns: [{ connectorsPerCable: 2, count: 2 }], cable12v2x6: [], officialCables: [], modular: "none" }),
  syn("psu", "psu-unknown-connectors", { wattage: 700, formFactor: "ATX" })
];

export const syntheticCatalog = {
  meta: { schemaVersion: 1, catalogVersion: "test", manufacturerDomains: {} },
  cpu: cpus, motherboard: boards, gpu: gpus, memory, psu: psus
};

/** Look up a fixture by short slug, e.g. f("cpu-am4-a"). */
const all = [...cpus, ...boards, ...gpus, ...memory, ...psus];
export function f(slug) {
  const e = all.find((x) => x.id === "synthetic-" + slug);
  if (!e) throw new Error("No fixture " + slug);
  return e;
}

/** Typical visitor-entered case and cooler specs. */
export const userCase = { maxGpuLengthMm: 330, maxGpuThicknessMm: 75, supportedFormFactors: ["ATX", "Micro-ATX", "Mini-ITX"], maxCpuCoolerHeightMm: 165, psuFormFactors: ["ATX"] };
export const userCooler = { heightMm: 155, sockets: ["AM4", "AM5"] };
