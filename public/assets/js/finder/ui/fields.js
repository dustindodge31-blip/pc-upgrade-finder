// PC Upgrade Finder: manual entry ("my part isn't listed") field definitions and parsing.
// Pure module (no DOM): the page renders these definitions, and collect() turns the raw form
// values into the plain specification values that model.userPart() accepts. Every value
// produced here is visitor-entered; the engine labels results that depend on it.

import { SPEC_FIELDS } from "../schema.js";

const opts = (list) => list.map((x) => (Array.isArray(x) ? x : [x, x]));
const SOCKETS = opts(["AM4", "AM5"]);
const DDR = opts(["DDR4", "DDR5"]);
const BOARD_SIZES = opts([["ATX", "ATX"], ["Micro-ATX", "Micro-ATX (mATX)"], ["Mini-ITX", "Mini-ITX"], ["E-ATX", "E-ATX"]]);
const PSU_SIZES = opts([["ATX", "ATX"], ["SFX", "SFX"], ["SFX-L", "SFX-L"]]);
const PCIE_GEN = opts([["3.0", "PCIe 3.0"], ["4.0", "PCIe 4.0"], ["5.0", "PCIe 5.0"]]);
const LANES = opts([["16", "x16"], ["8", "x8"], ["4", "x4"], ["1", "x1"]]);
const RATINGS = opts([["150", "150 W"], ["300", "300 W"], ["450", "450 W"], ["600", "600 W"]]);

const num = (key, extra = {}) => ({ key, type: "number", ...extra });
const sel = (key, options, extra = {}) => ({ key, type: "select", options, ...extra });
const checks = (key, options) => ({ key, type: "checks", options });
const tri = (key) => ({ key, type: "select", options: [["yes", "Yes"], ["no", "No"]], tri: true });
const text = (key, extra = {}) => ({ key, type: "text", ...extra });

/**
 * Field definitions per kind. Each field:
 *   name       the spec field it produces (SPEC_FIELDS[kind][name])
 *   label      what the visitor sees; hint: help text
 *   essential  shown first; the rest sit under "More details"
 *   controls   one or more inputs (key, type, options); combine() builds the value from them
 */
