// PC Upgrade Finder: upgrade plan generator. Pure module (no DOM, no network).
//
// recommend(build, catalog, prefs, { today }) → { plans, notices, considered, excluded, status }
//
// Principles (technical plan section 7, decision D5):
//  - Plans come only from the catalog. Each plan is the visitor's current build with some parts
//    replaced, plus every co-replacement those parts require (power supply, memory, motherboard),
//    and is checked with the full rule engine. Plans with any Incompatible result are dropped,
//    except a BIOS update whose update path is documented.
//  - No performance scores, tiers or rankings. A swap is offered only when at least one published
//    headline specification is higher than the current part's (a factual filter, not a ranking),
//    and the differences are shown as facts.
//  - Prices are only those the visitor enters, in US dollars. A plan with any unpriced part is "not
//    fully priced" and never counts as within budget. A subtotal is never a complete build cost:
//    shipping, taxes and parts outside the catalog are never included.
//  - Plans are never labelled more confidently than the engine's verdict for the resulting build.

import { evaluateBuild, summarize } from "./engine.js";
import { catalogPart } from "./model.js";
import { STATUS, REASON, val } from "./rules/util.js";

export const PRIORITIES = ["performance", "balance", "appearance"];
export const SCOPES = ["drop-in", "platform"];
export const UPGRADE_ROLES = ["cpu", "gpu", "memory", "psu"];
export const MAX_PLANS = 5;
// "What feels slow" only decides which parts are looked at when the visitor hasn't chosen any.
// It never orders or scores the plans.
export const SLOW_AREAS = {
  games: { label: "Games", roles: ["gpu", "cpu"] },
  creative: { label: "Video, 3D or photo work", roles: ["cpu", "memory", "gpu"] },
  multitasking: { label: "Many apps or browser tabs at once", roles: ["memory", "cpu"] }
};
export const PERFORMANCE_NOTICE = "Higher clocks, core counts or video memory don't guarantee better real-world performance. We'll add evidence-based performance comparisons in a later release.";

const ROLE_NAME = { cpu: "processor", motherboard: "motherboard", memory: "memory", gpu: "graphics card", psu: "power supply", cooler: "CPU cooler" };
const PSU_CHECKS = ["psu-wattage", "gpu-power-connectors", "cpu-power-connectors", "psu-form-factor"];
const MEMORY_CHECKS = ["memory-generation", "memory-module-type", "memory-slots-capacity"];

