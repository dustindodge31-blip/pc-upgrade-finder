// PC Upgrade Finder: part cards (catalog choice, manufacturer data summary, manual entry)
// and the optional case / cooler / BIOS forms.
import { el, sourceLink } from "./dom.js";
import { MANUAL_FIELDS, rangeOf } from "./fields.js";
import { formatValue, fieldMeta, formatDate } from "./format.js";
import { SPEC_FIELDS, APPEARANCE_FIELDS, reverifyDueOn, todayIso } from "../schema.js";
import { SCHEMES } from "../bios.js";

// Publication review issue 8: entries past their re-verification date say so on the part summary.
const overdue = (entry) => { const due = reverifyDueOn(entry); return !!due && due <= todayIso(); };

export const MANUAL = "__manual";
export const NO_GPU = "__none";

export const PART_INFO = {
  cpu: { title: "Processor (CPU)", choose: "Choose your processor", noun: "processor", manual: "My processor isn't listed: enter its details" },
  motherboard: { title: "Motherboard", choose: "Choose your motherboard", noun: "motherboard", manual: "My motherboard isn't listed: enter its details" },
  memory: { title: "Memory (RAM)", choose: "Choose your memory kit", noun: "memory kit", manual: "My memory isn't listed: enter its details" },
  gpu: { title: "Graphics card", choose: "Choose your graphics card", noun: "graphics card", manual: "My graphics card isn't listed: enter its details" },
  psu: { title: "Power supply", choose: "Choose your power supply", noun: "power supply", manual: "My power supply isn't listed: enter its details" }
};

// Key specifications shown when a catalog part is chosen.
const KEY_SPECS = {
  cpu: ["socket", "memoryTypes", "integratedGraphics", "defaultTdpW", "boxedCooler"],
  motherboard: ["socket", "chipset", "formFactor", "memoryType", "memorySlots", "maxMemoryGB"],
  memory: ["type", "moduleCount", "capacityPerModuleGB", "ratedSpeedMTs", "profiles"],
  gpu: ["gpuChip", "lengthMm", "slotWidth", "powerConnectors", "psuGuidance"],
  psu: ["wattage", "formFactor", "pcieConnectors", "cable12v2x6", "modular"]
};

function groupOf(kind, e) {
  const s = e.specs;
  if (kind === "cpu" || kind === "motherboard") return s.socket ? `Socket ${s.socket.v}` : "Other";
  if (kind === "memory") return s.type ? s.type.v : "Other";
  if (kind === "gpu") return s.gpuChip && /^NVIDIA/.test(s.gpuChip.v) ? "NVIDIA GeForce" : s.gpuChip && /^AMD/.test(s.gpuChip.v) ? "AMD Radeon" : "Other";
  return e.manufacturer;
}

export function optionLabel(kind, e) {
  const base = `${e.manufacturer} ${e.model}`;
  if (kind === "memory") {
    const s = e.specs;
    const size = s.moduleCount && s.capacityPerModuleGB ? `${s.moduleCount.v}×${s.capacityPerModuleGB.v} GB` : null;
    const speed = s.type && s.ratedSpeedMTs ? `${s.type.v}-${s.ratedSpeedMTs.v}` : null;
    return [base, [size, speed].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
  }
  return base;
}

function catalogSelect(kind, id, entries, hintId) {
  const select = el("select", { id, "aria-describedby": hintId });
  select.append(el("option", { value: "", text: "Not added yet" }));
  const groups = new Map();
  for (const e of [...entries].sort((a, b) => optionLabel(kind, a).localeCompare(optionLabel(kind, b), "en", { numeric: true }))) {
    const g = groupOf(kind, e);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(e);
  }
  for (const [g, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true })))
    select.append(el("optgroup", { label: g }, list.map((e) => el("option", { value: e.id, text: optionLabel(kind, e) }))));
  const other = el("optgroup", { label: "Not in the catalog" });
  if (kind === "gpu") other.append(el("option", { value: NO_GPU, text: "No graphics card (use the processor's built-in graphics)" }));
  other.append(el("option", { value: MANUAL, text: PART_INFO[kind].manual }));
  select.append(other);
  return select;
}

