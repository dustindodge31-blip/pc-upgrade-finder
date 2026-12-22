// PC Upgrade Finder: plain-language formatting of specification values and results.
// Pure module (no DOM). Used by the finder page and by Node tests.

import { SPEC_FIELDS, APPEARANCE_FIELDS } from "../schema.js";
import { STATUS, REASON } from "../rules/util.js";

const UNIT_RE = /\s\((mm|W|GB|MB|MT\/s|GHz|V)\)$/;

/** A field's label without its unit, and the unit: "Length (mm)" → { label: "Length", unit: "mm" }. */
// Shorter wording for display where the schema label carries data-entry instructions.
const DISPLAY_LABEL = {
  boxedCooler: "Boxed cooler",
  cable12v2x6: "Native 12V-2x6 cables",
  psuGuidance: "Card maker's power supply guidance",
  secondaryCpuPower: "Second CPU power connector"
};

export function fieldMeta(kind, name) {
  const def = (SPEC_FIELDS[kind] && SPEC_FIELDS[kind][name]) || APPEARANCE_FIELDS[name];
  const full = def ? def.label : name;
  const m = UNIT_RE.exec(full);
  return { label: DISPLAY_LABEL[name] || (m ? full.slice(0, m.index) : full), unit: m ? m[1] : null, full, known: !!def };
}

const yesNo = (v) => (v ? "Yes" : "No");
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const link = (l) => `PCIe ${l.gen} x${l.lanes}`;

const SPECIAL = {
  powerConnectors: (v) => (v.length ? v.map((c) => `${c.count}× ${c.type}`).join(" + ") : "None (powered by the motherboard slot)"),
  includedAdapters: (v) => (v.length
    ? v.map((a) => `${a.fromCount}× ${a.from} to ${a.to} adapter${a.makerWording ? ` (listed as "${a.makerWording}")` : ""}`).join("; ")
    : "None listed"),
  cpuPowerConnectors: (v) => [v.eps8 ? `${v.eps8}× 8-pin` : null, v.eps4 ? `${v.eps4}× 4-pin` : null].filter(Boolean).join(" + ") || "None",
  secondaryCpuPower: (v) => ({ optional: "Optional: one CPU power cable is enough", required: "Required: every CPU power connector must be connected", "not-applicable": "Not applicable (one connector)" })[v] || v,
  primaryPcieSlot: link,
  pcieInterface: link,
  psuGuidance: (v) => `${v.watts} W ${v.kind === "minimum-required" ? "minimum" : "recommended"}: "${v.wording}"`,
  chipVendorPsuReference: (v) => `${v.watts} W (reference design figure, informational): "${v.wording}"`,
  pcieCableGuidance: (v) => `${v.position === "separate-cables-required" ? "Separate cables required" : "Daisy-chained cable allowed"}: "${v.wording}"`,
  pcieDaisyChain: (v) => `${v.position === "supported" ? "Daisy-chained cables supported" : "Separate cables recommended"}: "${v.wording}"`,
  pcieCableRuns: (v) => (v.length ? v.map((r) => `${plural(r.count, "cable")} with ${plural(r.connectorsPerCable, "connector")} each`).join(", ") : "No PCIe cables"),
  cable12v2x6: (v) => (v.length ? v.map((c) => `${plural(c.count, "cable")}, ${c.ratedW ? `rated ${c.ratedW} W` : "power rating not documented"}`).join("; ") : "None"),
  officialCables: (v) => (v.length ? v.map((c) => `${c.name}${c.ratedW ? ` (${c.ratedW} W)` : ""}, ${c.availability === "included" ? "included" : "sold separately"}`).join("; ") : "None documented"),
  eccSupport: (v) => ({ "non-ecc-only": "Non-ECC memory only", "ecc-unbuffered": "ECC and non-ECC unbuffered memory" })[v] || v,
  modular: (v) => ({ full: "Fully modular", semi: "Semi-modular", none: "Not modular" })[v] || v,
  biosVendorScheme: (v) => ({ asus: "ASUS", msi: "MSI", gigabyte: "GIGABYTE", asrock: "ASRock" })[v] || v,
  moduleType: (v) => ({ UDIMM: "UDIMM (desktop)", "SO-DIMM": "SO-DIMM (laptop)", RDIMM: "RDIMM (server)", LRDIMM: "LRDIMM (server)" })[v] || v,
  boxedCooler: (v) => (v.toLowerCase() === "none" ? "None included" : v),
  boxed: (v) => (v ? "Yes, the cooler that came with the processor" : "No, a separate cooler"),
  slotWidth: (v) => `${v} slots`,
  maxGpuSlots: (v) => plural(v, "slot"),
  finish: (v) => v.join(", "),
  launchDate: (v) => {
    const m = /^(\d{4})-(\d{2})$/.exec(v);
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : v;
  }
};
// Fields whose raw value is text; for every other field a string is text a rule already formatted.
const TEXT_VALUED = new Set(["boxedCooler", "secondaryCpuPower", "eccSupport", "modular", "biosVendorScheme", "moduleType", "launchDate"]);

