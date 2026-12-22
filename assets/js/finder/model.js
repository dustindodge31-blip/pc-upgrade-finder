// PC Upgrade Finder: normalizes catalog entries and visitor-entered specs into "parts",
// and parts into a "build" that the rules evaluate. Pure module.
//
// Every field of a part is either null (unknown) or
//   { v: value, basis: "manufacturer" | "user", source: {...} | null }
// basis "user" can only come from visitor input: catalog data is always "manufacturer",
// and visitor input is always "user", whatever the input claims.

import { SPEC_FIELDS, KINDS, USER_ONLY_KINDS, reverifyDueOn } from "./schema.js";

export const ROLES = ["cpu", "motherboard", "memory", "gpu", "psu", "case", "cooler"];
export const ROLE_LABELS = {
  cpu: "processor", motherboard: "motherboard", memory: "memory", gpu: "graphics card",
  psu: "power supply", case: "case", cooler: "CPU cooler", bios: "installed BIOS version"
};

/** A catalog entry → part. */
export function catalogPart(entry) {
  if (!entry || !KINDS.includes(entry.kind)) throw new Error("catalogPart: not a catalog entry");
  const sources = Object.fromEntries(entry.sources.map((s) => [s.id, { ...s }]));
  const fields = {};
  for (const name of Object.keys(SPEC_FIELDS[entry.kind])) {
    const cell = entry.specs[name];
    fields[name] = cell == null ? null : { v: cell.v, basis: "manufacturer", source: sources[cell.src] || null };
  }
  const part = {
    kind: entry.kind,
    provenance: "catalog",
    id: entry.id,
    label: `${entry.manufacturer} ${entry.model}`,
    manufacturer: entry.manufacturer,
    model: entry.model,
    fields,
    verification: { verifiedOn: entry.verification.verifiedOn, status: entry.verification.status, dueOn: reverifyDueOn(entry) },
    documentConflicts: (entry.documentConflicts || []).map((c) => ({ ...c, source: sources[c.src] || null })),
    warnings: []
  };
  if (entry.kind === "motherboard") {
    part.cpuSupport = entry.cpuSupport == null ? null : {
      listCheckedOn: entry.cpuSupport.listCheckedOn,
      source: sources[entry.cpuSupport.src] || null,
      entries: entry.cpuSupport.entries.map((e) => ({ ...e }))
    };
  }
  return part;
}

/**
 * Visitor-entered specs → part. Values that fail the schema's type check are dropped
 * (treated as unknown) and reported in part.warnings; unknown field names are ignored.
 * options.label: a name the visitor gave the part (display only).
 */
export function userPart(kind, input = {}, options = {}) {
  const defs = SPEC_FIELDS[kind];
  if (!defs) throw new Error(`userPart: unknown kind ${kind}`);
  const fields = {};
  const warnings = [];
  for (const [name, def] of Object.entries(defs)) {
    if (!(name in input) || input[name] === null || input[name] === undefined || input[name] === "") { fields[name] = null; continue; }
    // Visitors supply plain values. Strip any { v, src } wrapper so nothing can claim a manufacturer source.
    let raw = input[name];
    if (raw && typeof raw === "object" && !Array.isArray(raw) && "v" in raw) raw = raw.v;
    const problem = def.type.check(raw);
    if (problem) { warnings.push(`${def.label}: ${problem}; ignored`); fields[name] = null; continue; }
    fields[name] = { v: raw, basis: "user", source: null };
  }
  for (const name of Object.keys(input)) if (!(name in defs)) warnings.push(`"${name}" isn't a recognised ${kind} field; ignored`);
  const label = typeof options.label === "string" && options.label.trim() ? options.label.trim() : `your ${ROLE_LABELS[kind] || kind}`;
  return { kind, provenance: "user", id: null, label, fields, warnings };
}

/** Explicit "no dedicated graphics card" (distinct from "graphics card not entered"). */
export function noGpu() {
  return { kind: "gpu", provenance: "user", id: null, label: "no dedicated graphics card", none: true, fields: {}, warnings: [] };
}

/**
 * Assemble a build. Each role is optional. memory may be one part or a list of kits.
 * installedBios: the visitor's BIOS version text, or null.
 */
export function createBuild(parts = {}) {
  const build = { installedBios: null };
  for (const role of ROLES) {
    let p = parts[role];
    if (role === "memory") {
      const list = p == null ? [] : Array.isArray(p) ? p : [p];
      for (const kit of list) if (kit.kind !== "memory") throw new Error("memory parts must be memory kits");
      build.memory = list.length ? list : null;
      continue;
    }
    if (p == null) { build[role] = null; continue; }
    const expected = role;
    if (p.kind !== expected) throw new Error(`${role}: expected a ${expected} part, got ${p.kind}`);
    build[role] = p;
  }
  const bios = parts.installedBios;
  build.installedBios = typeof bios === "string" && bios.trim() ? { v: bios.trim(), basis: "user", source: null } : null;
  return build;
}

/** Resolve a selection of catalog ids and/or visitor specs into a build. */
export function buildFromSelection(selection, catalog) {
  const parts = { installedBios: selection.installedBios ?? null };
  for (const role of ROLES) {
    const sel = selection[role];
    if (sel == null) continue;
    const one = (s) => {
      if (s === "none" && role === "gpu") return noGpu();
      if (s && s.catalogId) {
        const entry = catalog.get(s.catalogId);
        if (!entry) throw new Error(`Unknown catalog id ${s.catalogId}`);
        return catalogPart(entry);
      }
      if (s && s.user) {
        if (![...KINDS, ...USER_ONLY_KINDS].includes(role)) throw new Error(`Unknown role ${role}`);
        return userPart(role, s.user, { label: s.label });
      }
      throw new Error(`${role}: give { catalogId } or { user: {...} }`);
    };
    parts[role] = role === "memory" && Array.isArray(sel) ? sel.map(one) : one(sel);
  }
  return createBuild(parts);
}
