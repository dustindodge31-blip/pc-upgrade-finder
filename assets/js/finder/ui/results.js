// PC Upgrade Finder: renders an engine report (evaluateBuild) as the results panel.
import { el, icon, sourceLink, append } from "./dom.js";
import { STATUS_TEXT, REASON_TEXT, formatValue, fieldMeta, countStatuses, countsText, formatDate } from "./format.js";
import { STATUS, REASON } from "../rules/util.js";
import { ROLE_LABELS } from "../model.js";

const SEVERITY = { [STATUS.INCOMPATIBLE]: 0, [STATUS.VERIFY]: 1, [STATUS.NOT_CHECKED]: 2, [STATUS.COMPATIBLE]: 3 };
const ADD_LABEL = { cpu: "Choose a processor", motherboard: "Choose a motherboard", memory: "Choose memory", gpu: "Choose a graphics card", psu: "Choose a power supply", case: "Enter case details", cooler: "Enter cooler details", bios: "Enter BIOS version" };

/** Status pill: icon + visible text (never colour alone). */
export function pill(status, label) {
  const s = STATUS_TEXT[status] || STATUS_TEXT[STATUS.NOT_CHECKED];
  return el("span", { class: `pill pill--${status}` }, icon(s.icon), label || s.short);
}

/** The whole-build result shown when nothing has been entered yet. */
function emptyState() {
  return el("div", { class: "empty-state" },
    el("h3", { text: "Choose your parts to see results" }),
    el("p", { text: "Each check runs as soon as the parts it needs are added:" }),
    el("ol", {},
      el("li", { text: "Processor and motherboard: socket, CPU support list and BIOS version." }),
      el("li", { text: "Memory: DDR4 or DDR5, slots, capacity and speed." }),
      el("li", { text: "Graphics card and power supply: wattage and power connectors." }),
      el("li", { text: "Case and CPU cooler (optional): physical fit." })));
}