export const MANUAL_FIELDS = {
  cpu: [
    { name: "socket", essential: true, label: "Socket", hint: "Printed on the processor's box and on the maker's product page.", controls: [sel("socket", SOCKETS)] },
    { name: "memoryTypes", essential: true, label: "Memory it supports", controls: [checks("memoryTypes", DDR)] },
    { name: "integratedGraphics", essential: true, label: "Has built-in graphics", hint: "Only matters if you don't use a graphics card.", controls: [tri("integratedGraphics")] },
    { name: "officialMemorySpeedMTs", label: "Official maximum memory speed (MT/s)", controls: [num("officialMemorySpeedMTs", { step: 100 })] },
    { name: "pcieGeneration", label: "PCIe version", controls: [sel("pcieGeneration", PCIE_GEN)] },
    { name: "boxedCooler", label: "Cooler in the box", controls: [sel("boxedCooler", [["AMD boxed", "Comes with a cooler"], ["none", "No cooler included"]])] },
    { name: "defaultTdpW", label: "Default TDP (W)", controls: [num("defaultTdpW")] }
  ],
  motherboard: [
    { name: "socket", essential: true, label: "CPU socket", controls: [sel("socket", SOCKETS)] },
    { name: "memoryType", essential: true, label: "Memory type", controls: [sel("memoryType", DDR)] },
    { name: "formFactor", essential: true, label: "Size (form factor)", controls: [sel("formFactor", BOARD_SIZES)] },
    { name: "memorySlots", essential: true, label: "Memory slots", controls: [num("memorySlots")] },
    { name: "maxMemoryGB", essential: true, label: "Maximum memory (GB)", controls: [num("maxMemoryGB")] },
    { name: "biosVendorScheme", label: "Board maker (for the BIOS version format)", controls: [sel("biosVendorScheme", [["asus", "ASUS"], ["msi", "MSI"], ["gigabyte", "GIGABYTE"], ["asrock", "ASRock"]])] },
    { name: "biosFlashback", label: "Can update its BIOS without a CPU installed", hint: "Called BIOS Flashback, Flash BIOS Button or Q-Flash Plus, depending on the maker.", controls: [tri("biosFlashback")] },
    {
      name: "cpuPowerConnectors", label: "CPU power connectors on the board", hint: "Near the top-left corner of the board, labelled EATX12V, CPU_PWR or ATX12V.",
      controls: [num("eps8", { label: "8-pin", min: 0, max: 4 }), num("eps4", { label: "4-pin", min: 0, max: 4 })],
      combine: ([a, b]) => (a === undefined && b === undefined ? undefined : { eps8: a ?? 0, eps4: b ?? 0 })
    },
    { name: "secondaryCpuPower", label: "The second CPU power connector is…", hint: "Check the motherboard manual's power section.", controls: [sel("secondaryCpuPower", [["optional", "Optional (one cable is enough)"], ["required", "Required (connect every one)"]])] },
    {
      name: "primaryPcieSlot", label: "Main graphics card slot",
      controls: [sel("slotGen", PCIE_GEN, { label: "Version" }), sel("slotLanes", LANES, { label: "Lanes" })],
      combine: pcieLink
    },
    { name: "maxMemoryPerSlotGB", label: "Maximum per memory slot (GB)", controls: [num("maxMemoryPerSlotGB")] },
    { name: "eccSupport", label: "ECC memory", controls: [sel("eccSupport", [["non-ecc-only", "Non-ECC only"], ["ecc-unbuffered", "ECC and non-ECC"]])] }
  ],
  memory: [
    { name: "type", essential: true, label: "Memory type", controls: [sel("type", DDR)] },
    { name: "moduleCount", essential: true, label: "Modules (sticks) in the kit", controls: [num("moduleCount")] },
    { name: "capacityPerModuleGB", essential: true, label: "Capacity of each module (GB)", controls: [num("capacityPerModuleGB")] },
    { name: "ratedSpeedMTs", essential: true, label: "Rated speed (MT/s)", hint: "The number after DDR4- or DDR5-, e.g. 6000.", controls: [num("ratedSpeedMTs", { step: 100 })] },
    { name: "moduleType", label: "Module type", controls: [sel("moduleType", [["UDIMM", "Desktop (UDIMM)"], ["SO-DIMM", "Laptop (SO-DIMM)"], ["RDIMM", "Server (RDIMM)"], ["LRDIMM", "Server (LRDIMM)"]])] },
    { name: "ecc", label: "ECC memory", controls: [tri("ecc")] },
    { name: "profiles", label: "Overclocking profiles", controls: [checks("profiles", opts(["XMP 2.0", "XMP 3.0", "EXPO"]))] },
    { name: "heightMm", label: "Module height (mm)", controls: [num("heightMm", { step: 0.1 })] }
  ],
  gpu: [
    { name: "lengthMm", essential: true, label: "Length (mm)", hint: "From the card maker's specifications.", controls: [num("lengthMm", { step: 0.1 })] },
    { name: "slotWidth", essential: true, label: "Thickness in slots", hint: "For example 2, 2.5 or 3.", controls: [num("slotWidth", { step: 0.05 })] },
    {
      name: "powerConnectors", essential: true, label: "Power connectors on the card", hint: "Enter 0 for each if the card has no power connector.",
      controls: [num("p8", { label: "8-pin PCIe", min: 0, max: 4 }), num("p6", { label: "6-pin PCIe", min: 0, max: 4 }), num("p12", { label: "12V-2x6 (16-pin)", min: 0, max: 4 })],
      combine: ([p8, p6, p12]) => {
        if ([p8, p6, p12].every((x) => x === undefined)) return undefined;
        return [["8-pin PCIe", p8], ["6-pin PCIe", p6], ["12V-2x6", p12]].filter(([, n]) => n).map(([type, count]) => ({ type, count }));
      }
    },
    {
      name: "psuGuidance", essential: true, label: "Power supply the card maker recommends (W)",
      controls: [num("psuWatts", { label: "Watts", min: 200, max: 2000 }), sel("psuKind", [["recommended", "Recommended"], ["minimum-required", "Stated minimum"]], { label: "The maker calls it", noBlank: true })],
      combine: ([watts, kind]) => (watts === undefined ? undefined : { watts, kind: kind || "recommended", wording: "Entered by you", appliesTo: "this-model" })
    },
    { name: "thicknessMm", label: "Thickness (mm)", controls: [num("thicknessMm", { step: 0.1 })] },
    {
      name: "includedAdapters", label: "Power adapter in the box", hint: "Only an adapter that comes with the card counts.",
      controls: [sel("adapter", [["none", "None"], ["2", "2× 8-pin to 12V-2x6"], ["3", "3× 8-pin to 12V-2x6"], ["4", "4× 8-pin to 12V-2x6"]])],
      combine: ([a]) => (a === undefined ? undefined : a === "none" ? [] : [{ from: "8-pin PCIe", fromCount: Number(a), to: "12V-2x6" }])
    },
    { name: "required12v2x6RatingW", label: "12V-2x6 cable rating the card requires", controls: [sel("required12v2x6RatingW", RATINGS, { numeric: true })] },
    { name: "boardPowerW", label: "Board power (W)", controls: [num("boardPowerW")] },
    { name: "pcieInterface", label: "PCIe interface", controls: [sel("ifGen", PCIE_GEN, { label: "Version" }), sel("ifLanes", LANES, { label: "Lanes" })], combine: pcieLink },
    { name: "gpuChip", label: "Graphics chip", hint: "For example Radeon RX 7800 XT.", controls: [text("gpuChip")] }
  ],
  psu: [
    { name: "wattage", essential: true, label: "Wattage (W)", controls: [num("wattage", { step: 50 })] },
    { name: "formFactor", essential: true, label: "Size (form factor)", controls: [sel("formFactor", PSU_SIZES)] },
    { name: "epsConnectors", essential: true, label: "CPU power connectors (EPS, 4+4 or 8-pin)", controls: [num("epsConnectors")] },
    { name: "pcieConnectors", essential: true, label: "PCIe power connectors (6+2 or 8-pin)", hint: "Count every connector, including the second plug on a daisy-chained cable.", controls: [num("pcieConnectors")] },
    {
      name: "cable12v2x6", essential: true, label: "Native 12V-2x6 / 12VHPWR (16-pin) cables",
      controls: [num("h12Count", { label: "Cables", min: 0, max: 4 }), sel("h12Rating", RATINGS, { label: "Rated for", numeric: true })],
      combine: ([count, rated]) => {
        if (count === undefined && rated === undefined) return undefined;
        if (count === undefined) return { error: "Enter how many 12V-2x6 cables the power supply has (0 if none).", key: "h12Count" };
        if (count === 0) return [];
        return [rated === undefined ? { count } : { count, ratedW: rated }];
      }
    },
    {
      name: "pcieCableRuns", label: "Connectors on each PCIe cable", hint: "A cable with two plugs on it is daisy-chained.",
      controls: [sel("perCable", [["1", "One per cable"], ["2", "Two per cable (daisy-chained)"], ["3", "Three per cable"]])],
      combine: ([per], raw, parsed) => {
        if (per === undefined) return undefined;
        const n = parsed.pcieConnectors;
        if (n === undefined) return { error: "Enter the number of PCIe power connectors first.", key: "perCable" };
        const p = Number(per);
        if (n === 0) return [];
        if (n % p) return { error: `${n} connectors can't be split evenly into cables with ${p} each.`, key: "perCable" };
        return [{ connectorsPerCable: p, count: n / p }];
      }
    },
    { name: "modular", label: "Modular cables", controls: [sel("modular", [["full", "Fully modular"], ["semi", "Semi-modular"], ["none", "Not modular"]])] },
    { name: "atxVersion", label: "ATX version", controls: [sel("atxVersion", opts(["2.x", "3.0", "3.1"]))] }
  ],
  case: [
    { name: "maxGpuLengthMm", essential: true, label: "Maximum graphics card length (mm)", hint: "With the front fans or radiator you use.", controls: [num("maxGpuLengthMm")] },
    { name: "maxGpuSlots", essential: true, label: "Expansion slots for the graphics card", hint: "How many slot covers the card can take up.", controls: [num("maxGpuSlots", { step: 0.5 })] },
    { name: "supportedFormFactors", essential: true, label: "Motherboard sizes the case fits", controls: [checks("supportedFormFactors", BOARD_SIZES)] },
    { name: "maxCpuCoolerHeightMm", essential: true, label: "Maximum CPU cooler height (mm)", controls: [num("maxCpuCoolerHeightMm")] },
    { name: "psuFormFactors", essential: true, label: "Power supply sizes the case fits", controls: [checks("psuFormFactors", PSU_SIZES)] },
    { name: "maxGpuThicknessMm", label: "Maximum graphics card thickness (mm)", controls: [num("maxGpuThicknessMm")] }
  ],
  cooler: [
    { name: "heightMm", essential: true, label: "Cooler height (mm)", controls: [num("heightMm")] },
    { name: "sockets", essential: true, label: "Sockets the cooler supports", controls: [checks("sockets", SOCKETS)] }
  ]
};

