// PC Upgrade Finder: the upgrade plans section. Builds the preferences form and renders the
// plans from recommend(). Beginner view first; technical details on request.
import { el, sourceLink, append } from "./dom.js";
import { STATUS_TEXT, formatDate } from "./format.js";
import { SLOW_AREAS, PRIORITIES, CLASSIFICATION_TEXT } from "../recommend.js";
import { pill } from "./results.js";

const TARGETS = [["cpu", "Processor"], ["gpu", "Graphics card"], ["memory", "Memory"], ["psu", "Power supply"]];
const PRIORITY_TEXT = {
  performance: ["Performance", "Focus on the parts you chose, and show their published specifications side by side."],
  balance: ["Balanced", "Fewest things to verify first, then fewest extra parts, then your appearance preference."],
  appearance: ["Appearance", "Among options that are equally verified, parts matching your colour and lighting come first."]
};
const DIRECTION_TEXT = { higher: "Higher published value", lower: "Lower published value", different: "Different capability" };
const KIND_TEXT = { "drop-in": "Drop-in upgrade", platform: "New platform" };
const ROLE_TITLE = { cpu: "Processor", motherboard: "Motherboard", memory: "Memory", gpu: "Graphics card", psu: "Power supply", cooler: "CPU cooler" };

/** Format a visitor-entered amount. No currency is assumed. */
export function money(n) {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
}

function chip(type, name, value, label, checked = false) {
  return el("label", { class: "chip" }, el("input", { type, name, value, checked }), el("span", { text: label }));
}

/** The preferences form. Returns { node, read(), reset() }. Nothing is preselected except the defaults. */
export function preferencesForm() {
  const targets = el("fieldset", { class: "chips field-group" },
    el("legend", {}, "What do you want to upgrade? ", el("span", { class: "optional-sub", text: "(pick any)" })),
    TARGETS.map(([v, l]) => chip("checkbox", "upgrade-target", v, l)));
  const slow = el("fieldset", { class: "chips field-group" },
    el("legend", {}, "What feels slow? ", el("span", { class: "optional-sub", text: "(optional)" })),
    Object.entries(SLOW_AREAS).map(([v, a]) => chip("checkbox", "upgrade-slow", v, a.label)),
    el("p", { class: "hint", id: "slow-hint", text: "If you haven't picked parts above, this decides which parts we look at. It doesn't rank anything." }));
  const priority = el("fieldset", { class: "radio-list" },
    el("legend", { text: "What matters most?" }),
    PRIORITIES.map((p) => el("label", { class: "radio" },
      el("input", { type: "radio", name: "upgrade-priority", value: p, checked: p === "balance" }),
      el("span", {}, el("strong", { text: PRIORITY_TEXT[p][0] }), el("span", { class: "radio-sub", text: PRIORITY_TEXT[p][1] })))));
  const scope = el("fieldset", { class: "radio-list" },
    el("legend", { text: "How big a change?" }),
    el("label", { class: "radio" }, el("input", { type: "radio", name: "upgrade-scope", value: "drop-in", checked: true }),
      el("span", {}, el("strong", { text: "Keep my motherboard" }), el("span", { class: "radio-sub", text: "Parts that fit your current system." }))),
    el("label", { class: "radio" }, el("input", { type: "radio", name: "upgrade-scope", value: "platform" }),
      el("span", {}, el("strong", { text: "Allow a new platform" }), el("span", { class: "radio-sub", text: "Also consider a new processor, motherboard and memory together." }))));
  const finish = el("select", { id: "pref-finish" },
    [["", "No preference"], ["black", "Black"], ["white", "White"], ["silver", "Silver"]].map(([v, l]) => el("option", { value: v, text: l })));
  const rgb = el("select", { id: "pref-rgb" },
    [["", "No preference"], ["yes", "With RGB lighting"], ["no", "Without RGB lighting"]].map(([v, l]) => el("option", { value: v, text: l })));
  const look = el("fieldset", { class: "field-group" },
    el("legend", { text: "Appearance (optional)" }),
    el("div", { class: "subfields" },
      el("div", { class: "subfield" }, el("label", { for: "pref-finish", text: "Colour" }), finish),
      el("div", { class: "subfield" }, el("label", { for: "pref-rgb", text: "Lighting" }), rgb)),
    el("p", { class: "hint", text: "Only colours and lighting the maker documents are matched. Many parts don't document them." }));
  const budget = el("input", { type: "number", id: "pref-budget", min: "0", step: "any", inputmode: "decimal", "aria-describedby": "budget-hint" });
  const budgetField = el("div", { class: "field" },
    el("label", { for: "pref-budget", text: "Budget (optional)" }), budget,
    el("p", { class: "hint", id: "budget-hint", text: "Any currency. Plans are only compared with it once you've entered a price for every part in them." }));

  const node = el("form", { class: "finder-form upgrade-form card", id: "upgrade-form", novalidate: true, "aria-labelledby": "upgrade-form-title" },
    el("h3", { class: "sub-title", id: "upgrade-form-title", text: "Your preferences" }),
    targets, slow, priority, scope, look, budgetField);
  node.addEventListener("submit", (e) => e.preventDefault());

  const checked = (name) => [...node.querySelectorAll(`input[name=${name}]:checked`)].map((i) => i.value);
  return {
    node,
    read() {
      const b = budget.value.trim() === "" ? null : Number(budget.value);
      return {
        targets: checked("upgrade-target"),
        slow: checked("upgrade-slow"),
        priority: checked("upgrade-priority")[0] || "balance",
        scope: checked("upgrade-scope")[0] || "drop-in",
        appearance: { finish: finish.value || null, rgb: rgb.value || null },
        budget: Number.isFinite(b) && b > 0 ? b : null
      };
    },
    reset() {
      node.reset();
    }
  };
}