function evidenceTable(check, build) {
  const rows = check.evidence.map((e) => {
    const kind = e.role === "bios" ? "bios" : (build[e.role] && (Array.isArray(build[e.role]) ? build[e.role][0] : build[e.role]).kind) || e.role;
    const value = formatValue(kind, e.field, e.value);
    const sourceCell = e.basis === "user"
      ? el("td", {}, el("span", { class: "tag tag-user", text: "Entered by you" }))
      : e.source
        ? el("td", {}, sourceLink(e.source), el("span", { class: "source-meta", text: `${e.source.publisher} · checked ${formatDate(e.source.accessed)}` }))
        : el("td", { class: "unknown", text: "Manufacturer data" });
    return el("tr", {}, el("th", { scope: "row", text: e.field && fieldMeta(kind, e.field).known ? fieldMeta(kind, e.field).label : e.fieldLabel }), el("td", { text: e.part }), el("td", { text: value }), sourceCell);
  });
  return el("div", { class: "table-wrap" },
    el("table", { class: "data-table" },
      el("caption", { text: "Evidence used" }),
      el("thead", {}, el("tr", {}, ["Detail", "Part", "Value", "Source"].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, rows)));
}

function missingItems(check, build) {
  const items = check.missing.map((m) => {
    const part = m.role === "bios" ? null : build[m.role];
    const p = Array.isArray(part) ? part[0] : part;
    let why = "not entered";
    if (p && p.provenance === "catalog") why = "not published by the manufacturer";
    if (m.field === null) why = "part not added";
    return el("li", { text: `${m.fieldLabel === "not entered" ? ROLE_LABELS[m.role] || m.role : m.fieldLabel}${m.field ? ` (${m.part})` : ""}: ${why}` });
  });
  return items.length ? [el("p", { class: "check-subhead", text: "Missing information" }), el("ul", { class: "missing-list" }, items)] : [];
}

/** Buttons that take the visitor to the input a check is waiting for. */
function gotoButtons(check, build, onGoto) {
  const roles = new Set();
  for (const m of check.missing) {
    if (m.role === "bios") roles.add("bios");
    else if (!build[m.role]) roles.add(m.role);
    else if (["case", "cooler"].includes(m.role)) roles.add(m.role);
    else {
      const p = Array.isArray(build[m.role]) ? build[m.role][0] : build[m.role];
      if (p && p.provenance === "user") roles.add(m.role);
    }
  }
  if (!roles.size) return null;
  return el("div", { class: "check-buttons" }, [...roles].map((r) =>
    el("button", { class: "link-button", type: "button", text: build[r] && r !== "case" && r !== "cooler" ? `Edit ${ROLE_LABELS[r]} details` : ADD_LABEL[r] || `Add ${ROLE_LABELS[r]}`, on: { click: () => onGoto(r) } })));
}

function checkItem(check, ctx) {
  const { build, open, onToggle, onGoto } = ctx;
  const body = el("div", { class: "check-body" },
    el("p", { class: "check-why" }, el("strong", { text: "Why: " }), REASON_TEXT[check.reasonKind] || ""),
    check.evidence.length ? evidenceTable(check, build) : null,
    missingItems(check, build),
    check.notes.length ? [el("p", { class: "check-subhead", text: "Notes" }), el("ul", { class: "check-notes" }, check.notes.map((n) => el("li", { text: n })))] : null);
  const details = el("details", { class: "disclosure check-more", open: open.has(check.id) },
    el("summary", { text: check.evidence.length ? "Evidence and details" : "Details" }), body);
  details.addEventListener("toggle", () => onToggle(check.id, details.open));
  const showAction = check.action && check.status !== STATUS.COMPATIBLE;
  return el("li", { class: `check check--${check.status}`, id: `check-${check.id}`, dataset: { check: check.id, status: check.status } },
    el("div", { class: "check-head" },
      el("h4", { class: "check-title" }, check.title, check.informational ? el("span", { class: "check-tag", text: " · notice" }) : null),
      pill(check.status, check.label)),
    el("p", { class: "check-message", text: check.message }),
    showAction ? el("p", { class: "check-action" }, el("strong", { text: "What to do: " }), check.action) : null,
    gotoButtons(check, build, onGoto),
    details);
}

function groupSection(group, checks, ctx) {
  const mine = checks.filter((c) => c.group === group.id);
  const applicable = mine.filter((c) => c.reasonKind !== REASON.NOT_APPLICABLE)
    .sort((a, b) => SEVERITY[a.status] - SEVERITY[b.status] || (a.informational - b.informational));
  const na = mine.filter((c) => c.reasonKind === REASON.NOT_APPLICABLE);
  const titleId = `group-${group.id}-title`;
  return el("section", { class: "group", id: `group-${group.id}`, "aria-labelledby": titleId, dataset: { group: group.id, status: group.status } },
    el("div", { class: "group-head" }, el("h3", { class: "group-title", id: titleId, text: group.title }), pill(group.status, group.label)),
    el("p", { class: "group-message", text: `${group.description}. ${group.message}` }),
    el("ul", { class: "checks" }, applicable.map((c) => checkItem(c, ctx))),
    na.length ? el("p", { class: "na-list", text: "Doesn't apply to these parts: " + na.map((c) => `${c.title} (${c.message.replace(/^Not applicable:\s*/i, "").replace(/\.$/, "")})`).join("; ") + "." }) : null);
}

/** Parts the result is based on, with where their data came from. */
function partsList(build) {
  const tags = [];
  for (const role of ["cpu", "motherboard", "memory", "gpu", "psu", "case", "cooler"]) {
    const v = build[role];
    const p = Array.isArray(v) ? v[0] : v;
    if (!p) continue;
    const count = Array.isArray(v) && v.length > 1 ? `${v.length}× ` : "";
    const user = p.provenance === "user" && !p.none;
    tags.push(el("li", {}, el("span", { class: `tag ${user ? "tag-user" : "tag-maker"}`, title: user ? "Entered by you" : p.none ? "" : "Manufacturer data" },
      `${count}${p.none ? "No graphics card" : p.label}${user ? " · your entries" : ""}`)));
  }
  return tags.length ? el("ul", { class: "verdict-parts", "aria-label": "Parts in this check" }, tags) : null;
}

export function hasAnyPart(build) {
  return ["cpu", "motherboard", "memory", "gpu", "psu", "case", "cooler"].some((r) => build[r]) || !!build.installedBios;
}

/** Render the report into container. ctx: { build, open:Set, onToggle(id, open), onGoto(role) } */
export function renderResults(container, report, ctx) {
  container.replaceChildren();
  if (!hasAnyPart(ctx.build)) { container.append(emptyState()); return; }
  const v = report.verdict;
  const counts = countStatuses(report.checks);
  append(container, [
    el("div", { class: `verdict verdict--${v.status}`, id: "verdict", dataset: { status: v.status } },
      el("p", { class: "verdict-kicker", text: "Overall result" }),
      el("p", { class: "verdict-label" }, icon(STATUS_TEXT[v.status].icon), el("span", { id: "verdict-label", text: v.label })),
      el("p", { class: "verdict-message", text: v.message }),
      el("p", { class: "verdict-counts", text: countsText(counts) }),
      partsList(ctx.build)),
    report.inputWarnings.length
      ? el("ul", { class: "input-warnings", "aria-label": "Entries that were ignored" }, report.inputWarnings.map((w) => el("li", { text: w })))
      : null,
    el("ul", { class: "group-summaries", "aria-label": "Summary by area" }, report.groups.map((g) =>
      el("li", { class: "group-summary", dataset: { group: g.id, status: g.status } },
        el("p", { class: "group-summary-title" }, el("a", { href: `#group-${g.id}`, text: g.title })),
        pill(g.status, g.provisional ? STATUS_TEXT[g.status].short : g.label),
        g.provisional ? el("p", { class: "group-summary-note", text: "Provisionally compatible, based on your entries" }) : null,
        el("p", { text: g.message })))),
    report.groups.map((g) => groupSection(g, report.checks, ctx)),
    el("section", { class: "untested", "aria-labelledby": "untested-title" },
      el("h3", { id: "untested-title", text: "Not checked by this tool" }),
      el("p", { text: "Whatever the result above, check these yourself:" }),
      el("ul", {}, report.notCheckedByTool.map((t) => el("li", { text: t })))),
    el("p", { class: "results-footnote", text: "Results compare published specifications and your entries. They aren't a guarantee: always confirm with the manufacturers before you buy." })]);
}
