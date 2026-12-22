// PC Upgrade Finder: compatibility engine. Pure module (no DOM, no network).
//
// evaluateBuild(build, { today }) runs all 17 checks and returns:
//   { checks, groups, verdict, notCheckedByTool, inputWarnings }
// Statuses: compatible | incompatible | needs-verification | not-checked

import { RULES, GROUPS } from "./rules/index.js";
import { STATUS, REASON, result } from "./rules/util.js";
import { ROLE_LABELS } from "./model.js";
import { todayIso } from "./schema.js";

export { STATUS, REASON };

/** Requirements this tool never checks. Always shown, whatever the verdict. */
export const NOT_CHECKED_BY_TOOL = [
  "M.2 and SATA storage: slot count, length, and lanes shared with other slots",
  "Radiators, case fans and their clearances",
  "Power supply length and cable clearance in the case",
  "Front-panel connectors, USB headers and other internal headers",
  "Memory module height under large air coolers",
  "Additional expansion cards and how they share PCIe lanes",
  "Operating system and driver support",
  "Actual power draw and short power spikes of your system"
];

const absentRoles = (rule, build) => rule.needs.filter((r) => (r === "memory" ? !build.memory || !build.memory.length : !build[r]));

/** The short label shown next to a check's result. */
export function displayLabel(check) {
  const fromEntries = check.basis === "user" || check.basis === "mixed";
  switch (check.status) {
    case STATUS.COMPATIBLE: return fromEntries ? "Compatible · based on your entries" : "Compatible";
    case STATUS.INCOMPATIBLE:
      if (check.reasonKind === REASON.UPDATE_REQUIRED) return "Incompatible · BIOS update required";
      return fromEntries ? "Incompatible · based on your entries" : "Incompatible";
    case STATUS.VERIFY: return check.reasonKind === REASON.ADVISORY ? "Needs Verification · notice" : "Needs Verification";
    default: return "Not checked";
  }
}

/** Catalog parts a rule depends on whose manufacturer data is past its re-verification date. */
export function outdatedParts(rule, build, today) {
  const out = [];
  for (const role of rule.needs) {
    const parts = role === "memory" ? build.memory || [] : build[role] ? [build[role]] : [];
    for (const p of parts) {
      const due = p && p.provenance === "catalog" && p.verification && p.verification.dueOn;
      if (due && due <= today && !out.includes(p)) out.push(p);
    }
  }
  return out;
}

/**
 * Publication review issue 8: a result that relies on outdated manufacturer data is never conclusive.
 * Compatible and Incompatible results become Needs Verification with the dates shown. A conflict that
 * involves only current data comes from a rule whose parts aren't outdated, so it is never touched here.
 */
function markOutdated(check, parts) {
  const list = parts.map((p) => `${p.label} (checked ${p.verification.verifiedOn}, due for re-check ${p.verification.dueOn})`).join("; ");
  const note = `Uses manufacturer specifications that are due to be rechecked: ${list}. The maker may have changed or corrected them since.`;
  const outdated = parts.map((p) => ({ part: p.label, verifiedOn: p.verification.verifiedOn, dueOn: p.verification.dueOn }));
  if (check.status === STATUS.NOT_CHECKED) return check;
  if (check.status === STATUS.VERIFY) return { ...check, notes: [...(check.notes || []), note], outdated };
  const was = check.status === STATUS.COMPATIBLE ? "would pass" : check.reasonKind === REASON.UPDATE_REQUIRED ? "would need a BIOS update" : "would show a conflict";
  return {
    ...check, status: STATUS.VERIFY, reasonKind: REASON.OUTDATED, outdated, previousStatus: check.status,
    message: `Not confirmed: the specifications this check uses are due to be rechecked. On the data we have, it ${was}: ${check.message}`,
    notes: [...(check.notes || []), note],
    action: `Check the current specifications on the manufacturer's pages (linked below) for ${parts.map((p) => p.label).join(" and ")} before relying on this result.`
  };
}