// Published values compared for each kind. Nothing is weighted or combined into a score.
//  spec:       a headline specification where a higher number is a verified specification increase
//              (not proof of better real-world performance).
//  capability: a verified difference in what the part supports; neither better nor worse.
//  info:       shown for reference only.
const SPEC_DIFFS = {
  cpu: [["cores", "Cores", "spec"], ["threads", "Threads", "spec"], ["boostClockGHz", "Max boost clock", "spec", " GHz"], ["l3CacheMB", "L3 cache", "spec", " MB"],
    ["memoryTypes", "Memory types", "capability"], ["officialMemorySpeedMTs", "Official memory speed", "capability", " MT/s"], ["integratedGraphics", "Integrated graphics", "capability"],
    ["pcieGeneration", "PCIe generation", "capability"], ["defaultTdpW", "Default TDP", "info", " W"]],
  gpu: [["memoryGB", "Video memory", "spec", " GB"], ["memoryType", "Video memory type", "capability"], ["pcieInterface", "PCIe interface", "capability"],
    ["boardPowerW", "Board power", "info", " W"], ["lengthMm", "Length", "info", " mm"], ["slotWidth", "Slot width", "info"]],
  memory: [["totalGB", "Total capacity", "spec", " GB"], ["ratedSpeedMTs", "Rated speed", "spec", " MT/s"], ["type", "Type", "capability"]],
  psu: [["wattage", "Wattage", "spec", " W"], ["pcieConnectors", "PCIe power connectors", "spec"], ["epsConnectors", "CPU power connectors", "spec"],
    ["atxVersion", "ATX version", "capability"], ["cable12v2x6", "Native 12V-2x6 cables", "capability"]]
};
export const CLASSIFICATION_TEXT = {
  "potential-upgrade": "Potential upgrade",
  alternative: "Alternative",
  added: "Adds a part"
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const first = (v) => (Array.isArray(v) ? v[0] : v) || null;
const labelOf = (role, v) => {
  if (!v) return null;
  const p = first(v);
  if (p.none) return "no graphics card";
  return Array.isArray(v) && v.length > 1 ? `${v.length}× ${p.label}` : p.label;
};
const memTotal = (kits) => (kits || []).reduce((s, k) => (s === null || val(k, "totalGB") === null ? null : s + val(k, "totalGB")), 0);
function display(v, unit = "") {
  if (v === null || v === undefined) return "unknown";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (Array.isArray(v)) return v.length ? v.map((x) => (x && typeof x === "object" && "count" in x ? `${x.count}${x.ratedW ? ` × ${x.ratedW} W` : ""}` : String(x))).join(", ") : "none";
  if (typeof v === "object" && "gen" in v) return `PCIe ${v.gen} ×${v.lanes}`;
  return `${v}${unit}`;
}
const lc = (label) => label.replace(/^[A-Z][a-z]/, (m) => m.toLowerCase());
const listText = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

/** A new build: the current one with parts replaced. Changing the motherboard drops the old board's BIOS version. */
function applyChanges(build, changes, { dropCooler = false } = {}) {
  const b = { ...build };
  for (const c of changes) b[c.role] = c.part;
  if (changes.some((c) => c.role === "motherboard")) b.installedBios = null;
  if (dropCooler) b.cooler = null;
  return b;
}

function evaluate(build, today) {
  const report = evaluateBuild(build, { today });
  report.by = Object.fromEntries(report.checks.map((c) => [c.id, c]));
  return report;
}

// A conflict found on data that is due for re-check is shown as Needs Verification, but the recommender
// still won't build a plan on it: suggesting a part that conflicts on the latest data we have would be worse.
const conflicts = (report) => report.checks.filter((c) => c.status === STATUS.INCOMPATIBLE || (c.reasonKind === REASON.OUTDATED && c.previousStatus === STATUS.INCOMPATIBLE));
// Critical checks that couldn't be confirmed, and those that passed only on the visitor's entries.
const openItems = (report) => report.checks.filter((c) => c.critical && c.reasonKind !== REASON.NOT_APPLICABLE && (c.status === STATUS.VERIFY || c.status === STATUS.NOT_CHECKED));
const entryBased = (report) => report.checks.filter((c) => c.critical && c.status === STATUS.COMPATIBLE && (c.basis === "user" || c.basis === "mixed"));
const brief = (c) => ({ id: c.id, title: c.title, status: c.status, label: c.label, message: c.message, action: c.action });

/**
 * Compare a new part's published values with the current part's.
 * Returns { rows, higher, lower, same, differs, known, comparable, classification, summary }:
 *  - higher / lower: headline specifications with a verified higher / lower published value;
 *  - differs: capabilities that differ (neither better nor worse);
 *  - classification: "potential-upgrade" (some headline spec higher, none lower), "alternative"
 *    (mixed, or equal headline specs with different capabilities, or the current part's values are
 *    unknown), "added" (no graphics card before), or null (no verified difference, or only lower
 *    headline values: not suggested).
 * A higher specification is a fact about the part, not evidence of better real-world performance.
 */
export function specComparison(kind, current, next) {
  const rows = [], higher = [], lower = [], same = [], differs = [];
  let known = false, comparable = false;
  const none = !current || first(current).none;
  for (const [field, label, role, unit = ""] of SPEC_DIFFS[kind] || []) {
    const a = kind === "memory" && field === "totalGB" ? memTotal(current) : !none ? val(first(current), field) : null;
    const b = kind === "memory" && field === "totalGB" ? memTotal(next) : val(first(next), field);
    if (b === null || b === undefined) continue;
    const aKnown = a !== null && a !== undefined;
    if (role === "spec") { known = true; if (aKnown) comparable = true; }
    const from = display(a, unit), to = display(b, unit);
    let direction = null;
    if (aKnown && from === to) { if (role === "spec") same.push({ label, value: to }); continue; }
    if (aKnown && role === "spec" && typeof a === "number" && typeof b === "number") direction = b > a ? "higher" : "lower";
    else if (aKnown && role === "capability") direction = "different";
    const row = { field, label, kind: role, from, to, direction };
    rows.push(row);
    if (direction === "higher") higher.push(row);
    else if (direction === "lower") lower.push(row);
    else if (direction === "different") differs.push(row);
  }
  let classification = null;
  if (kind === "gpu" && none && current) classification = "added";
  else if (!known) classification = null;
  else if (!comparable) classification = "alternative";
  else if (higher.length && !lower.length) classification = "potential-upgrade";
  else if (higher.length && lower.length) classification = "alternative";
  else if (!higher.length && !lower.length && differs.length) classification = "alternative";
  return { rows, higher, lower, same, differs, known, comparable, classification, summary: comparisonSummary(kind, classification, { higher, lower, same, differs, comparable }) };
}

function comparisonSummary(kind, classification, { higher, lower, same, differs, comparable }) {
  const name = ROLE_NAME[kind];
  const ch = (rows) => listText(rows.map((r) => `${lc(r.label)} ${r.from} → ${r.to}`));
  const extra = differs.length ? ` Also different: ${ch(differs)}.` : "";
  switch (classification) {
    case "added": return `Adds a dedicated ${name} where you have none.`;
    case "potential-upgrade": return `Potential upgrade: higher published ${ch(higher)}.${extra} Higher specifications don't by themselves show better real-world performance.`;
    case "alternative":
      if (!comparable) return `Alternative: your current ${name}'s published specifications aren't known, so the two can't be compared.`;
      if (higher.length) return `Alternative, not a confirmed upgrade: higher published ${ch(higher)}, but lower ${ch(lower)}.${extra}`;
      return `Alternative, not a confirmed upgrade: the same ${listText(same.map((r) => `${lc(r.label)} (${r.value})`))}, with different ${ch(differs)}. It isn't shown to be faster.`;
    default: return null;
  }
}

/** Appearance of a catalog entry against the visitor's preference. */
function appearanceOf(entry, prefs) {
  const want = prefs.appearance || {};
  const out = { matches: [], mismatches: [], unknown: [] };
  if (!entry || (!want.finish && !want.rgb)) return out;
  const name = `${entry.manufacturer} ${entry.model}`;
  const a = entry.appearance || {};
  if (want.finish) {
    const f = a.finish ? a.finish.v : null;
    if (!f) out.unknown.push(`${name}: colour not documented`);
    else if (f.includes(want.finish)) out.matches.push(`${name} is ${want.finish}`);
    else out.mismatches.push(`${name} is ${f.join("/")}, not ${want.finish}`);
  }
  if (want.rgb === "yes" || want.rgb === "no") {
    const r = a.rgb ? a.rgb.v : null;
    if (r === null) out.unknown.push(`${name}: RGB lighting not documented`);
    else if (r === (want.rgb === "yes")) out.matches.push(`${name} ${r ? "has" : "has no"} RGB lighting`);
    else out.mismatches.push(`${name} ${r ? "has" : "has no"} RGB lighting`);
  }
  return out;
}

function mergeAppearance(list) {
  const out = { matches: [], mismatches: [], unknown: [] };
  for (const a of list) for (const k of Object.keys(out)) out[k].push(...a[k]);
  out.net = out.matches.length - out.mismatches.length;
  return out;
}

/**
 * Prices are only the visitor's, in US dollars. The result is a subtotal of the parts the visitor has
 * priced. It never includes shipping, taxes or parts outside the catalog, so it is never a complete
 * build cost, even when every listed part is priced.
 *  subtotal          sum of the entered prices (quantities applied)
 *  total             the subtotal when every listed part is priced, else null (kept for ordering)
 *  pricedItems       [{ label, qty, each, amount }]
 *  missing           unpriced catalog parts and requirements outside the catalog
 *  unpricedRequired  the unpriced items this plan can't do without (co-replacements and requirements)
 *  possibleExtras    parts the plan may need that weren't checked (e.g. a cooler that wasn't entered)
 *  remainingBudget   budget minus subtotal (negative when over), or null without a budget
 *  withinBudget      true/false only when every listed part is priced
 *  overBudget        true as soon as the priced parts alone exceed the budget
 */
function pricing(changes, requirements, prices, budget, possibleExtras = []) {
  const missing = [];
  const unpricedRequired = [];
  const pricedItems = [];
  let subtotal = 0;
  for (const c of changes) {
    const qty = Array.isArray(c.part) ? c.part.length : 1;
    const id = first(c.part).id;
    const p = id ? prices[id] : undefined;
    const label = labelOf(c.role, c.part);
    if (typeof p === "number" && Number.isFinite(p) && p >= 0) { subtotal += p * qty; pricedItems.push({ label, qty, each: p, amount: p * qty }); }
    else { missing.push(label); if (c.required) unpricedRequired.push(label); }
  }
  for (const r of requirements) { missing.push(r.item); unpricedRequired.push(r.item); }
  const round = (n) => Math.round(n * 100) / 100;
  subtotal = round(subtotal);
  const fullyPriced = missing.length === 0;
  const hasBudget = typeof budget === "number" && budget > 0;
  return {
    subtotal,
    total: fullyPriced ? subtotal : null,
    partialTotal: subtotal,
    pricedItems,
    pricedCount: pricedItems.length,
    itemCount: pricedItems.length + missing.length,
    missing,
    unpricedRequired,
    possibleExtras,
    fullyPriced,
    budget: hasBudget ? budget : null,
    remainingBudget: hasBudget ? round(budget - subtotal) : null,
    withinBudget: fullyPriced && hasBudget ? subtotal <= budget : null,
    overBudget: hasBudget ? subtotal > budget : false
  };
}

/** Whether a BIOS update needed before the new processor works can actually be done, and how. */
function biosUpdatePath(currentReport, newBuild, check) {
  const mb = newBuild.motherboard;
  const flashback = mb && mb.fields && mb.fields.biosFlashback ? mb.fields.biosFlashback.v : null;
  const min = (check.evidence.find((e) => e.fieldLabel === "Minimum BIOS for this CPU") || {}).value;
  const steps = [`Update the motherboard's BIOS to version ${min || "the required version"} or later before installing the new processor.`];
  if (flashback === true) { steps.push("This board can update its BIOS without a working processor (BIOS FlashBack), following the board maker's instructions."); return steps; }
  // Updating with the current processor only works if that processor runs on the installed BIOS.
  const listed = currentReport.by["board-cpu-support"], running = currentReport.by["bios-requirement"];
  if (listed && listed.status === STATUS.COMPATIBLE && running && running.status === STATUS.COMPATIBLE) { steps.push("Do the update with your current processor installed, then swap processors."); return steps; }
  return null; // no documented way to update: the plan is dropped
}

// ---------------------------------------------------------------------------
// Resolving a candidate into a complete, checked plan
// ---------------------------------------------------------------------------
/**
 * Compatibility confidence comes first, for every priority: items still to verify (a required BIOS
 * update counts as one), then results that rely on the visitor's own entries. Preferences only
 * order plans with the same confidence, so a better look never moves a plan with more open
 * compatibility items ahead.
 */
export function confidenceKey(plan) {
  return [plan.open.length + (plan.biosSteps ? 1 : 0), (plan.fromEntries || []).length];
}

function rankKeys(plan, prefs) {
  const t = plan.addressesTargets ? 0 : 1;
  const [open, entries] = confidenceKey(plan);
  const extra = plan.changes.filter((c) => c.required).length + plan.requirements.length + (plan.kind === "platform" ? 1 : 0);
  const look = -plan.appearance.net;
  const budget = plan.price.withinBudget === true ? 0 : plan.price.fullyPriced && !plan.price.overBudget ? 1 : plan.price.overBudget ? 3 : 2;
  const cls = plan.classification === "alternative" ? 1 : 0;
  const prefsOrder = prefs.priority === "appearance" ? [look, extra, budget] : [extra, look, budget];
  return [t, open, entries, ...prefsOrder, cls];
}

export function comparePlans(a, b, prefs) {
  const ka = rankKeys(a, prefs), kb = rankKeys(b, prefs);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return a.title.localeCompare(b.title, "en", { numeric: true }) || a.id.localeCompare(b.id);
}

/**
 * Turn chosen changes into a plan, adding required co-replacements, or return null (reason) when
 * no compatible plan exists.
 */
function resolve(ctx, primary, baseChanges, kind) {
  const { build, catalog, prefs, today, currentReport } = ctx;
  let changes = baseChanges.map((c) => ({ ...c }));
  const requirements = [];
  const reasons = [];
  let dropCooler = false;
  let next = applyChanges(build, changes);
  let report = evaluate(next, today);

  // CPU cooler: not in the catalog, so a cooler that no longer fits becomes a stated requirement.
  const cool = report.by["cpu-cooler"];
  if (cool && cool.status === STATUS.INCOMPATIBLE) {
    dropCooler = true;
    requirements.push({ role: "cooler", item: "A CPU cooler for the new processor (not in our catalog)", why: cool.message });
    next = applyChanges(build, changes, { dropCooler });
    report = evaluate(next, today);
  }

  // Memory and power supply co-replacements, chosen from the catalog.
  for (const [role, ids] of [["memory", MEMORY_CHECKS], ["psu", PSU_CHECKS]]) {
    let failing = conflicts(report).filter((c) => ids.includes(c.id));
    if (role === "memory" && kind === "platform" && !build.memory)
      failing = [{ title: "Memory", message: `Your memory wasn't entered; ${val(next.motherboard, "socket")} motherboards like this one take ${val(next.motherboard, "memoryType") || "memory of an unknown type"}, so a kit is included.` }];
    if (!failing.length || changes.some((c) => c.role === role)) continue;
    const options = [];
    for (const entry of catalog.list(role)) {
      const part = role === "memory" ? [catalogPart(entry)] : catalogPart(entry);
      const trial = applyChanges(next, [{ role, part }]);
      const r = evaluate(trial, today);
      if (conflicts(r).some((c) => ids.includes(c.id))) continue;
      options.push({ entry, part, report: r });
    }
    if (!options.length) return { dropped: `no catalog ${ROLE_NAME[role]} resolves: ${failing.map((c) => c.title).join(", ")}` };
    const keyed = options.map((o) => ({ ...o, open: openItems(o.report).length, entries: entryBased(o.report).length, look: -appearanceOf(o.entry, prefs).matches.length + appearanceOf(o.entry, prefs).mismatches.length,
      priced: typeof ctx.prices[o.entry.id] === "number" ? ctx.prices[o.entry.id] : Infinity, name: `${o.entry.manufacturer} ${o.entry.model}` }));
    keyed.sort((a, b) => a.open - b.open || a.entries - b.entries || (prefs.priority === "performance" ? 0 : a.look - b.look) || a.priced - b.priced || a.name.localeCompare(b.name, "en", { numeric: true }));
    const pick = keyed[0];
    changes.push({ role, part: pick.part, required: true, from: labelOf(role, build[role]), to: pick.name, why: failing[0].message,
      alternatives: keyed.slice(1, 4).map((k) => k.name) });
    if (!(role === "memory" && kind === "platform")) reasons.push(`${ROLE_NAME[role][0].toUpperCase() + ROLE_NAME[role].slice(1)} also changes: ${failing.map((c) => c.message).join(" ")}`);
    next = applyChanges(build, changes, { dropCooler });
    report = evaluate(next, today);
  }

  // Remaining conflicts drop the plan, except a BIOS update with a documented update path.
  let biosSteps = null;
  for (const c of conflicts(report)) {
    if (c.id === "bios-requirement" && c.reasonKind === REASON.UPDATE_REQUIRED) {
      biosSteps = biosUpdatePath(currentReport, next, c);
      if (biosSteps) continue;
      return { dropped: "a BIOS update is required and there is no documented way to do it without a supported processor" };
    }
    return { dropped: `${c.title}: ${c.message}` };
  }

  const notes = [];
  const newBoard = changes.some((c) => c.role === "motherboard");
  const bios = report.by["bios-requirement"];
  if (newBoard && bios && bios.reasonKind === REASON.SETUP_DEPENDENT) {
    bios.message = `${next.cpu.label} needs BIOS version ${(bios.evidence[0] || {}).value} or later on ${next.motherboard.label}. A new board's installed BIOS version can't be known in advance.`;
    bios.action = `Ask the seller which BIOS version is installed, or plan to update it. ${val(next.motherboard, "biosFlashback") === true ? "This board can update its BIOS without a processor (BIOS FlashBack)." : "This board's documentation doesn't list a way to update without a supported processor."}`;
  }
  const possibleExtras = [];
  if (kind === "platform" && !build.cooler) possibleExtras.push(`a CPU cooler that supports ${val(next.cpu, "socket")}, if your current one doesn't (it wasn't entered)`);
  if (kind === "platform" && !build.cooler) notes.push(`Your CPU cooler wasn't entered, so whether it supports ${val(next.cpu, "socket")} wasn't checked. Confirm with the cooler maker, or add your cooler above.`);
  if (kind === "platform" && !build.case) notes.push("Your case wasn't entered, so the new motherboard's size wasn't checked against it.");

  const appearance = mergeAppearance(changes.map((c) => appearanceOf(catalog.get(first(c.part).id), prefs)));
  const price = pricing(changes, requirements, ctx.prices, prefs.budget, possibleExtras);
  const targets = prefs.targets && prefs.targets.length ? prefs.targets : null;
  const addressesTargets = !targets || changes.some((c) => targets.includes(c.role) && !c.required) || (kind === "platform" && targets.includes("cpu"));
  const open = openItems(report);
  const comparisons = changes.filter((c) => SPEC_DIFFS[c.role]).map((c) => ({ role: c.role, to: c.to, ...specComparison(c.role, build[c.role], c.part) }));
  const title = kind === "platform"
    ? `New platform: ${changes.find((c) => c.role === "cpu").to}`
    : `${ROLE_NAME[primary][0].toUpperCase() + ROLE_NAME[primary].slice(1)}: ${changes.find((c) => c.role === primary).to}`;

  const why = [];
  const asked = changes.filter((c) => targets && targets.includes(c.role) && !c.required).map((c) => ROLE_NAME[c.role]);
  if (asked.length && prefs.chosenTargets && prefs.chosenTargets.length) why.push(`You asked to upgrade the ${asked.join(" and ")}.`);
  else if (asked.length && prefs.slow && prefs.slow.length) why.push(`You said ${prefs.slow.map((s) => SLOW_AREAS[s].label.toLowerCase()).join(" and ")} feel${prefs.slow.length > 1 ? "" : "s"} slow, so ${asked.join(" and ")} options are included.`);
  for (const cmp of comparisons.filter((x) => !changes.find((c) => c.role === x.role).required)) if (cmp.summary) why.push(cmp.summary);
  const lead = comparisons.find((x) => x.role === (kind === "platform" ? "cpu" : primary));
  if (kind === "platform") why.push(...ctx.platformWhy(next));
  why.push(...reasons);
  if (appearance.matches.length) why.push(`Matches your appearance preference: ${appearance.matches.join("; ")}.`);

  return {
    plan: {
      id: changes.map((c) => `${c.role}:${first(c.part).id}`).join("+"),
      kind, primary, title,
      classification: lead ? lead.classification : null,
      changes: changes.map((c) => ({ role: c.role, roleName: ROLE_NAME[c.role], from: c.from, to: c.to, id: first(c.part).id, qty: Array.isArray(c.part) ? c.part.length : 1, required: !!c.required, why: c.why || null, alternatives: c.alternatives || [] })),
      requirements, biosSteps, notes, why, comparisons, appearance, price, addressesTargets,
      report, verdict: report.verdict,
      open: open.map(brief),
      fromEntries: entryBased(report).map(brief),
      label: planLabel(report, biosSteps)
    }
  };
}

/** The plan's headline status: never more confident than the engine's verdict for the new build. */
export function planLabel(report, biosSteps) {
  const v = report.verdict;
  if (v.status === STATUS.COMPATIBLE) return { status: STATUS.COMPATIBLE, text: "Compatible on manufacturer data" };
  if (v.status === STATUS.INCOMPATIBLE && biosSteps) {
    // The BIOS update is a step the visitor has to take, so this is never shown as Compatible.
    const rest = summarize(report.checks.filter((c) => c.id !== "bios-requirement"));
    const after = rest.status === STATUS.COMPATIBLE ? "then the other checks pass on manufacturer data" : rest.provisional ? "then provisionally compatible based on your entries" : "other items still need verification";
    return { status: STATUS.VERIFY, text: `Needs Verification · BIOS update required first; ${after}`, biosUpdate: true };
  }
  if (v.provisional) return { status: STATUS.VERIFY, text: "Needs Verification · provisionally compatible based on your entries" };
  return { status: v.status, text: v.label };
}

// ---------------------------------------------------------------------------
// Candidate generation
// ---------------------------------------------------------------------------
export function recommend(build, catalog, prefs = {}, options = {}) {
  const today = options.today;
  const slow = (prefs.slow || []).filter((s) => SLOW_AREAS[s]);
  const chosen = (prefs.targets || []).filter((t) => UPGRADE_ROLES.includes(t));
  const p = {
    chosenTargets: chosen,
    slow,
    targets: chosen.length ? chosen : [...new Set(slow.flatMap((s) => SLOW_AREAS[s].roles))].filter((t) => UPGRADE_ROLES.includes(t)),
    priority: PRIORITIES.includes(prefs.priority) ? prefs.priority : "balance",
    scope: SCOPES.includes(prefs.scope) ? prefs.scope : "drop-in",
    appearance: prefs.appearance || {},
    budget: typeof prefs.budget === "number" && prefs.budget > 0 ? prefs.budget : null
  };
  const prices = prefs.prices || {};
  const notices = [];
  const out = { plans: [], notices, considered: 0, excluded: [], status: "ok", prefs: p };

  if (!build.cpu || !build.motherboard) {
    out.status = "need-parts";
    notices.push("Add at least your current processor and motherboard to get upgrade plans.");
    return out;
  }
  const currentReport = evaluate(build, today);
  const ctx = { build, catalog, prefs: p, prices, today, currentReport, platformWhy: () => [] };
  const roles = p.targets.length ? p.targets : ["cpu", "gpu", "memory"];
  const candidates = [];
  const missingRoles = [];

  // Drop-in swaps: one part at a time, on the current motherboard.
  for (const role of roles) {
    if (!build[role]) { missingRoles.push(role); continue; }
    const socket = val(build.motherboard, "socket");
    for (const entry of catalog.list(role)) {
      if (first(build[role]) && first(build[role]).id === entry.id) continue;
      if (role === "cpu" && socket && entry.specs.socket && entry.specs.socket.v !== socket) continue; // other sockets are platform plans
      const boardMem = val(build.motherboard, "memoryType");
      if (role === "memory" && boardMem && entry.specs.type && entry.specs.type.v !== boardMem) continue; // the board can't take it
      const part = role === "memory" ? [catalogPart(entry)] : catalogPart(entry);
      const cmp = specComparison(role, build[role], part);
      if (!cmp.classification) continue; // no verified difference, or only lower headline values
      candidates.push({ primary: role, kind: "drop-in", changes: [{ role, part, from: labelOf(role, build[role]), to: `${entry.manufacturer} ${entry.model}` }] });
    }
  }
  if (missingRoles.length) notices.push(`Add your current ${missingRoles.map((r) => ROLE_NAME[r]).join(" and ")} above to get suggestions for ${missingRoles.length > 1 ? "them" : "it"}.`);

  // Platform plans: a processor for another socket with a motherboard for it; memory follows if needed.
  if (p.scope === "platform") {
    const socket = val(build.motherboard, "socket");
    const curMem = build.memory ? val(first(build.memory), "type") : null;
    ctx.platformWhy = (next) => {
      const s = val(next.motherboard, "socket");
      const lines = [`A platform change: the processor, motherboard${next.memory !== build.memory ? " and memory" : ""} are replaced together because ${s} processors only fit ${s} motherboards.`];
      const newMem = val(next.motherboard, "memoryType");
      if (curMem && newMem && curMem !== newMem) lines.push(`Your ${curMem} memory can't be used: ${s} motherboards take ${newMem}.`);
      return lines;
    };
    for (const cpuEntry of catalog.list("cpu")) {
      const cpuSocket = cpuEntry.specs.socket && cpuEntry.specs.socket.v;
      if (!cpuSocket || cpuSocket === socket) continue;
      const cpu = catalogPart(cpuEntry);
      const cmp = specComparison("cpu", build.cpu, cpu);
      if (!cmp.classification) continue;
      // Best motherboard for this processor (fewest open items, then appearance and price); others listed as alternatives.
      const boards = [];
      for (const boardEntry of catalog.list("motherboard")) {
        if (!boardEntry.specs.socket || boardEntry.specs.socket.v !== cpuSocket) continue;
        const r = resolve(ctx, "cpu", [
          { role: "cpu", part: cpu, from: labelOf("cpu", build.cpu), to: `${cpuEntry.manufacturer} ${cpuEntry.model}` },
          { role: "motherboard", part: catalogPart(boardEntry), required: true, from: labelOf("motherboard", build.motherboard), to: `${boardEntry.manufacturer} ${boardEntry.model}`,
            why: `${cpuEntry.model} uses socket ${cpuSocket}; your motherboard has socket ${socket}.` }
        ], "platform");
        out.considered++;
        if (r.plan) boards.push(r.plan); else out.excluded.push({ title: `${cpuEntry.model} + ${boardEntry.model}`, reason: r.dropped });
      }
      if (!boards.length) continue;
      boards.sort((a, b) => comparePlans(a, b, p));
      const best = boards[0];
      const mb = best.changes.find((c) => c.role === "motherboard");
      mb.alternatives = boards.slice(1, 4).map((x) => x.changes.find((c) => c.role === "motherboard").to);
      candidates.push({ resolved: best });
    }
  } else if (roles.includes("cpu")) {
    notices.push("Processors for a different socket need a new motherboard (and often new memory). Choose \"Allow a new platform\" to include them.");
  }

  // Resolve drop-in candidates.
  const plans = [];
  for (const c of candidates) {
    if (c.resolved) { plans.push(c.resolved); continue; }
    out.considered++;
    const r = resolve(ctx, c.primary, c.changes, c.kind);
    if (r.plan) plans.push(r.plan); else out.excluded.push({ title: c.changes[0].to, reason: r.dropped });
  }

  // Order, then keep variety: the best plan of each kind of change (processor, graphics card,
  // memory, power supply, new platform) first, then the rest in order, up to five.
  plans.sort((a, b) => comparePlans(a, b, p));
  const groupOfPlan = (pl) => (pl.kind === "platform" ? "platform" : pl.primary);
  const seen = new Set();
  for (const pl of plans) {
    if (out.plans.length >= MAX_PLANS) break;
    if (seen.has(groupOfPlan(pl))) continue;
    seen.add(groupOfPlan(pl));
    out.plans.push(pl);
  }
  for (const pl of plans) { if (out.plans.length >= MAX_PLANS) break; if (!out.plans.includes(pl)) out.plans.push(pl); }
  out.plans.sort((a, b) => comparePlans(a, b, p));

  if (!out.plans.length) {
    out.status = "none";
    const existing = conflicts(currentReport).filter((c) => c.reasonKind !== REASON.UPDATE_REQUIRED);
    if (existing.length) notices.push(`Your current parts already have a conflict that every option keeps: ${existing.map((c) => c.title).join(", ")}. Resolve it in the compatibility results first.`);
    else notices.push("No catalog part passes every check as an upgrade for these parts. The catalog is small, so this doesn't mean no upgrade exists.");
  } else if (out.plans.length < 3) notices.push(`Only ${out.plans.length} plan${out.plans.length > 1 ? "s" : ""} could be built from the catalog for these parts and preferences. No options were invented to fill the list.`);
  if (p.priority === "performance" || out.plans.length) notices.push(PERFORMANCE_NOTICE);
  if (p.budget) notices.push("Your budget is compared with the subtotal of the prices you enter. Shipping, taxes and any unpriced parts aren't included, so the final cost will be higher.");
  if (p.budget && out.plans.some((pl) => !pl.price.fullyPriced)) notices.push("A plan only counts as within budget once every part in it is priced.");
  return out;
}