/** A value as readable text. kind is the part kind (cpu, motherboard, …, case, cooler); unknown fields fall back to generic formatting. */
export function formatValue(kind, name, value) {
  if (value === null || value === undefined) return "Unknown";
  if (typeof value === "string" && !TEXT_VALUED.has(name)) return value;
  if (SPECIAL[name]) return SPECIAL[name](value);
  if (typeof value === "boolean") return yesNo(value);
  if (Array.isArray(value)) return value.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ");
  if (typeof value === "number") {
    const { unit } = fieldMeta(kind, name);
    return unit ? `${value} ${unit}` : String(value);
  }
  if (typeof value === "object") return Object.entries(value).map(([k, v]) => `${k}: ${v}`).join(", ");
  return String(value);
}

// ---------------------------------------------------------------------------
// Results vocabulary
// ---------------------------------------------------------------------------
export const STATUS_TEXT = {
  [STATUS.COMPATIBLE]: { short: "Compatible", icon: "check" },
  [STATUS.INCOMPATIBLE]: { short: "Incompatible", icon: "cross" },
  [STATUS.VERIFY]: { short: "Needs Verification", icon: "alert" },
  [STATUS.NOT_CHECKED]: { short: "Not checked", icon: "dash" }
};

/** Why a check has its status, in ordinary language. */
export const REASON_TEXT = {
  [REASON.VERIFIED]: "The information needed for this check is available and the parts match.",
  [REASON.CONFLICT]: "These parts don't work together as specified.",
  [REASON.UPDATE_REQUIRED]: "The parts can work together, but only after a BIOS update.",
  [REASON.DATA_MISSING]: "Some information this check needs isn't published or hasn't been entered, so it can't be confirmed.",
  [REASON.SETUP_DEPENDENT]: "The answer depends on details of your own system that we don't have yet.",
  [REASON.AMBIGUOUS]: "The available information can't be compared reliably, so the tool doesn't guess.",
  [REASON.INPUT_MISSING]: "A part this check needs hasn't been added yet.",
  [REASON.NOT_APPLICABLE]: "This check doesn't apply to these parts.",
  [REASON.ADVISORY]: "For your information. It doesn't make the parts incompatible.",
  [REASON.OUTDATED]: "This result relies on manufacturer specifications that are due to be rechecked, so it isn't treated as conclusive."
};

/** Counts of checks by status, excluding checks that don't apply. */
export function countStatuses(checks) {
  const out = { compatible: 0, incompatible: 0, "needs-verification": 0, "not-checked": 0 };
  for (const c of checks) if (c.reasonKind !== REASON.NOT_APPLICABLE) out[c.status]++;
  return out;
}

export function countsText(counts) {
  const parts = [];
  if (counts.incompatible) parts.push(plural(counts.incompatible, "conflict"));
  if (counts["needs-verification"]) parts.push(`${counts["needs-verification"]} to verify`);
  if (counts.compatible) parts.push(`${counts.compatible} passed`);
  if (counts["not-checked"]) parts.push(`${counts["not-checked"]} not checked`);
  return parts.join(" · ");
}

/** "2026-12-21" → "December 21, 2026" */
export function formatDate(iso) {
  if (!iso) return "unknown date";
  const d = new Date(iso + "T00:00:00Z");
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}
