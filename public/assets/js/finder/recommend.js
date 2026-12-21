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
//  - Prices are only those the visitor enters. A plan with any unpriced part is "not fully priced"
//    and never counts as within budget.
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

// Published specifications compared for each kind. "higher" marks the ones whose higher value counts
// as an improvement for the no-downgrade filter. Nothing is weighted or combined into a score.
const SPEC_DIFFS = {
  cpu: [["cores", "Cores", true], ["threads", "Threads", true], ["boostClockGHz", "Max boost clock", true, " GHz"], ["l3CacheMB", "L3 cache", true, " MB"],
    ["officialMemorySpeedMTs", "Official memory speed", false, " MT/s"], ["integratedGraphics", "Integrated graphics", false]],
  gpu: [["memoryGB", "Video memory", true, " GB"], ["memoryType", "Video memory type", false], ["boardPowerW", "Board power", false, " W"], ["lengthMm", "Length", false, " mm"]],
  memory: [["totalGB", "Total capacity", true, " GB"], ["ratedSpeedMTs", "Rated speed", true, " MT/s"], ["type", "Type", false]],
  psu: [["wattage", "Wattage", true, " W"], ["pcieConnectors", "PCIe power connectors", true], ["epsConnectors", "CPU power connectors", true]]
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
const display = (v, unit = "") => (v === null || v === undefined ? "unknown" : typeof v === "boolean" ? (v ? "yes" : "no") : `${v}${unit}`);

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

const conflicts = (report) => report.checks.filter((c) => c.status === STATUS.INCOMPATIBLE);
// Critical checks that couldn't be confirmed, and those that passed only on the visitor's entries.
const openItems = (report) => report.checks.filter((c) => c.critical && c.reasonKind !== REASON.NOT_APPLICABLE && (c.status === STATUS.VERIFY || c.status === STATUS.NOT_CHECKED));
const entryBased = (report) => report.checks.filter((c) => c.critical && c.status === STATUS.COMPATIBLE && (c.basis === "user" || c.basis === "mixed"));
const brief = (c) => ({ id: c.id, title: c.title, status: c.status, label: c.label, message: c.message, action: c.action });

/** Fact list comparing a new part with the current one; improved = at least one "higher" spec is higher. */
export function specComparison(kind, current, next) {
  const rows = [];
  let improved = false, comparable = false, known = false;
  for (const [field, label, higher, unit = ""] of SPEC_DIFFS[kind] || []) {
    const a = kind === "memory" && field === "totalGB" ? memTotal(current) : current && !first(current).none ? val(first(current), field) : null;
    const b = kind === "memory" && field === "totalGB" ? memTotal(next) : val(first(next), field);
    if (b === null || b === undefined) continue;
    if (higher) known = true;
    if (a !== null && a !== undefined && higher) comparable = true;
    if (higher && a !== null && a !== undefined && typeof b === "number" && b > a) improved = true;
    if (a === b) continue;
    rows.push({ field, label, from: display(a, unit), to: display(b, unit), higher: !!(higher && typeof a === "number" && typeof b === "number" && b > a) });
  }
  // Adding a graphics card where there is none is a change the visitor can ask for.
  if (kind === "gpu" && current && first(current).none) { improved = true; comparable = true; }
  return { rows, improved, comparable, known };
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

/** Prices are only the visitor's. Returns total (when every part is priced), the unpriced items and budget fit. */
function pricing(changes, requirements, prices, budget) {
  const missing = [];
  let total = 0;
  for (const c of changes) {
    const qty = Array.isArray(c.part) ? c.part.length : 1;
    const id = first(c.part).id;
    const p = id ? prices[id] : undefined;
    if (typeof p === "number" && Number.isFinite(p) && p >= 0) total += p * qty;
    else missing.push(labelOf(c.role, c.part));
  }
  for (const r of requirements) missing.push(r.item);
  const fullyPriced = missing.length === 0;
  const hasBudget = typeof budget === "number" && budget > 0;
  return {
    total: fullyPriced ? Math.round(total * 100) / 100 : null,
    partialTotal: Math.round(total * 100) / 100,
    missing,
    fullyPriced,
    withinBudget: fullyPriced && hasBudget ? total <= budget : null,
    overBudget: fullyPriced && hasBudget ? total > budget : false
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
function rankKeys(plan, prefs) {
  const t = plan.addressesTargets ? 0 : 1;
  const open = plan.open.length;
  const extra = plan.changes.filter((c) => c.required).length + plan.requirements.length + (plan.kind === "platform" ? 1 : 0);
  const look = -plan.appearance.net;
  const budget = plan.price.withinBudget === true ? 0 : plan.price.fullyPriced && !plan.price.overBudget ? 1 : plan.price.overBudget ? 3 : 2;
  const order = prefs.priority === "appearance" ? [t, look, open, extra, budget]
    : prefs.priority === "performance" ? [t, open, extra, look, budget]
      : [t, open, look, extra, budget];
  return order;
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
    const keyed = options.map((o) => ({ ...o, open: openItems(o.report).length, look: -appearanceOf(o.entry, prefs).matches.length + appearanceOf(o.entry, prefs).mismatches.length,
      priced: typeof ctx.prices[o.entry.id] === "number" ? ctx.prices[o.entry.id] : Infinity, name: `${o.entry.manufacturer} ${o.entry.model}` }));
    keyed.sort((a, b) => a.open - b.open || (prefs.priority === "performance" ? 0 : a.look - b.look) || a.priced - b.priced || a.name.localeCompare(b.name, "en", { numeric: true }));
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
  if (kind === "platform" && !build.cooler) notes.push(`Your CPU cooler wasn't entered, so whether it supports ${val(next.cpu, "socket")} wasn't checked. Confirm with the cooler maker, or add your cooler above.`);
  if (kind === "platform" && !build.case) notes.push("Your case wasn't entered, so the new motherboard's size wasn't checked against it.");

  const appearance = mergeAppearance(changes.map((c) => appearanceOf(catalog.get(first(c.part).id), prefs)));
  const price = pricing(changes, requirements, ctx.prices, prefs.budget);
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
  for (const cmp of comparisons.filter((x) => !changes.find((c) => c.role === x.role).required)) {
    const up = cmp.rows.filter((r) => r.higher);
    if (up.length) why.push(`Higher published specs for the ${ROLE_NAME[cmp.role]}: ${up.map((r) => `${r.label.replace(/^[A-Z][a-z]/, (m) => m.toLowerCase())} ${r.from} → ${r.to}`).join(", ")}.`);
    else if (!cmp.comparable) why.push(`Your current ${ROLE_NAME[cmp.role]}'s specifications weren't available, so they couldn't be compared.`);
  }
  if (kind === "platform") why.push(...ctx.platformWhy(next));
  why.push(...reasons);
  if (appearance.matches.length) why.push(`Matches your appearance preference: ${appearance.matches.join("; ")}.`);

  return {
    plan: {
      id: changes.map((c) => `${c.role}:${first(c.part).id}`).join("+"),
      kind, primary, title,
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
      if (!cmp.known || (cmp.comparable && !cmp.improved)) continue; // nothing to show, or no published headline spec is higher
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
      if (!cmp.known || (cmp.comparable && !cmp.improved)) continue;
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
  if (p.budget && out.plans.some((pl) => !pl.price.fullyPriced)) notices.push("Budget only applies to plans where you've entered a price for every part.");
  return out;
}
