// PC Upgrade Finder: hardware data schema and catalog validation.
// Pure module: no DOM, no network. Runs in browsers and in Node tests.
//
// Every spec value is stored as { v: value, src: sourceId } or null (unknown).
// Catalog values cite a manufacturer source; visitor-entered values carry src "user".

import { parseBios } from "./bios.js";

export const SCHEMA_VERSION = 1;
export const KINDS = ["cpu", "motherboard", "gpu", "memory", "psu"];
export const USER_ONLY_KINDS = ["case", "cooler"];
export const SOURCE_TYPES = ["manufacturer-spec", "cpu-support-list", "manual-pdf", "datasheet"];
export const REVERIFY_MONTHS = { standard: 12, biosSupport: 6 };
export const MIN_BIOS_ISSUES = ["unclear-value", "conflicting-rows"];
const CPU_SUPPORT_ENTRY_KEYS = ["cpuId", "minBios", "notes", "listedAs", "minBiosIssue"];

// ---------------------------------------------------------------------------
// Value types
// ---------------------------------------------------------------------------
const isInt = (v) => Number.isInteger(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

export const T = {
  enum: (values) => ({ doc: values.map((x) => JSON.stringify(x)).join(" | "),
    check: (v) => (values.includes(v) ? null : `must be one of ${values.join(", ")}`) }),
  int: (min = 0, max = 1e6) => ({ doc: `integer ${min}–${max}`,
    check: (v) => (isInt(v) && v >= min && v <= max ? null : `must be an integer from ${min} to ${max}`) }),
  num: (min = 0, max = 1e6) => ({ doc: `number ${min}–${max}`,
    check: (v) => (isNum(v) && v >= min && v <= max ? null : `must be a number from ${min} to ${max}`) }),
  bool: () => ({ doc: "true | false", check: (v) => (typeof v === "boolean" ? null : "must be true or false") }),
  str: (max = 200) => ({ doc: "text", check: (v) => (typeof v === "string" && v.trim() && v.length <= max ? null : "must be non-empty text") }),
  month: () => ({ doc: "YYYY-MM", check: (v) => (typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? null : "must be YYYY-MM") }),
  list: (item, { min = 0 } = {}) => ({ doc: `list of (${item.doc})`,
    check: (v) => {
      if (!Array.isArray(v)) return "must be a list";
      if (v.length < min) return `must have at least ${min} item(s)`;
      for (let i = 0; i < v.length; i++) { const e = item.check(v[i]); if (e) return `item ${i + 1} ${e}`; }
      if (new Set(v.map((x) => JSON.stringify(x))).size !== v.length) return "must not repeat items";
      return null;
    } }),
  obj: (shape, { optional = [] } = {}) => ({ doc: "{ " + Object.entries(shape).map(([k, t]) => `${k}${optional.includes(k) ? "?" : ""}: ${t.doc}`).join(", ") + " }",
    check: (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return "must be an object";
      for (const k of Object.keys(v)) if (!(k in shape)) return `has unknown key "${k}"`;
      for (const [k, t] of Object.entries(shape)) {
        if (!(k in v)) { if (optional.includes(k)) continue; return `is missing "${k}"`; }
        const e = t.check(v[k]); if (e) return `"${k}" ${e}`;
      }
      return null;
    } })
};

const SOCKETS = ["AM4", "AM5"];
const DDR = ["DDR4", "DDR5"];
const BOARD_FORM_FACTORS = ["E-ATX", "ATX", "Micro-ATX", "Mini-ITX"];
const PSU_FORM_FACTORS = ["ATX", "SFX", "SFX-L"];
const PCIE_GENS = ["3.0", "4.0", "5.0"];
const GPU_CONNECTORS = ["6-pin PCIe", "8-pin PCIe", "12V-2x6"];
const FINISHES = ["black", "white", "silver", "other"];
const pcieLink = T.obj({ gen: T.enum(PCIE_GENS), lanes: T.enum([1, 4, 8, 16]) });

// ---------------------------------------------------------------------------
// Spec fields per kind. identity: true = must be known (non-null) for an entry.
// ---------------------------------------------------------------------------
export const SPEC_FIELDS = {
  cpu: {
    socket: { type: T.enum(SOCKETS), label: "Socket", identity: true },
    memoryTypes: { type: T.list(T.enum(DDR), { min: 1 }), label: "Supported memory types" },
    officialMemorySpeedMTs: { type: T.int(1600, 12000), label: "Official max memory speed (MT/s)" },
    cores: { type: T.int(1, 256), label: "Cores" },
    threads: { type: T.int(1, 512), label: "Threads" },
    baseClockGHz: { type: T.num(0.5, 8), label: "Base clock (GHz)" },
    boostClockGHz: { type: T.num(0.5, 8), label: "Max boost clock (GHz)" },
    l3CacheMB: { type: T.int(1, 1024), label: "L3 cache (MB)" },
    defaultTdpW: { type: T.int(10, 500), label: "Default TDP (W)" },
    integratedGraphics: { type: T.bool(), label: "Integrated graphics" },
    pcieGeneration: { type: T.enum(PCIE_GENS), label: "CPU PCIe generation" },
    boxedCooler: { type: T.str(120), label: "Boxed cooler (model, or \"none\")" },
    launchDate: { type: T.month(), label: "Launch date" }
  },
  motherboard: {
    socket: { type: T.enum(SOCKETS), label: "Socket", identity: true },
    chipset: { type: T.str(40), label: "Chipset" },
    formFactor: { type: T.enum(BOARD_FORM_FACTORS), label: "Form factor" },
    memoryType: { type: T.enum(DDR), label: "Memory type" },
    memoryModuleType: { type: T.enum(["UDIMM"]), label: "Memory module type" },
    memorySlots: { type: T.int(1, 8), label: "Memory slots" },
    maxMemoryGB: { type: T.int(4, 1024), label: "Maximum memory (GB)" },
    maxMemoryPerSlotGB: { type: T.int(1, 256), label: "Maximum per slot (GB)" },
    eccSupport: { type: T.enum(["non-ecc-only", "ecc-unbuffered"]), label: "ECC support" },
    cpuPowerConnectors: { type: T.obj({ eps8: T.int(0, 4), eps4: T.int(0, 4) }), label: "CPU power connectors" },
    // D2: what the board maker documents about the second CPU power connector.
    // null = the documentation is unclear or silent (the check returns Needs Verification).
    secondaryCpuPower: { type: T.enum(["optional", "required", "not-applicable"]), label: "Second CPU power connector (per board maker)" },
    primaryPcieSlot: { type: pcieLink, label: "Primary graphics slot" },
    biosFlashback: { type: T.bool(), label: "BIOS update without CPU (Flashback)" },
    biosVendorScheme: { type: T.enum(["asus", "msi", "gigabyte", "asrock"]), label: "BIOS version format" },
    biosBoardCode: { type: T.str(20), label: "BIOS board code" },
    stillReceivingBiosUpdates: { type: T.bool(), label: "Still receiving BIOS updates" }
  },
  gpu: {
    gpuChip: { type: T.str(80), label: "GPU", identity: true },
    memoryGB: { type: T.int(1, 128), label: "Video memory (GB)" },
    memoryType: { type: T.str(20), label: "Video memory type" },
    lengthMm: { type: T.num(50, 500), label: "Length (mm)" },
    heightMm: { type: T.num(30, 250), label: "Height (mm)" },
    thicknessMm: { type: T.num(10, 120), label: "Thickness (mm)" },
    slotWidth: { type: T.num(1, 5), label: "Slot width" },
    powerConnectors: { type: T.list(T.obj({ type: T.enum(GPU_CONNECTORS), count: T.int(1, 4) })), label: "Power connectors" },
    // makerWording: the adapter exactly as the card maker lists it (e.g. ASUS "Adapter Cable (1 to 2)").
    // connectorsDocumented: true only when the maker states the adapter's plug types (e.g. NVIDIA "3x PCIe 8-pin
    // cables (adapter in box)"). Anything else (false or missing) means the plugs are inferred, so results that rely on
    // the adapter return Needs Verification (catalog 0.1.3, publication review issue 6).
    includedAdapters: { type: T.list(T.obj({ from: T.enum(["8-pin PCIe"]), fromCount: T.int(1, 4), to: T.enum(["12V-2x6"]), makerWording: T.str(200), connectorsDocumented: T.bool() }, { optional: ["makerWording", "connectorsDocumented"] })), label: "Included power adapters" },
    required12v2x6RatingW: { type: T.enum([150, 300, 450, 600]), label: "Required 12V-2x6 cable rating (W)" },
    boardPowerW: { type: T.int(10, 1000), label: "Board power (W)" },
    psuGuidance: {
      type: T.obj({ watts: T.int(200, 2000), kind: T.enum(["recommended", "minimum-required"]), wording: T.str(300), appliesTo: T.enum(["this-model"]) }),
      label: "Manufacturer PSU guidance"
    },
    // D3: the card maker's documented position on powering several PCIe inputs from one daisy-chained cable.
    pcieCableGuidance: { type: T.obj({ position: T.enum(["separate-cables-required", "daisy-chain-allowed"]), wording: T.str(300) }), label: "PCIe cable guidance (per card maker)" },
    // D1: the GPU chip vendor's reference-design figure. Informational only; never establishes compatibility.
    chipVendorPsuReference: { type: T.obj({ watts: T.int(200, 2000), wording: T.str(300) }), label: "GPU chip vendor's reference PSU figure (informational)" },
    pcieInterface: { type: pcieLink, label: "PCIe interface" },
    coolerDesign: { type: T.str(60), label: "Cooler design" },
    fanCount: { type: T.int(0, 4), label: "Fans" }
  },
  memory: {
    type: { type: T.enum(DDR), label: "Memory type", identity: true },
    moduleType: { type: T.enum(["UDIMM", "SO-DIMM", "RDIMM", "LRDIMM"]), label: "Module type" },
    ecc: { type: T.bool(), label: "ECC" },
    moduleCount: { type: T.int(1, 8), label: "Modules in kit" },
    capacityPerModuleGB: { type: T.int(1, 256), label: "Capacity per module (GB)" },
    totalGB: { type: T.int(1, 1024), label: "Kit capacity (GB)" },
    ratedSpeedMTs: { type: T.int(1600, 12000), label: "Rated speed (MT/s)" },
    profiles: { type: T.list(T.enum(["XMP 2.0", "XMP 3.0", "EXPO"])), label: "Overclocking profiles" },
    jedecSpeedMTs: { type: T.int(1600, 12000), label: "JEDEC default speed (MT/s)" },
    timings: { type: T.str(40), label: "Timings" },
    voltage: { type: T.num(1, 2), label: "Voltage (V)" },
    heightMm: { type: T.num(20, 80), label: "Module height (mm)" }
  },
  psu: {
    wattage: { type: T.int(200, 3000), label: "Wattage (W)" },
    formFactor: { type: T.enum(PSU_FORM_FACTORS), label: "Form factor" },
    atxVersion: { type: T.enum(["2.x", "3.0", "3.1"]), label: "ATX version" },
    // Physical CPU (EPS 8-pin / 4+4-pin) connectors.
    epsConnectors: { type: T.int(0, 6), label: "CPU (EPS) connectors" },
    // D3: physical PCIe 8-pin (6+2) connectors and the independent cable runs carrying them, recorded separately.
    pcieConnectors: { type: T.int(0, 16), label: "PCIe 8-pin (6+2) connectors" },
    pcieCableRuns: { type: T.list(T.obj({ connectorsPerCable: T.int(1, 3), count: T.int(1, 16) }), { min: 0 }), label: "PCIe cable runs (connectors per cable × cables)" },
    pcieDaisyChain: { type: T.obj({ position: T.enum(["supported", "separate-cables-recommended"]), wording: T.str(300) }), label: "Daisy-chained PCIe cable guidance (per PSU maker)" },
    // ratedW is left out when the maker doesn't document the cable's rating; such a cable never confirms compatibility.
    cable12v2x6: { type: T.list(T.obj({ count: T.int(1, 4), ratedW: T.enum([150, 300, 450, 600]) }, { optional: ["ratedW"] })), label: "Native 12V-2x6 / 12VHPWR cables" },
    officialCables: {
      type: T.list(T.obj({ provides: T.enum(["12V-2x6", "8-pin EPS"]), ratedW: T.enum([150, 300, 450, 600]), availability: T.enum(["included", "sold-separately"]), name: T.str(120) }, { optional: ["ratedW"] })),
      label: "Official additional cables"
    },
    modular: { type: T.enum(["full", "semi", "none"]), label: "Modular" },
    lengthMm: { type: T.num(80, 250), label: "Length (mm)" },
    efficiencyRating: { type: T.str(40), label: "Efficiency rating (informational)" }
  },
  // Visitor-entered only in Phase 2
  case: {
    maxGpuLengthMm: { type: T.num(100, 600), label: "Maximum graphics card length (mm)" },
    maxGpuThicknessMm: { type: T.num(10, 150), label: "Maximum graphics card thickness (mm)" },
    maxGpuSlots: { type: T.num(1, 8), label: "Expansion slots available for the graphics card" },
    supportedFormFactors: { type: T.list(T.enum(BOARD_FORM_FACTORS), { min: 1 }), label: "Supported motherboard sizes" },
    maxCpuCoolerHeightMm: { type: T.num(20, 250), label: "Maximum CPU cooler height (mm)" },
    psuFormFactors: { type: T.list(T.enum(PSU_FORM_FACTORS), { min: 1 }), label: "Supported PSU sizes" }
  },
  cooler: {
    boxed: { type: T.bool(), label: "Using the CPU's boxed cooler" },
    heightMm: { type: T.num(20, 250), label: "Cooler height (mm)" },
    sockets: { type: T.list(T.enum(SOCKETS), { min: 1 }), label: "Supported sockets" }
  }
};

export const APPEARANCE_FIELDS = {
  finish: { type: T.list(T.enum(FINISHES), { min: 1 }), label: "Finish" },
  rgb: { type: T.bool(), label: "RGB lighting" }
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export function isIsoDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
/** Fields whose documented conflicts the engine handles (see validateEntry and rules/core.js). */
export const DOCUMENT_CONFLICT_FIELDS = { motherboard: ["maxMemoryGB"] };

/**
 * The date by which an entry's manufacturer data must be re-checked: its re-verification period and,
 * for a board still receiving BIOS updates, its CPU support list period, whichever comes first.
 * On or after this date the engine stops treating the entry's data as conclusive.
 */
export function reverifyDueOn(entry) {
  const v = entry && entry.verification;
  if (!v || !isIsoDate(v.verifiedOn)) return null;
  const dates = [addMonths(v.verifiedOn, v.reverifyWindowMonths || REVERIFY_MONTHS.standard)];
  const cs = entry.cpuSupport;
  const maintained = entry.specs && entry.specs.stillReceivingBiosUpdates && entry.specs.stillReceivingBiosUpdates.v;
  if (entry.kind === "motherboard" && cs && isIsoDate(cs.listCheckedOn) && maintained !== false) dates.push(addMonths(cs.listCheckedOn, REVERIFY_MONTHS.biosSupport));
  return dates.sort()[0];
}

export function addMonths(iso, months) {
  const d = new Date(iso + "T00:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
export function todayIso() { return new Date().toISOString().slice(0, 10); }

function hostMatches(host, domains) {
  return domains.some((d) => host === d || host.endsWith("." + d));
}

const SYNTHETIC_MARK = /synthetic|example\.(invalid|com|org|net)|test fixture/i;

// ---------------------------------------------------------------------------
// Validation of one catalog entry. Returns { errors: [], warnings: [] }.
// options: { today, manufacturerDomains, allowSynthetic }
// ---------------------------------------------------------------------------
export function validateEntry(entry, options = {}) {
  const errors = [];
  const warnings = [];
  const today = options.today || todayIso();
  const domains = options.manufacturerDomains || {};
  const where = (entry && entry.id) || "(entry without id)";
  const err = (m) => errors.push(`${where}: ${m}`);
  const warn = (m) => warnings.push(`${where}: ${m}`);

  if (!entry || typeof entry !== "object") { err("is not an object"); return { errors, warnings }; }

  // Synthetic data must never appear in the real catalog.
  const isSynthetic = entry.synthetic === true || SYNTHETIC_MARK.test(JSON.stringify([entry.id, entry.manufacturer, entry.model, (entry.sources || []).map((s) => s && s.url)]));
  if (isSynthetic && !options.allowSynthetic) err("looks like synthetic/test data; synthetic fixtures are not allowed in the catalog");
  if (options.allowSynthetic && entry.synthetic !== true) err("fixtures must be marked synthetic: true");

  // Envelope
  if (typeof entry.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.id)) err("id must be a lowercase slug");
  if (!KINDS.includes(entry.kind)) { err(`kind must be one of ${KINDS.join(", ")}`); return { errors, warnings }; }
  for (const k of ["manufacturer", "model"]) if (typeof entry[k] !== "string" || !entry[k].trim()) err(`${k} is required`);
  if (typeof entry.model === "string" && typeof entry.manufacturer === "string" && entry.model.toLowerCase().startsWith(entry.manufacturer.toLowerCase() + " "))
    warn(`model "${entry.model}" repeats the manufacturer name; parts are labelled "<manufacturer> <model>"`);
  if (!Array.isArray(entry.partNumbers) || entry.partNumbers.some((p) => typeof p !== "string" || !p.trim())) err("partNumbers must be a list of text (may be empty)");
  for (const k of ["revision", "series"]) if (entry[k] !== null && (typeof entry[k] !== "string" || !entry[k].trim())) err(`${k} must be text or null`);
  const allowedKeys = ["id", "kind", "manufacturer", "model", "partNumbers", "revision", "series", "specs", "appearance", "sources", "verification", "cpuSupport", "documentConflicts", "synthetic"];
  for (const k of Object.keys(entry)) if (!allowedKeys.includes(k)) err(`unknown property "${k}"`);

  // Sources
  const sourceIds = new Set();
  const usedSources = new Set();
  if (!Array.isArray(entry.sources) || entry.sources.length === 0) err("at least one source is required");
  for (const s of entry.sources || []) {
    const sid = s && s.id;
    if (!sid || typeof sid !== "string") { err("a source has no id"); continue; }
    if (sourceIds.has(sid)) err(`duplicate source id ${sid}`);
    sourceIds.add(sid);
    if (!SOURCE_TYPES.includes(s.type)) err(`source ${sid}: type must be one of ${SOURCE_TYPES.join(", ")}`);
    for (const k of ["publisher", "title"]) if (typeof s[k] !== "string" || !s[k].trim()) err(`source ${sid}: ${k} is required`);
    if (!isIsoDate(s.accessed)) err(`source ${sid}: accessed must be a real YYYY-MM-DD date`);
    else if (s.accessed > today) err(`source ${sid}: accessed date ${s.accessed} is in the future`);
    let url = null;
    try { url = new URL(s.url); } catch { err(`source ${sid}: url is not a valid URL`); }
    if (url) {
      if (url.protocol !== "https:") err(`source ${sid}: url must use https`);
      const allowed = domains[s.publisher];
      if (!options.allowSynthetic) {
        if (!allowed) err(`source ${sid}: publisher "${s.publisher}" has no approved manufacturer domain list in meta.json`);
        else if (!hostMatches(url.hostname, allowed)) err(`source ${sid}: ${url.hostname} is not an approved domain for ${s.publisher} (${allowed.join(", ")})`);
      }
    }
    const extra = Object.keys(s).filter((k) => !["id", "type", "publisher", "title", "url", "accessed"].includes(k));
    if (extra.length) err(`source ${sid}: unknown keys ${extra.join(", ")}`);
  }

  // Specs
  const fields = SPEC_FIELDS[entry.kind];
  const specs = entry.specs || {};
  if (!entry.specs || typeof entry.specs !== "object") err("specs object is required");
  const nullFields = [];
  for (const [name, def] of Object.entries(fields)) {
    if (!(name in specs)) { err(`specs.${name} is missing (use null when unknown)`); continue; }
    const cell = specs[name];
    if (cell === null) {
      nullFields.push("specs." + name);
      if (def.identity) err(`specs.${name} is required for identification and cannot be unknown`);
      continue;
    }
    if (typeof cell !== "object" || !("v" in cell) || !("src" in cell) || Object.keys(cell).length !== 2) { err(`specs.${name} must be { v, src } or null`); continue; }
    const typeErr = def.type.check(cell.v);
    if (typeErr) err(`specs.${name} ${typeErr}`);
    if (!sourceIds.has(cell.src)) err(`specs.${name} cites unknown source "${cell.src}"`);
    else usedSources.add(cell.src);
  }
  for (const name of Object.keys(specs)) if (!(name in fields)) err(`specs.${name} is not a known field for ${entry.kind}`);

  // Appearance (optional object, same cell format)
  if (entry.appearance !== undefined) {
    if (!entry.appearance || typeof entry.appearance !== "object") err("appearance must be an object");
    else for (const [name, cell] of Object.entries(entry.appearance)) {
      const def = APPEARANCE_FIELDS[name];
      if (!def) { err(`appearance.${name} is not a known field`); continue; }
      if (cell === null) { nullFields.push("appearance." + name); continue; }
      if (typeof cell !== "object" || !("v" in cell) || !("src" in cell)) { err(`appearance.${name} must be { v, src } or null`); continue; }
      const typeErr = def.type.check(cell.v);
      if (typeErr) err(`appearance.${name} ${typeErr}`);
      if (!sourceIds.has(cell.src)) err(`appearance.${name} cites unknown source "${cell.src}"`);
      else usedSources.add(cell.src);
    }
  }

  // Documented conflicts between two official documents (publication review issue 9a). The recorded
  // value stays in specs; the other document's value is kept here, and the engine treats the range
  // between them as unconfirmed. Only fields the engine handles are allowed.
  if (entry.documentConflicts !== undefined) {
    if (!Array.isArray(entry.documentConflicts) || !entry.documentConflicts.length) err("documentConflicts must be a non-empty list when present");
    else for (const c of entry.documentConflicts) {
      const allowed = DOCUMENT_CONFLICT_FIELDS[entry.kind] || [];
      if (!c || !allowed.includes(c.field)) { err(`documentConflicts: field must be one of ${allowed.join(", ") || "(none for this kind)"}`); continue; }
      const extra = Object.keys(c).filter((k) => !["field", "value", "src", "statement"].includes(k));
      if (extra.length) err(`documentConflicts ${c.field}: unknown keys ${extra.join(", ")}`);
      const problem = SPEC_FIELDS[entry.kind][c.field].type.check(c.value);
      if (problem) err(`documentConflicts ${c.field}: value ${problem}`);
      if (!sourceIds.has(c.src)) err(`documentConflicts ${c.field} cites unknown source "${c.src}"`);
      else usedSources.add(c.src);
      if (typeof c.statement !== "string" || !c.statement.trim()) err(`documentConflicts ${c.field}: statement is required`);
      const rec = specs[c.field];
      if (!rec) err(`documentConflicts ${c.field}: the recorded value is unknown, so there is nothing to conflict with`);
      else if (c.field === "maxMemoryGB" && !(c.value < rec.v)) err("documentConflicts maxMemoryGB: the conflicting value must be lower than the recorded one");
      if (rec && c.src === rec.src) err(`documentConflicts ${c.field}: the conflicting value must come from a different source`);
    }
  }

  // Motherboard CPU support list
  if (entry.kind === "motherboard") {
    const cs = entry.cpuSupport;
    if (cs === undefined) err("cpuSupport is required for motherboards (use null when the support list could not be read)");
    else if (cs !== null) {
      if (!sourceIds.has(cs.src)) err(`cpuSupport cites unknown source "${cs.src}"`);
      else {
        usedSources.add(cs.src);
        const src = entry.sources.find((s) => s.id === cs.src);
        if (src && src.type !== "cpu-support-list") err("cpuSupport must cite a source of type cpu-support-list");
      }
      if (!isIsoDate(cs.listCheckedOn)) err("cpuSupport.listCheckedOn must be a real YYYY-MM-DD date");
      else if (cs.listCheckedOn > today) err("cpuSupport.listCheckedOn is in the future");
      if (!Array.isArray(cs.entries)) err("cpuSupport.entries must be a list");
      else {
        const seen = new Set();
        for (const e of cs.entries) {
          if (!e || typeof e.cpuId !== "string") { err("cpuSupport entry without cpuId"); continue; }
          if (seen.has(e.cpuId)) err(`cpuSupport lists ${e.cpuId} twice`);
          seen.add(e.cpuId);
          if (!(e.minBios === null || e.minBios === "initial" || (typeof e.minBios === "string" && e.minBios.trim())))
            err(`cpuSupport ${e.cpuId}: minBios must be a version, "initial" or null (unknown)`);
          if (e.notes !== null && typeof e.notes !== "string") err(`cpuSupport ${e.cpuId}: notes must be text or null`);
          for (const k of Object.keys(e)) if (!CPU_SUPPORT_ENTRY_KEYS.includes(k)) err(`cpuSupport ${e.cpuId}: unknown key "${k}"`);
          // listedAs: the raw "since BIOS" value of each row the maker's list shows for this CPU (optional).
          if (e.listedAs !== undefined && !(Array.isArray(e.listedAs) && e.listedAs.length && e.listedAs.every((x) => typeof x === "string" && x.trim())))
            err(`cpuSupport ${e.cpuId}: listedAs must be a non-empty list of the values shown on the support list`);
          // minBiosIssue explains why minBios is unknown: the list's value isn't defined ("all"), or its rows disagree.
          if (e.minBiosIssue !== undefined) {
            if (!MIN_BIOS_ISSUES.includes(e.minBiosIssue)) err(`cpuSupport ${e.cpuId}: minBiosIssue must be one of ${MIN_BIOS_ISSUES.join(", ")}`);
            if (e.minBios !== null) err(`cpuSupport ${e.cpuId}: minBiosIssue is only valid when minBios is null (unknown)`);
            if (e.minBiosIssue === "conflicting-rows" && !(Array.isArray(e.listedAs) && new Set(e.listedAs).size > 1))
              err(`cpuSupport ${e.cpuId}: conflicting-rows needs listedAs with at least two different values`);
          }
          if (Array.isArray(e.listedAs) && new Set(e.listedAs).size > 1 && e.minBiosIssue !== "conflicting-rows")
            err(`cpuSupport ${e.cpuId}: listedAs has different values, so minBios must be null with minBiosIssue "conflicting-rows"`);
          if (typeof e.minBios === "string" && e.minBios !== "initial") {
            const scheme = specs.biosVendorScheme && specs.biosVendorScheme.v;
            const code = specs.biosBoardCode && specs.biosBoardCode.v;
            if (!scheme) err(`cpuSupport ${e.cpuId}: minBios is given but biosVendorScheme is unknown`);
            else {
              const parsed = parseBios(scheme, e.minBios, { boardCode: code });
              if (!parsed.ok) err(`cpuSupport ${e.cpuId}: minBios "${e.minBios}" does not parse as a ${scheme} version (${parsed.reason})`);
            }
          }
        }
      }
    }
  } else if (entry.cpuSupport !== undefined) err("cpuSupport is only valid for motherboards");

  for (const sid of sourceIds) if (!usedSources.has(sid)) warn(`source ${sid} is not cited by any value`);

  // Verification
  const ver = entry.verification;
  if (!ver || typeof ver !== "object") err("verification block is required");
  else {
    if (!isIsoDate(ver.verifiedOn)) err("verification.verifiedOn must be a real YYYY-MM-DD date");
    else {
      if (ver.verifiedOn > today) err("verification.verifiedOn is in the future");
      for (const s of entry.sources || []) if (isIsoDate(s.accessed) && s.accessed > ver.verifiedOn) err(`source ${s.id} accessed after verifiedOn`);
    }
    if (typeof ver.method !== "string" || !ver.method.trim()) err("verification.method is required");
    if (!["verified", "partial"].includes(ver.status)) err('verification.status must be "verified" or "partial"');
    if (![REVERIFY_MONTHS.standard, REVERIFY_MONTHS.biosSupport].includes(ver.reverifyWindowMonths)) err("verification.reverifyWindowMonths must be 12 or 6");
    if (!Array.isArray(ver.unknownFields)) err("verification.unknownFields must be a list");
    else {
      const declared = [...ver.unknownFields].sort().join(",");
      const actual = [...nullFields].sort().join(",");
      if (declared !== actual) err(`verification.unknownFields (${declared || "none"}) does not match the null fields (${actual || "none"})`);
    }
    if (ver.status === "verified" && nullFields.some((f) => f.startsWith("specs."))) err('status "verified" but some specs are unknown; use "partial"');
    if (ver.status === "partial" && !nullFields.length) warn('status "partial" but every field is known');
    if (!Array.isArray(ver.flags)) err("verification.flags must be a list");
    else for (const f of ver.flags) {
      if (!f || !isIsoDate(f.raised) || typeof f.reason !== "string") { err("each flag needs raised (date) and reason"); continue; }
      if (!f.resolvedOn) err(`open re-verification flag (${f.raised}): ${f.reason}`);
      else if (!isIsoDate(f.resolvedOn) || f.resolvedOn < f.raised) err(`flag ${f.raised}: resolvedOn must be a date on or after raised`);
    }
    if (typeof ver.notes !== "string") err("verification.notes must be text (may be empty)");

    // Re-verification windows
    if (isIsoDate(ver.verifiedOn)) {
      const due = addMonths(ver.verifiedOn, ver.reverifyWindowMonths || REVERIFY_MONTHS.standard);
      if (due <= today) err(`re-verification overdue: verified ${ver.verifiedOn}, due ${due}`);
      else if (due <= addMonths(today, 2)) warn(`re-verification due by ${due}`);
    }
    if (entry.kind === "motherboard") {
      const maintained = specs.stillReceivingBiosUpdates && specs.stillReceivingBiosUpdates.v;
      const expected = maintained === false ? REVERIFY_MONTHS.standard : REVERIFY_MONTHS.biosSupport;
      if (ver.reverifyWindowMonths !== expected) err(`reverifyWindowMonths must be ${expected} for this board (${maintained === false ? "no longer receiving" : "possibly still receiving"} BIOS updates)`);
      const cs = entry.cpuSupport;
      if (cs && isIsoDate(cs.listCheckedOn) && maintained !== false) {
        const due = addMonths(cs.listCheckedOn, REVERIFY_MONTHS.biosSupport);
        if (due <= today) err(`CPU support list re-check overdue: checked ${cs.listCheckedOn}, due ${due}`);
        else if (due <= addMonths(today, 2)) warn(`CPU support list re-check due by ${due}`);
      }
    } else if (ver.reverifyWindowMonths !== REVERIFY_MONTHS.standard) err("reverifyWindowMonths must be 12 for this kind");
  }

  // Conflicting data (internal consistency)
  const v = (name) => (specs[name] ? specs[name].v : undefined);
  const conflict = (m) => err("conflicting data: " + m);
  if (entry.kind === "cpu") {
    if (v("cores") !== undefined && v("threads") !== undefined && v("threads") < v("cores")) conflict("threads is less than cores");
    if (v("baseClockGHz") !== undefined && v("boostClockGHz") !== undefined && v("boostClockGHz") < v("baseClockGHz")) conflict("boost clock is below base clock");
    if (v("socket") === "AM5" && v("memoryTypes") && v("memoryTypes").includes("DDR4")) conflict("AM5 processors do not use DDR4");
    if (v("socket") === "AM4" && v("memoryTypes") && v("memoryTypes").includes("DDR5")) conflict("AM4 processors do not use DDR5");
  }
  if (entry.kind === "motherboard") {
    if (v("socket") === "AM5" && v("memoryType") === "DDR4") conflict("AM5 boards use DDR5");
    if (v("socket") === "AM4" && v("memoryType") === "DDR5") conflict("AM4 boards use DDR4");
    if (v("maxMemoryGB") !== undefined && v("memorySlots") !== undefined && v("maxMemoryPerSlotGB") !== undefined && v("maxMemoryPerSlotGB") * v("memorySlots") < v("maxMemoryGB"))
      conflict("maximum memory exceeds slots × per-slot maximum");
    const cpc = v("cpuPowerConnectors");
    if (cpc && cpc.eps8 + cpc.eps4 === 0) conflict("a board must have at least one CPU power connector");
    const sec = v("secondaryCpuPower");
    if (sec !== undefined && cpc && cpc.eps8 + cpc.eps4 < 2 && sec !== "not-applicable") conflict(`secondaryCpuPower is "${sec}" but the board has only one CPU power connector`);
    if (sec === "not-applicable" && cpc && cpc.eps8 + cpc.eps4 >= 2) conflict('secondaryCpuPower is "not-applicable" but the board has more than one CPU power connector');
    if (v("biosVendorScheme") === "msi" && !v("biosBoardCode")) warn("MSI boards need biosBoardCode for reliable BIOS comparisons");
  }
  if (entry.kind === "memory") {
    if (v("moduleCount") !== undefined && v("capacityPerModuleGB") !== undefined && v("totalGB") !== undefined && v("moduleCount") * v("capacityPerModuleGB") !== v("totalGB"))
      conflict("totalGB is not moduleCount × capacityPerModuleGB");
    if (v("jedecSpeedMTs") !== undefined && v("ratedSpeedMTs") !== undefined && v("ratedSpeedMTs") < v("jedecSpeedMTs")) conflict("rated speed is below JEDEC speed");
    if (v("type") === "DDR4" && v("ratedSpeedMTs") > 5333) conflict("DDR4 rated speed above 5333 MT/s is implausible; re-check the source");
    if (v("type") === "DDR5" && v("ratedSpeedMTs") !== undefined && v("ratedSpeedMTs") < 4000) conflict("DDR5 rated speed below 4000 MT/s is implausible; re-check the source");
    if (v("ratedSpeedMTs") > (v("jedecSpeedMTs") ?? Infinity) && v("profiles") && v("profiles").length === 0) conflict("rated speed exceeds JEDEC speed but no XMP/EXPO profile is listed");
  }
  if (entry.kind === "gpu") {
    const pc = v("powerConnectors");
    if (pc && pc.some((c) => c.type === "12V-2x6") && v("includedAdapters") && v("includedAdapters").some((a) => a.to !== "12V-2x6")) conflict("adapter target does not match the card's connector");
    if (v("includedAdapters") && v("includedAdapters").length && !(pc && pc.some((c) => c.type === "12V-2x6"))) conflict("includes a 12V-2x6 adapter but the card has no 12V-2x6 connector");
    if (v("required12v2x6RatingW") !== undefined && !(pc && pc.some((c) => c.type === "12V-2x6"))) conflict("required12v2x6RatingW is set but the card has no 12V-2x6 connector");
    if (v("thicknessMm") !== undefined && v("slotWidth") !== undefined && Math.abs(v("thicknessMm") - v("slotWidth") * 20.32) > 20.32)
      conflict(`thickness ${v("thicknessMm")} mm differs from slot width ${v("slotWidth")} by more than one slot (20.32 mm per slot)`);
    if (v("psuGuidance") && v("boardPowerW") !== undefined && v("psuGuidance").watts < v("boardPowerW")) conflict("PSU guidance is below the card's own board power");
    if (v("pcieCableGuidance") && !(pc && pc.some((c) => c.type !== "12V-2x6")) && !(v("includedAdapters") && v("includedAdapters").length)) conflict("pcieCableGuidance is set but the card has no PCIe 6/8-pin inputs or adapter");
    // D1: guidance for "this-model" must come from the card's own maker; a chip vendor reference must come from the chip vendor.
    const pubOf = (name) => { const c = specs[name]; const s = c && (entry.sources || []).find((x) => x.id === c.src); return s ? s.publisher : undefined; };
    if (v("psuGuidance") && !options.allowSynthetic && pubOf("psuGuidance") !== entry.manufacturer) conflict(`psuGuidance must cite ${entry.manufacturer}'s own documentation for this model (cites ${pubOf("psuGuidance")})`);
    if (v("chipVendorPsuReference") && !options.allowSynthetic && !["AMD", "NVIDIA"].includes(pubOf("chipVendorPsuReference"))) conflict("chipVendorPsuReference must cite the GPU chip vendor (AMD or NVIDIA)");
  }
  if (entry.kind === "psu") {
    if (v("cable12v2x6") && v("cable12v2x6").length && v("atxVersion") === "2.x") warn("native 12V-2x6 on an ATX 2.x unit is unusual; re-check the source");
    const runs = v("pcieCableRuns");
    if (runs && v("pcieConnectors") !== undefined && runs.reduce((n, r) => n + r.connectorsPerCable * r.count, 0) !== v("pcieConnectors"))
      conflict("pcieCableRuns do not add up to pcieConnectors");
    if (v("pcieDaisyChain") && runs && !runs.some((r) => r.connectorsPerCable > 1)) conflict("pcieDaisyChain is set but no cable carries more than one connector");
    // D3: official extra cables must be documented by this PSU's own maker.
    const oc = specs.officialCables;
    const ocSrc = oc && (entry.sources || []).find((x) => x.id === oc.src);
    if (oc && ocSrc && !options.allowSynthetic && ocSrc.publisher !== entry.manufacturer) conflict(`officialCables must cite ${entry.manufacturer}'s own documentation (cites ${ocSrc.publisher})`);
    if (v("formFactor") === "SFX" && v("lengthMm") !== undefined && v("lengthMm") > 100) conflict("SFX units are 100 mm long; use SFX-L for longer units");
  }

  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// Validation of a whole catalog: { meta, cpu: [...], motherboard: [...], ... }
// ---------------------------------------------------------------------------
export function validateCatalog(catalog, options = {}) {
  const errors = [];
  const warnings = [];
  const meta = catalog.meta || {};
  if (meta.schemaVersion !== SCHEMA_VERSION) errors.push(`meta.schemaVersion must be ${SCHEMA_VERSION}`);
  const domains = meta.manufacturerDomains || {};
  for (const [pub, list] of Object.entries(domains)) {
    if (!Array.isArray(list) || !list.length || list.some((d) => typeof d !== "string" || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) || SYNTHETIC_MARK.test(d)))
      errors.push(`meta.manufacturerDomains.${pub} must be a list of plain domain names`);
  }
  const ids = new Map();
  for (const kind of KINDS) {
    const list = catalog[kind];
    if (!Array.isArray(list)) { errors.push(`catalog.${kind} must be a list`); continue; }
    for (const entry of list) {
      if (entry && entry.kind !== kind) errors.push(`${entry.id}: listed under ${kind} but kind is ${entry.kind}`);
      if (entry && ids.has(entry.id)) errors.push(`duplicate id ${entry.id}`);
      if (entry) ids.set(entry.id, entry);
      const r = validateEntry(entry, { ...options, manufacturerDomains: domains });
      errors.push(...r.errors);
      warnings.push(...r.warnings);
    }
  }
  // Cross-entry references
  for (const board of catalog.motherboard || []) {
    for (const e of (board.cpuSupport && board.cpuSupport.entries) || []) {
      const cpu = ids.get(e.cpuId);
      if (!cpu) { errors.push(`${board.id}: cpuSupport references unknown CPU ${e.cpuId}`); continue; }
      if (cpu.kind !== "cpu") errors.push(`${board.id}: cpuSupport references ${e.cpuId}, which is not a CPU`);
      const bs = board.specs && board.specs.socket && board.specs.socket.v;
      const cs = cpu.specs && cpu.specs.socket && cpu.specs.socket.v;
      if (bs && cs && bs !== cs) errors.push(`conflicting data: ${board.id} lists ${e.cpuId} as supported but the sockets differ (${bs} vs ${cs})`);
    }
  }
  return { errors, warnings, count: ids.size };
}