// ---------------------------------------------------------------------------
// Catalog part summary (manufacturer data)
// ---------------------------------------------------------------------------
export function renderSummary(container, kind, entry, catalog) {
  container.replaceChildren();
  if (!entry) return;
  const sources = Object.fromEntries(entry.sources.map((s) => [s.id, s]));
  const chips = KEY_SPECS[kind].filter((f) => entry.specs[f]).map((f) =>
    el("li", {}, el("span", { class: "k", text: fieldMeta(kind, f).label + ": " }), formatValue(kind, f, entry.specs[f].v)));
  const rows = [];
  for (const f of Object.keys(SPEC_FIELDS[kind])) {
    const c = entry.specs[f];
    const meta = fieldMeta(kind, f);
    rows.push(el("tr", {},
      el("th", { scope: "row", text: meta.label }),
      c ? el("td", { text: formatValue(kind, f, c.v) }) : el("td", { class: "unknown", text: "Not published by the manufacturer" }),
      c && sources[c.src] ? el("td", {}, sourceLink(sources[c.src])) : el("td", { class: "unknown", text: c ? "" : "—" })));
  }
  for (const [f, c] of Object.entries(entry.appearance || {})) {
    rows.push(el("tr", {}, el("th", { scope: "row", text: APPEARANCE_FIELDS[f] ? APPEARANCE_FIELDS[f].label : f }),
      c ? el("td", { text: formatValue(kind, f, c.v) }) : el("td", { class: "unknown", text: "Not published by the manufacturer" }),
      c && sources[c.src] ? el("td", {}, sourceLink(sources[c.src])) : el("td", { class: "unknown", text: "—" })));
  }
  const body = el("div", { class: "disclosure-body" },
    el("div", { class: "table-wrap" }, el("table", { class: "data-table" },
      el("caption", { text: `${entry.manufacturer} ${entry.model}: specifications` }),
      el("thead", {}, el("tr", {}, ["Specification", "Value", "Source"].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, rows))));
  if (kind === "motherboard" && entry.cpuSupport) {
    const cs = entry.cpuSupport;
    const csRows = cs.entries.map((r) => {
      const cpu = catalog.get(r.cpuId);
      const shown = r.listedAs && r.listedAs.length ? r.listedAs.map((x) => `"${x}"`).join(" and ") : null;
      const minText = r.minBios === "initial" ? "First BIOS release"
        : r.minBios ? `${r.minBios} or later`
          : r.minBiosIssue === "conflicting-rows" ? `Unclear: listed twice (${shown})`
            : r.minBiosIssue === "unclear-value" ? `Unknown: listed as ${shown}` : "Unknown";
      return el("tr", {}, el("th", { scope: "row", text: cpu ? `${cpu.manufacturer} ${cpu.model}` : r.cpuId }), el("td", { text: minText }));
    });
    body.append(el("div", { class: "table-wrap" }, el("table", { class: "data-table" },
      el("caption", {}, "CPU support list (catalog processors only), checked ", formatDate(cs.listCheckedOn), ". Source: ", sources[cs.src] ? sourceLink(sources[cs.src]) : "unknown"),
      el("thead", {}, el("tr", {}, el("th", { scope: "col", text: "Processor" }), el("th", { scope: "col", text: "Minimum BIOS" }))),
      el("tbody", {}, csRows))));
  }
  if (entry.verification.notes) body.append(el("p", { class: "research-notes" }, el("strong", { text: "Research notes: " }), entry.verification.notes));
  body.append(el("p", { class: "part-meta" }, "Sources: ",
    entry.sources.map((s, i) => [i ? "; " : "", sourceLink(s), ` (${s.publisher}, checked ${formatDate(s.accessed)})`])));
  container.append(
    el("ul", { class: "spec-chips", "aria-label": "Key specifications" }, chips),
    el("p", { class: "part-meta", text: `Manufacturer data · checked ${formatDate(entry.verification.verifiedOn)}${entry.verification.status === "partial" ? " · some details not published" : ""}` }),
    overdue(entry) ? el("p", { class: "part-meta part-overdue", role: "note", text: `Due for re-check since ${formatDate(reverifyDueOn(entry))}: the maker may have changed these specifications, so results that use them show Needs Verification.` }) : null,
    el("details", { class: "disclosure" }, el("summary", { text: "All specifications and sources" }), body));
}

// ---------------------------------------------------------------------------
// Manual entry forms
// ---------------------------------------------------------------------------
function controlNode(kind, field, c, id, describedBy) {
  if (c.type === "select") {
    const s = el("select", { id, "aria-describedby": describedBy || null, dataset: { key: c.key } });
    if (!c.noBlank) s.append(el("option", { value: "", text: "Not sure" }));
    for (const [v, label] of c.options) s.append(el("option", { value: v, text: label }));
    return s;
  }
  if (c.type === "text") return el("input", { type: "text", id, maxlength: "80", autocomplete: "off", "aria-describedby": describedBy || null, dataset: { key: c.key } });
  const range = c.min !== undefined ? c : rangeOf(kind, field.name) || {};
  return el("input", { type: "number", id, inputmode: "decimal", min: range.min !== undefined ? String(range.min) : null, max: range.max !== undefined ? String(range.max) : null,
    step: c.step ? String(c.step) : "1", "aria-describedby": describedBy || null, dataset: { key: c.key } });
}

function fieldNode(kind, field, prefix) {
  const hintId = field.hint ? `${prefix}-${field.name}-hint` : null;
  const errId = `${prefix}-${field.name}-error`;
  const hint = field.hint ? el("p", { class: "hint", id: hintId, text: field.hint }) : null;
  const error = el("p", { class: "field-error", id: errId, hidden: true });
  const describedBy = [hintId, errId].filter(Boolean).join(" ");
  const c0 = field.controls[0];
  if (field.controls.length === 1 && c0.type === "checks") {
    return el("fieldset", { class: "chips field-group wide", "aria-describedby": describedBy, dataset: { field: field.name } },
      el("legend", { text: field.label }),
      c0.options.map(([v, label]) => el("label", { class: "chip" }, el("input", { type: "checkbox", value: v, name: `${prefix}-${c0.key}`, dataset: { key: c0.key } }), el("span", { text: label }))),
      hint, error);
  }
  if (field.controls.length === 1) {
    const id = `${prefix}-${c0.key}`;
    return el("div", { class: "field", dataset: { field: field.name } }, el("label", { for: id, text: field.label }), controlNode(kind, field, c0, id, describedBy), hint, error);
  }
  return el("fieldset", { class: "field-group wide", "aria-describedby": describedBy, dataset: { field: field.name } },
    el("legend", { text: field.label }),
    el("div", { class: "subfields" }, field.controls.map((c) => {
      const id = `${prefix}-${c.key}`;
      return el("div", { class: "subfield" }, el("label", { for: id, text: c.label }), controlNode(kind, field, c, id, errId));
    })),
    hint, error);
}

/** A manual entry form for one kind. Returns { node, read, showErrors, reset, focusFirst, nameInput }. */
export function manualForm(kind, { legend, note, withName = true, prefix = `m-${kind}` } = {}) {
  const defs = MANUAL_FIELDS[kind];
  const nameId = `${prefix}-name`;
  const nameInput = withName ? el("input", { type: "text", id: nameId, maxlength: "80", autocomplete: "off", placeholder: "e.g. the model name", "aria-describedby": `${nameId}-hint` }) : null;
  const essential = defs.filter((f) => f.essential).map((f) => fieldNode(kind, f, prefix));
  const advanced = defs.filter((f) => !f.essential).map((f) => fieldNode(kind, f, prefix));
  const node = el(legend ? "fieldset" : "div", { class: legend ? "manual" : "manual-plain", id: `${prefix}-form` },
    legend ? el("legend", { text: legend }) : null,
    note ? el("p", { class: "manual-note", text: note }) : null,
    withName ? el("div", { class: "field" }, el("label", { for: nameId }, "Name ", el("span", { class: "optional", text: "(optional, only for your reference)" })), nameInput,
      el("p", { class: "hint", id: `${nameId}-hint`, text: "Shown in your results. It isn't matched against the catalog." })) : null,
    el("div", { class: "manual-grid" }, essential),
    advanced.length ? el("details", { class: "disclosure" }, el("summary", { text: "More details (optional)" }), el("div", { class: "manual-grid disclosure-body" }, advanced)) : null);

  function read() {
    const raw = {};
    for (const input of node.querySelectorAll("[data-key]")) {
      const k = input.dataset.key;
      if (input.type === "checkbox") { raw[k] = raw[k] || []; if (input.checked) raw[k].push(input.value); }
      else raw[k] = input.value;
    }
    return raw;
  }
  function showErrors(errors) {
    const byField = new Map();
    for (const e of errors) if (!byField.has(e.field)) byField.set(e.field, e);
    for (const wrap of node.querySelectorAll("[data-field]")) {
      const e = byField.get(wrap.dataset.field);
      const msg = wrap.querySelector(".field-error");
      msg.hidden = !e;
      msg.textContent = e ? e.message : "";
      for (const input of wrap.querySelectorAll("[data-key]")) {
        if (e && (input.dataset.key === e.key || input.type === "checkbox")) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
      }
      // Reveal an error that sits in the collapsed "More details" section.
      if (e) { const d = wrap.closest("details"); if (d) d.open = true; }
    }
  }
  function reset() {
    for (const input of node.querySelectorAll("input, select")) {
      if (input.type === "checkbox") input.checked = false;
      else if (input.tagName === "SELECT") input.selectedIndex = 0;
      else input.value = "";
    }
    showErrors([]);
  }
  const focusFirst = () => { const f = node.querySelector("input, select"); if (f) f.focus(); };
  return { node, read, showErrors, reset, focusFirst, nameInput, label: () => (nameInput && nameInput.value.trim()) || "" };
}

// ---------------------------------------------------------------------------
// Part card
// ---------------------------------------------------------------------------
export function partCard(kind, step, catalog, coverageHint) {
  const info = PART_INFO[kind];
  const titleId = `part-${kind}-title`;
  const selectId = `choose-${kind}`;
  const hintId = `${selectId}-hint`;
  const select = catalogSelect(kind, selectId, catalog.list(kind), hintId);
  const badge = el("span", { class: "part-badge", id: `part-${kind}-badge` });
  const summary = el("div", { class: "part-summary", id: `part-${kind}-summary` });
  const manual = manualForm(kind, {
    legend: `Your ${info.noun}'s details`,
    note: "Enter what you know from the manufacturer's specifications. Leave anything you're unsure of blank or on \"Not sure\": missing details show as Needs Verification, never as a guess."
  });
  manual.node.hidden = true;
  let qty = null;
  const choice = el("div", { class: "part-choice" });
  const selectField = el("div", { class: "field" }, el("label", { for: selectId, text: info.choose }), select, el("p", { class: "hint", id: hintId, text: coverageHint }));
  if (kind === "memory") {
    qty = el("select", { id: "memory-qty", "aria-describedby": "memory-qty-hint" }, [1, 2, 3, 4].map((n) => el("option", { value: String(n), text: n === 1 ? "1 kit" : `${n} kits` })));
    choice.append(el("div", { class: "field-row" }, selectField,
      el("div", { class: "field" }, el("label", { for: "memory-qty", text: "How many kits" }), qty, el("p", { class: "hint", id: "memory-qty-hint", text: "Identical kits installed together." }))));
  } else choice.append(selectField);
  const root = el("section", { class: "part-card card", id: `part-${kind}`, "aria-labelledby": titleId, dataset: { role: kind } },
    el("div", { class: "part-head" }, el("span", { class: "part-step", "aria-hidden": "true", text: String(step) }), el("h3", { class: "part-title", id: titleId, text: info.title }), badge),
    choice, summary, manual.node);

  function setBadge() {
    const v = select.value;
    badge.replaceChildren();
    root.classList.toggle("is-set", !!v);
    if (v === MANUAL) badge.append(el("span", { class: "tag tag-user", text: "Entered by you" }));
    else if (v && v !== NO_GPU) badge.append(el("span", { class: "tag tag-maker", text: "Manufacturer data" }));
  }
  function sync() {
    const v = select.value;
    manual.node.hidden = v !== MANUAL;
    renderSummary(summary, kind, v && v !== MANUAL && v !== NO_GPU ? catalog.get(v) : null, catalog);
    setBadge();
  }
  return { kind, root, select, qty, manual, sync };
}

// ---------------------------------------------------------------------------
// Optional section: case, cooler, BIOS
// ---------------------------------------------------------------------------
export function optionalForms() {
  const caseForm = manualForm("case", { withName: false, prefix: "case" });
  const caseCard = el("section", { class: "sub-card", id: "case-details", "aria-labelledby": "case-title" },
    el("h3", { class: "sub-title", id: "case-title", text: "Case" }),
    el("p", { class: "manual-note", text: "From the case maker's specifications. These are your entries, so results that use them are labelled \"based on your entries\"." }),
    caseForm.node);

  const coolerForm = manualForm("cooler", { withName: false, prefix: "cooler" });
  coolerForm.node.hidden = true;
  const radios = [["", "Not entered"], ["boxed", "The cooler that came with the processor"], ["separate", "A separate cooler"]].map(([v, label], i) =>
    el("label", { class: "radio" }, el("input", { type: "radio", name: "cooler-mode", value: v, id: `cooler-mode-${i}`, checked: i === 0 }), el("span", { text: label })));
  const coolerCard = el("section", { class: "sub-card", id: "cooler-details", "aria-labelledby": "cooler-title" },
    el("h3", { class: "sub-title", id: "cooler-title", text: "CPU cooler" }),
    el("fieldset", { class: "radio-list" }, el("legend", { text: "Which cooler do you use?" }), radios),
    coolerForm.node);
  const coolerMode = () => { const r = coolerCard.querySelector("input[name=cooler-mode]:checked"); return r ? r.value : ""; };

  const biosInput = el("input", { type: "text", id: "bios-version", maxlength: "40", autocomplete: "off", spellcheck: "false", "aria-describedby": "bios-version-hint" });
  const biosHint = el("p", { class: "hint", id: "bios-version-hint" });
  const biosCard = el("section", { class: "sub-card", id: "bios-details", "aria-labelledby": "bios-title" },
    el("h3", { class: "sub-title", id: "bios-title", text: "Installed BIOS version" }),
    el("div", { class: "field" }, el("label", { for: "bios-version", text: "BIOS version on your motherboard" }), biosInput, biosHint));
  const setBiosHint = (scheme) => {
    const ex = scheme && SCHEMES[scheme] ? ` For ${SCHEMES[scheme].label} boards it looks like ${SCHEMES[scheme].example}.` : "";
    biosHint.textContent = `Shown on the first BIOS setup screen, or in Windows under System Information → "BIOS Version/Date".${ex} Leave blank if you don't know it.`;
  };
  setBiosHint(null);
  return { node: [caseCard, coolerCard, biosCard], caseForm, coolerForm, coolerCard, coolerMode, biosInput, setBiosHint };
}