function runRule(rule, build, ctx) {
  const absent = absentRoles(rule, build);
  let r;
  if (absent.length) {
    r = result(STATUS.NOT_CHECKED, REASON.INPUT_MISSING, `Add the ${absent.map((a) => ROLE_LABELS[a]).join(" and ")} to run this check.`, {
      missing: absent.map((a) => ({ role: a, part: ROLE_LABELS[a], field: null, fieldLabel: "not entered" })) });
  } else {
    try {
      r = rule.evaluate(build, ctx);
    } catch (err) {
      r = result(STATUS.VERIFY, REASON.DATA_MISSING, "This check couldn't be completed because of an internal error, so it isn't confirmed.", { notes: [String(err && err.message || err)] });
    }
  }
  let check = { id: rule.id, title: rule.title, group: rule.group, critical: rule.critical, informational: !!rule.informational, ...r };
  if (check.reasonKind !== REASON.NOT_APPLICABLE && check.status !== STATUS.NOT_CHECKED) {
    const old = outdatedParts(rule, build, ctx.today);
    if (old.length) check = markOutdated(check, old);
  }
  check.label = displayLabel(check);
  return check;
}

/**
 * Summarize a set of checks (a group or the whole build).
 *  1. any Incompatible check                              → incompatible
 *  2. any critical check Needs Verification / Not checked → needs-verification
 *  3. any critical Compatible check based on visitor data → needs-verification (provisionally compatible)
 *  4. otherwise                                           → compatible
 * Checks that don't apply to the build are ignored.
 */
export function summarize(checks) {
  const relevant = checks.filter((c) => c.reasonKind !== REASON.NOT_APPLICABLE);
  const critical = relevant.filter((c) => c.critical);
  const incompatible = relevant.filter((c) => c.status === STATUS.INCOMPATIBLE);
  if (incompatible.length) {
    const biosOnly = incompatible.every((c) => c.reasonKind === REASON.UPDATE_REQUIRED);
    return {
      status: STATUS.INCOMPATIBLE,
      label: biosOnly ? "Incompatible · BIOS update required" : "Incompatible",
      message: biosOnly
        ? "The only conflict is the BIOS version. The parts may work together after the BIOS is updated."
        : `${incompatible.length} conflict${incompatible.length > 1 ? "s" : ""} found.`,
      items: incompatible.map((c) => c.id)
    };
  }
  if (critical.length && critical.every((c) => c.status === STATUS.NOT_CHECKED))
    return { status: STATUS.NOT_CHECKED, label: "Not checked", message: "Not enough parts were entered to run these checks.", items: critical.map((c) => c.id) };
  const open = critical.filter((c) => c.status === STATUS.VERIFY || c.status === STATUS.NOT_CHECKED);
  if (open.length)
    return { status: STATUS.VERIFY, label: "Needs Verification", message: `${open.length} important check${open.length > 1 ? "s" : ""} couldn't be confirmed.`, items: open.map((c) => c.id) };
  const fromEntries = critical.filter((c) => c.status === STATUS.COMPATIBLE && (c.basis === "user" || c.basis === "mixed"));
  if (fromEntries.length)
    return {
      status: STATUS.VERIFY, provisional: true,
      label: "Needs Verification · provisionally compatible based on your entries",
      message: `No conflicts found, but ${fromEntries.length} result${fromEntries.length > 1 ? "s rely" : " relies"} on details you entered rather than manufacturer data. Confirm those details before buying.`,
      items: fromEntries.map((c) => c.id)
    };
  return { status: STATUS.COMPATIBLE, label: "Compatible", message: "Every important check passed using manufacturer data. Items this tool doesn't check are listed separately.", items: [] };
}

export function evaluateBuild(build, options = {}) {
  const ctx = { today: options.today || todayIso() };
  const checks = RULES.map((rule) => runRule(rule, build, ctx));
  const groups = GROUPS.map((g) => ({ ...g, ...summarize(checks.filter((c) => c.group === g.id)) }));
  const verdict = summarize(checks);
  const inputWarnings = [];
  for (const role of Object.keys(ROLE_LABELS)) {
    const parts = role === "memory" ? build.memory || [] : build[role] ? [build[role]] : [];
    for (const p of parts) for (const w of p.warnings || []) inputWarnings.push(`${p.label}: ${w}`);
  }
  return { checks, groups, verdict, notCheckedByTool: NOT_CHECKED_BY_TOOL.slice(), inputWarnings };
}