function pcieLink([gen, lanes]) {
  if (gen === undefined && lanes === undefined) return undefined;
  if (gen === undefined) return { error: "Choose the PCIe version too.", key: 0 };
  if (lanes === undefined) return { error: "Choose the number of lanes too.", key: 1 };
  return { gen, lanes: Number(lanes) };
}

/** Allowed range of a number field, read from the schema ("integer 1–8" → { min: 1, max: 8, integer: true }). */
export function rangeOf(kind, name) {
  const def = SPEC_FIELDS[kind] && SPEC_FIELDS[kind][name];
  const m = def && /^(integer|number) (\d+(?:\.\d+)?)–(\d+(?:\.\d+)?)$/.exec(def.type.doc);
  return m ? { min: Number(m[2]), max: Number(m[3]), integer: m[1] === "integer" } : null;
}

const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");

function parseControl(c, raw) {
  if (c.type === "checks") {
    const list = Array.isArray(raw) ? raw.filter(Boolean) : [];
    return list.length ? { value: list } : {};
  }
  const s = typeof raw === "string" ? raw.trim() : raw == null ? "" : String(raw);
  if (s === "") return {};
  if (c.type === "number") {
    const n = Number(s);
    if (!Number.isFinite(n)) return { error: "Enter a number." };
    if (c.min !== undefined && n < c.min) return { error: `Enter a number from ${c.min} to ${c.max}.` };
    if (c.max !== undefined && n > c.max) return { error: `Enter a number from ${c.min} to ${c.max}.` };
    if ((c.min !== undefined || c.max !== undefined) && !Number.isInteger(n)) return { error: "Enter a whole number." };
    return { value: n };
  }
  if (c.tri) return { value: s === "yes" };
  if (c.numeric) return { value: Number(s) };
  return { value: s };
}