const planDomId = (plan) => "plan-" + plan.id.replace(/[^a-z0-9-]+/gi, "_");

function changeList(plan) {
  const items = plan.changes.map((c) => el("li", { class: "plan-change", dataset: { role: c.role, required: String(c.required) } },
    el("p", { class: "plan-change-head" },
      el("span", { class: "plan-change-role", text: ROLE_TITLE[c.role] }),
      c.required ? el("span", { class: "tag tag-required", text: "Needed with this upgrade" }) : null),
    el("p", { class: "plan-change-part" }, el("strong", { text: c.qty > 1 ? `${c.qty}× ${c.to}` : c.to })),
    el("p", { class: "plan-change-from", text: c.from ? `Replaces ${c.from}` : "Adds a part you don't have" }),
    c.required && c.why ? el("p", { class: "plan-change-why", text: c.why }) : null));
  for (const r of plan.requirements) items.push(el("li", { class: "plan-change", dataset: { role: r.role, required: "true" } },
    el("p", { class: "plan-change-head" }, el("span", { class: "plan-change-role", text: ROLE_TITLE[r.role] || r.role }), el("span", { class: "tag tag-required", text: "Also needed" })),
    el("p", { class: "plan-change-part" }, el("strong", { text: r.item })),
    el("p", { class: "plan-change-why", text: r.why })));
  return el("ul", { class: "plan-changes", "aria-label": "What this plan changes" }, items);
}

/** "Add your case and CPU cooler above to run these checks." from the engine's "Add the X to run this check." messages. */
function addText(waiting) {
  const parts = [...new Set(waiting.flatMap((o) => { const m = /^Add the (.+) to run this check\.$/.exec(o.message); return m ? m[1].split(" and ") : []; }))];
  if (!parts.length) return [...new Set(waiting.map((o) => o.message))].join(" ");
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `Add your ${list} above to run ${waiting.length > 1 ? "these checks" : "this check"}.`;
}

function verifyList(plan) {
  if (!plan.open.length && !plan.fromEntries.length) return el("p", { class: "plan-verified", text: "Every important check passed on manufacturer data." });
  // Checks waiting only for a part the visitor hasn't entered are summarized in one line.
  const waiting = plan.open.filter((o) => o.status === "not-checked");
  const unknown = plan.open.filter((o) => o.status !== "not-checked");
  return el("div", { class: "plan-verify" },
    plan.open.length ? el("p", { class: "check-subhead", text: `Still to verify (${plan.open.length})` }) : null,
    unknown.length ? el("ul", { class: "plan-verify-list" }, unknown.map((o) => el("li", {}, el("strong", { text: `${o.title}: ` }), o.message, o.action ? el("span", { class: "plan-verify-action", text: ` ${o.action}` }) : null))) : null,
    waiting.length ? el("p", { class: "plan-waiting" }, el("strong", { text: "Not checked yet: " }),
      `${waiting.map((o) => o.title).join(", ")}. ${addText(waiting)}`) : null,
    plan.fromEntries.length ? el("p", { class: "plan-entries" },
      el("span", { class: "tag tag-user", text: "Based on your entries" }),
      ` ${plan.fromEntries.map((c) => c.title).join(", ")}: passed using details you typed in. Confirm them before buying.`) : null);
}

