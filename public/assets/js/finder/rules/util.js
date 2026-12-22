// Shared helpers for compatibility rules. Pure module.
import { SPEC_FIELDS } from "../schema.js";
import { ROLE_LABELS } from "../model.js";

export const STATUS = {
  COMPATIBLE: "compatible",
  INCOMPATIBLE: "incompatible",
  VERIFY: "needs-verification",
  NOT_CHECKED: "not-checked"
};

// Why a result has its status.
export const REASON = {
  VERIFIED: "verified",               // conclusively passes on the evidence
  CONFLICT: "conflict",               // demonstrated conflict
  UPDATE_REQUIRED: "update-required", // conflict that a BIOS update resolves
  DATA_MISSING: "data-missing",       // a needed specification is unknown
  SETUP_DEPENDENT: "setup-dependent", // depends on the visitor's actual system
  AMBIGUOUS: "ambiguous",             // information exists but can't be compared reliably
  INPUT_MISSING: "input-missing",     // a part wasn't entered
  NOT_APPLICABLE: "not-applicable",   // the check doesn't apply to this build
  ADVISORY: "advisory",               // informational notice
  OUTDATED: "outdated"                // relies on manufacturer data past its re-verification date
};

/** The value cell of a part's field, or null. */
export function cell(part, name) {
  if (!part || part.none || !part.fields) return null;
  return part.fields[name] ?? null;
}
export function val(part, name) {
  const c = cell(part, name);
  return c ? c.v : null;
}

function fieldLabel(kind, name) {
  return (SPEC_FIELDS[kind] && SPEC_FIELDS[kind][name] && SPEC_FIELDS[kind][name].label) || name;
}

/** Evidence item for a known value. */
export function evidence(role, part, name, override) {
  const c = cell(part, name);
  if (!c) return null;
  return {
    role,
    part: part.label,
    field: name,
    fieldLabel: fieldLabel(part.kind, name),
    value: override !== undefined ? override : c.v,
    basis: c.basis,
    source: c.source ? { title: c.source.title, publisher: c.source.publisher, url: c.source.url, accessed: c.source.accessed, type: c.source.type } : null
  };
}

/** Evidence from a non-field source (e.g. a CPU support list entry). */
export function sourceEvidence(role, part, label, value, source, basis = "manufacturer") {
  return {
    role, part: part.label, field: null, fieldLabel: label, value, basis,
    source: source ? { title: source.title, publisher: source.publisher, url: source.url, accessed: source.accessed, type: source.type } : null
  };
}

/** Missing-information item. */
export function missing(role, part, name) {
  return { role, part: part ? part.label : ROLE_LABELS[role], field: name, fieldLabel: part ? fieldLabel(part.kind, name) : name };
}

/**
 * Collect evidence for the named fields; any unknown field becomes a missing item.
 * spec: [[role, part, fieldName], ...]  →  { evidence, missing }
 */
export function gather(spec) {
  const ev = [];
  const miss = [];
  for (const [role, part, name] of spec) {
    const e = evidence(role, part, name);
    if (e) ev.push(e); else miss.push(missing(role, part, name));
  }
  return { evidence: ev, missing: miss };
}

export function basisOf(evidenceList) {
  const set = new Set(evidenceList.filter(Boolean).map((e) => e.basis));
  if (!set.size) return null;
  if (set.size > 1) return "mixed";
  return [...set][0];
}

export function result(status, reasonKind, message, extra = {}) {
  const ev = (extra.evidence || []).filter(Boolean);
  return {
    status,
    reasonKind,
    message,
    action: extra.action || null,
    evidence: ev,
    missing: extra.missing || [],
    notes: extra.notes || [],
    basis: basisOf(ev)
  };
}

/** Standard Needs Verification result for unknown specs. */
export function needData(missingList, evidenceList, what, action) {
  const names = missingList.map((m) => `${m.fieldLabel} (${m.part})`).join(", ");
  return result(STATUS.VERIFY, REASON.DATA_MISSING, `Can't confirm ${what}: ${names} ${missingList.length === 1 ? "is" : "are"} unknown.`, {
    evidence: evidenceList, missing: missingList,
    action: action || "Check the manufacturer's specifications for the missing values" + (missingList.some((m) => m.role) ? ", or enter them if you know them." : ".")
  });
}

export const fmt = {
  list: (a) => (Array.isArray(a) ? a.join(", ") : String(a)),
  mm: (n) => `${n} mm`,
  w: (n) => `${n} W`
};