/**
 * Raw form values → { specs, errors }.
 *   raw: { controlKey: string | string[] } as read from the form
 *   specs: spec values for userPart(kind, specs) (unknown fields left out)
 *   errors: [{ key, field, message }] for values that can't be used; those fields are left out
 */
export function collect(kind, raw = {}) {
  const defs = MANUAL_FIELDS[kind];
  if (!defs) throw new Error(`collect: unknown kind ${kind}`);
  const specs = {}, errors = [], parsed = {};
  for (const f of defs) {
    const vals = [];
    let failed = false;
    for (const c of f.controls) {
      const r = parseControl(c, raw[c.key]);
      if (r.error) { errors.push({ key: c.key, field: f.name, message: r.error }); failed = true; }
      vals.push(r.value);
    }
    if (failed) continue;
    let value = f.combine ? f.combine(vals, raw, parsed) : vals[0];
    if (value && value.error) {
      const key = typeof value.key === "number" ? f.controls[value.key].key : value.key || f.controls[0].key;
      errors.push({ key, field: f.name, message: value.error });
      continue;
    }
    if (value === undefined) continue;
    const problem = SPEC_FIELDS[kind][f.name].type.check(value);
    if (problem) {
      const range = rangeOf(kind, f.name);
      errors.push({ key: f.controls[0].key, field: f.name, message: range ? `Enter ${range.integer ? "a whole number" : "a number"} from ${range.min} to ${range.max}.` : sentence(problem) });
      continue;
    }
    specs[f.name] = value;
    parsed[f.name] = value;
  }
  // Derived from the visitor's own entries (still visitor-entered data).
  if (kind === "memory" && specs.moduleCount !== undefined && specs.capacityPerModuleGB !== undefined) {
    const total = specs.moduleCount * specs.capacityPerModuleGB;
    if (!SPEC_FIELDS.memory.totalGB.type.check(total)) specs.totalGB = total;
  }
  return { specs, errors };
}

/** The cooler form: mode "boxed" | "separate" | "" plus the separate cooler's fields. */
export function collectCooler(mode, raw = {}) {
  if (mode === "boxed") return { specs: { boxed: true }, errors: [] };
  if (mode !== "separate") return { specs: null, errors: [] };
  const r = collect("cooler", raw);
  return { specs: { boxed: false, ...r.specs }, errors: r.errors };
}

/** True when a raw form has any value entered. */
export function hasAnyValue(raw = {}) {
  return Object.values(raw).some((v) => (Array.isArray(v) ? v.some(Boolean) : v != null && String(v).trim() !== ""));
}