function priceBlock(plan, prices, budget) {
  const p = plan.price;
  const priceable = plan.changes;
  const status = p.fullyPriced
    ? el("p", { class: "plan-price-total" }, el("strong", { text: `Total: ${money(p.total)}` }),
      budget ? el("span", { class: `plan-budget ${p.withinBudget ? "is-within" : "is-over"}`, text: p.withinBudget ? ` · within your budget of ${money(budget)}` : ` · ${money(p.total - budget)} over your budget of ${money(budget)}` }) : null)
    : el("p", { class: "plan-price-missing" }, el("strong", { text: "Not fully priced. " }),
      `Enter prices for ${p.missing.join(", ")}${plan.requirements.length ? " (parts outside our catalog can't be priced here)" : ""}.`,
      p.partialTotal > 0 ? ` Entered so far: ${money(p.partialTotal)}.` : null);
  const inputs = priceable.map((c) => {
    const id = `${planDomId(plan)}-price-${c.id}`;
    return el("div", { class: "subfield" },
      el("label", { for: id, text: c.qty > 1 ? `${c.to} (each, ×${c.qty})` : c.to }),
      el("input", { type: "number", id, min: "0", step: "any", inputmode: "decimal", value: prices[c.id] !== undefined ? String(prices[c.id]) : "", dataset: { priceFor: c.id } }));
  });
  const details = el("details", { class: "disclosure plan-prices", dataset: { plan: plan.id } },
    el("summary", { text: p.fullyPriced ? "Edit prices" : "Enter prices" }),
    el("div", { class: "disclosure-body" },
      el("p", { class: "hint", text: "Use prices you've found yourself. They stay in this page and apply to every plan with the same part." }),
      el("div", { class: "subfields price-fields" }, inputs)));
  return el("div", { class: "plan-price" }, status, details);
}

function comparisonTable(cmp) {
  if (!cmp.rows.length) return el("p", { class: "hint", text: `${ROLE_TITLE[cmp.role]}: no published specifications differ from your current part, or they aren't known.` });
  return el("div", { class: "table-wrap" }, el("table", { class: "data-table" },
    el("caption", { text: `${ROLE_TITLE[cmp.role]}: published specifications` }),
    el("thead", {}, el("tr", {}, ["Specification", "Now", cmp.to, "Difference"].map((h) => el("th", { scope: "col", text: h })))),
    el("tbody", {}, cmp.rows.map((r) => el("tr", { dataset: { direction: r.direction || "none" } }, el("th", { scope: "row", text: r.label }), el("td", { text: r.from }), el("td", { text: r.to }),
      el("td", { text: DIRECTION_TEXT[r.direction] || (r.kind === "info" ? "For reference" : "Not comparable") }))))));
}

function technicalDetails(plan, catalog, open, onToggle) {
  const checks = plan.report.checks.filter((c) => c.reasonKind !== "not-applicable");
  const sources = plan.changes.map((c) => catalog.get(c.id)).filter(Boolean);
  const details = el("details", { class: "disclosure plan-tech", open: open.has(plan.id) },
    el("summary", { text: "Technical details" }),
    el("div", { class: "disclosure-body" },
      plan.comparisons.map(comparisonTable),
      el("p", { class: "hint", text: "These are published specifications, not measured performance. A higher value doesn't by itself mean the part is faster, and this tool doesn't rank performance." }),
      el("ul", { class: "group-summaries plan-groups", "aria-label": "Checks by area for this plan" }, plan.report.groups.map((g) =>
        el("li", { class: "group-summary", dataset: { group: g.id, status: g.status } },
          el("p", { class: "group-summary-title", text: g.title }), pill(g.status, g.provisional ? STATUS_TEXT[g.status].short : g.label),
          g.provisional ? el("p", { class: "group-summary-note", text: "Provisionally compatible, based on your entries" }) : null))),
      el("p", { class: "check-subhead", text: "Every check on the upgraded build" }),
      el("ul", { class: "plan-checks" }, checks.map((c) => el("li", { class: `check check--${c.status}`, dataset: { check: c.id, status: c.status } },
        el("div", { class: "check-head" }, el("h4", { class: "check-title", text: c.title }), pill(c.status, c.label)),
        el("p", { class: "check-message", text: c.message })))),
      plan.changes.some((c) => c.alternatives.length) ? [
        el("p", { class: "check-subhead", text: "Other catalog options for required parts" }),
        el("ul", { class: "check-notes" }, plan.changes.filter((c) => c.alternatives.length).map((c) => el("li", { text: `${ROLE_TITLE[c.role]}: ${c.alternatives.join("; ")}` })))] : null,
      el("p", { class: "check-subhead", text: "Manufacturer sources" }),
      el("ul", { class: "plan-sources" }, sources.map((e) => el("li", {}, el("strong", { text: `${e.manufacturer} ${e.model}: ` }),
        e.sources.map((s, i) => [i ? " · " : "", sourceLink(s)]),
        el("span", { class: "source-meta", text: `Checked ${formatDate(e.verification.verifiedOn)}` }))))));
  details.addEventListener("toggle", () => onToggle(plan.id, details.open));
  return details;
}

function planCard(plan, i, ctx) {
  const titleId = `${planDomId(plan)}-title`;
  return el("li", { class: `plan card plan--${plan.label.status}`, id: planDomId(plan), dataset: { plan: plan.id, kind: plan.kind, status: plan.label.status, open: String(plan.open.length), classification: plan.classification || "" }, "aria-labelledby": titleId },
    el("div", { class: "plan-head" },
      el("span", { class: "part-step", "aria-hidden": "true", text: String(i + 1) }),
      el("div", { class: "plan-head-text" },
        el("p", { class: "plan-kind" }, el("span", { class: "tag", text: KIND_TEXT[plan.kind] }),
          plan.classification ? el("span", { class: `tag tag-class tag-class--${plan.classification}`, text: CLASSIFICATION_TEXT[plan.classification] }) : null, plan.biosSteps ? el("span", { class: "tag tag-required", text: "BIOS update" }) : null),
        el("h3", { class: "plan-title", id: titleId }, el("span", { class: "visually-hidden", text: `Plan ${i + 1}: ` }), plan.title))),
    el("div", { class: "plan-status" }, pill(plan.label.status, plan.label.text)),
    changeList(plan),
    el("div", { class: "plan-section" },
      el("p", { class: "check-subhead", text: "Why it's suggested" }),
      el("ul", { class: "plan-why" }, plan.why.map((w) => el("li", { text: w })))),
    plan.biosSteps ? el("div", { class: "plan-section" },
      el("p", { class: "check-subhead", text: "BIOS update steps" }),
      el("ol", { class: "plan-why" }, plan.biosSteps.map((s) => el("li", { text: s })))) : null,
    verifyList(plan),
    plan.notes.length ? el("ul", { class: "check-notes plan-notes" }, plan.notes.map((n) => el("li", { text: n }))) : null,
    plan.appearance.mismatches.length || plan.appearance.unknown.length ? el("p", { class: "hint plan-look" },
      [...plan.appearance.mismatches, ...plan.appearance.unknown].join("; ") + ".") : null,
    priceBlock(plan, ctx.prices, ctx.result.prefs.budget),
    technicalDetails(plan, ctx.catalog, ctx.open, ctx.onToggle));
}

/** Render the plans for a recommend() result. ctx: { catalog, prices, open:Set, onToggle } */
export function renderPlans(container, result, ctx) {
  container.replaceChildren();
  const c = { ...ctx, result };
  if (result.status === "need-parts") {
    container.append(el("div", { class: "empty-state" },
      el("h3", { text: "Start with your current PC" }),
      el("p", { text: "Add at least your processor and motherboard in \"Your parts\" above. Plans are built from the parts you already have." }),
      el("a", { class: "btn btn-ghost btn-sm", href: "#parts", text: "Go to your parts" })));
    return;
  }
  append(container, [
    el("ul", { class: "plan-notices", "aria-label": "About these plans" }, result.notices.map((n) => el("li", { class: "notice", text: n })),
      el("li", { class: "notice", text: "Plans come from a small catalog, so good options outside it aren't shown." })),
    result.plans.length ? el("ol", { class: "plans", "aria-label": "Upgrade plans" }, result.plans.map((p, i) => planCard(p, i, c))) : null,
    result.excluded.length ? el("details", { class: "disclosure plan-excluded" },
      el("summary", { text: `Options left out (${result.excluded.length})` }),
      el("div", { class: "disclosure-body" },
        el("p", { class: "hint", text: "These catalog parts were tried with your PC and failed a check, so they aren't suggested." }),
        el("ul", { class: "check-notes" }, result.excluded.map((e) => el("li", {}, el("strong", { text: `${e.title}: ` }), e.reason))))) : null
  ]);
}

