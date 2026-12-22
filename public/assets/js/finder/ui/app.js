// PC Upgrade Finder: the compatibility finder page. Loads the catalog from this site, turns the
// visitor's choices into a build, runs the engine and renders the results. Nothing leaves the
// browser and nothing is stored between visits.
import { el } from "./dom.js";
import { loadCatalog, createCatalog } from "../data.js";
import { catalogPart, userPart, noGpu, createBuild } from "../model.js";
import { evaluateBuild } from "../engine.js";
import { collect, collectCooler, hasAnyValue } from "./fields.js";
import { partCard, optionalForms, MANUAL, NO_GPU, PART_INFO } from "./parts.js";
import { renderResults, hasAnyPart, pill } from "./results.js";
import { countStatuses, countsText, formatDate } from "./format.js";
import { recommend } from "../recommend.js";
import { preferencesForm, renderPlans } from "./plans.js";

const ROLES = ["cpu", "motherboard", "memory", "gpu", "psu"];
const $ = (s) => document.querySelector(s);
const KIND_NAMES = { cpu: "processors", motherboard: "motherboards", gpu: "graphics cards", memory: "memory kits", psu: "power supplies" };

function makers(catalog, kind) { return [...new Set(catalog.list(kind).map((e) => e.manufacturer))].sort(); }
const listText = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

function coverageHint(catalog, kind) {
  const n = catalog.list(kind).length;
  const m = makers(catalog, kind);
  if (!n) return `No ${KIND_NAMES[kind]} in the catalog yet: enter your part's details.`;
  if (kind === "motherboard" && m.length === 1) return `Only ${m[0]} motherboards are in the catalog so far (${n} models). For another brand, choose "isn't listed".`;
  if (kind === "cpu") return `${n} AMD Ryzen processors for sockets AM4 and AM5.`;
  return `${n} ${KIND_NAMES[kind]} from ${listText(m)}.`;
}

function renderCoverage(catalog) {
  const body = $("#coverage-body");
  body.replaceChildren();
  const rows = ROLES.map((kind) => {
    const list = catalog.list(kind);
    const m = makers(catalog, kind);
    const note = kind === "motherboard" && m.length === 1 ? `${m[0]} only for now. Boards from other makers aren't in the catalog yet.`
      : kind === "cpu" ? "AMD Ryzen, sockets AM4 and AM5." : "";
    return el("tr", {}, el("th", { scope: "row", text: PART_INFO[kind].title }), el("td", { text: String(list.length) }), el("td", { text: m.join(", ") || "None" }), el("td", { text: note }));
  });
  body.append(
    el("div", { class: "table-wrap" }, el("table", { class: "data-table" },
      el("caption", { text: "Parts in the catalog" }),
      el("thead", {}, el("tr", {}, ["Part", "Models", "Makers", "Notes"].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, rows))),
    el("p", { text: `Catalog version ${catalog.meta.catalogVersion || "unknown"}. Specifications checked ${formatDate(catalog.meta.updated)} against each manufacturer's own pages and manuals; every value links to its source.` }),
    el("p", { text: "Missing a part? Choose \"isn't listed\" in its list and enter the details from the manufacturer's specifications. Results that use your entries are labelled." }));
  const mb = makers(catalog, "motherboard");
  $("#coverage-notice-text").replaceChildren(
    el("strong", { text: "Limited catalog. " }),
    `${catalog.size} parts so far${mb.length === 1 ? `, and motherboards are ${mb[0]} only` : ""}. If yours isn't listed, choose "isn't listed" and enter its details. `,
    el("a", { href: "#coverage", text: "See coverage" }));
}

async function start() {
  let catalog;
  let loadError = null;
  try { catalog = await loadCatalog("/data/catalog/"); }
  catch (err) { loadError = err; catalog = createCatalog({ meta: {} }); }

  // ---------- Build the form ----------
  const cardsBox = $("#part-cards");
  cardsBox.replaceChildren();
  if (loadError) cardsBox.append(el("p", { class: "notice", role: "alert", text: "The parts catalog couldn't be loaded, so only manual entry is available. Reload the page to try again." }));
  const cards = Object.fromEntries(ROLES.map((kind, i) => [kind, partCard(kind, i + 1, catalog, coverageHint(catalog, kind))]));
  for (const kind of ROLES) cardsBox.append(cards[kind].root);
  const opt = optionalForms();
  $("#optional-body").append(...opt.node);
  const prefs = preferencesForm();
  $("#upgrade-prefs").replaceChildren(prefs.node);
  if (!loadError) renderCoverage(catalog);
  else $("#coverage-body").replaceChildren(el("p", { text: "The catalog couldn't be loaded." }));

  // ---------- State → build ----------
  const openChecks = new Set();
  function assemble() {
    const parts = {};
    for (const kind of ROLES) {
      const c = cards[kind];
      const v = c.select.value;
      let part = null;
      if (v === NO_GPU) part = noGpu();
      else if (v === MANUAL) {
        const r = collect(kind, c.manual.read());
        c.manual.showErrors(r.errors);
        part = userPart(kind, r.specs, { label: c.manual.label() || undefined });
      } else if (v) part = catalogPart(catalog.get(v));
      if (part && kind === "memory") part = Array.from({ length: Number(c.qty.value) || 1 }, () => part);
      parts[kind] = part;
    }
    const caseRaw = opt.caseForm.read();
    const caseR = collect("case", caseRaw);
    opt.caseForm.showErrors(caseR.errors);
    parts.case = hasAnyValue(caseRaw) ? userPart("case", caseR.specs, { label: "your case" }) : null;
    const cool = collectCooler(opt.coolerMode(), opt.coolerForm.read());
    opt.coolerForm.showErrors(cool.errors);
    parts.cooler = cool.specs ? userPart("cooler", cool.specs, { label: cool.specs.boxed ? "the processor's boxed cooler" : "your CPU cooler" }) : null;
    parts.installedBios = opt.biosInput.value;
    return createBuild(parts);
  }

  // ---------- Render ----------
  const results = $("#results-body");
  const announcer = $("#announcer");
  const mobileStatus = $("#mobile-bar-status");
  const mobileBar = $("#mobile-bar");
  let announceTimer = null, lastAnnounced = "";

  function update({ announce = true } = {}) {
    const build = assemble();
    const report = evaluateBuild(build);
    renderResults(results, report, {
      build, open: openChecks,
      onToggle: (id, isOpen) => (isOpen ? openChecks.add(id) : openChecks.delete(id)),
      onGoto: goto
    });
    const any = hasAnyPart(build);
    mobileStatus.replaceChildren(any ? pill(report.verdict.status, report.verdict.label) : el("span", { class: "pill pill--not-checked", text: "Add parts to see results" }));
    const scheme = build.motherboard && build.motherboard.fields && build.motherboard.fields.biosVendorScheme ? build.motherboard.fields.biosVendorScheme.v : null;
    opt.setBiosHint(scheme);
    if (announce) {
      clearTimeout(announceTimer);
      announceTimer = setTimeout(() => {
        const text = any ? `Results updated. Overall: ${report.verdict.label}. ${countsText(countStatuses(report.checks))}.` : "Results cleared.";
        if (text !== lastAnnounced) { announcer.textContent = text; lastAnnounced = text; }
      }, 700);
    }
    document.body.dataset.verdict = any ? report.verdict.status : "empty";
    updatePlans(build);
  }

  // ---------- Upgrade plans ----------
  // Prices are kept only in this page's memory, keyed by catalog id, and never stored or sent.
  const prices = {};
  const openPlans = new Set();
  const plansBox = $("#upgrade-plans");
  let lastBuild = null, lastKey = null;
  function updatePlans(build = lastBuild) {
    // Skip when nothing changed. Leaving a number field fires "change" after its debounced update has
    // already run; re-rendering then would replace the plan cards under the visitor's pointer and
    // swallow their click (for example on "Technical details").
    const key = JSON.stringify([prefs.read(), prices]);
    if (build === lastBuild && key === lastKey) return;
    lastBuild = build; lastKey = key;
    const active = document.activeElement;
    const keep = active && plansBox.contains(active) && active.id ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
    const openPrices = new Set([...plansBox.querySelectorAll("details.plan-prices[open]")].map((d) => d.dataset.plan));
    const result = recommend(build, catalog, { ...prefs.read(), prices });
    renderPlans(plansBox, result, { catalog, prices, open: openPlans, onToggle: (id, isOpen) => (isOpen ? openPlans.add(id) : openPlans.delete(id)) });
    for (const d of plansBox.querySelectorAll("details.plan-prices")) if (openPrices.has(d.dataset.plan)) d.open = true;
    if (keep) {
      const again = document.getElementById(keep.id);
      if (again) {
        const d = again.closest("details");
        if (d) d.open = true;
        again.focus({ preventScroll: true });
        try { if (keep.start !== null) again.setSelectionRange(keep.start, keep.end); } catch { /* number inputs don't support selection */ }
      }
    }
    plansBox.dataset.count = String(result.plans.length);
    plansBox.dataset.status = result.status;
  }

  // ---------- Navigation helpers ----------
  function goto(role) {
    if (ROLES.includes(role)) {
      const c = cards[role];
      if (c.select.value === MANUAL) { c.root.scrollIntoView({ block: "start" }); c.manual.focusFirst(); }
      else c.select.focus();
      return;
    }
    const details = $("#optional-details");
    details.open = true;
    const target = role === "case" ? $("#case-details input, #case-details select")
      : role === "cooler" ? $("#cooler-details input")
        : $("#bios-version");
    if (target) target.focus();
  }

  // ---------- Events ----------
  let inputTimer = null, planTimer = null;
  prefs.node.addEventListener("change", () => updatePlans());
  prefs.node.addEventListener("input", (e) => {
    if (e.target.type !== "number") return;
    clearTimeout(planTimer);
    planTimer = setTimeout(() => updatePlans(), 300);
  });
  plansBox.addEventListener("input", (e) => {
    const id = e.target.dataset && e.target.dataset.priceFor;
    if (!id) return;
    const raw = e.target.value.trim();
    const n = Number(raw);
    if (raw !== "" && Number.isFinite(n) && n >= 0) prices[id] = n; else delete prices[id];
    clearTimeout(planTimer);
    planTimer = setTimeout(() => updatePlans(), 500);
  });
  const form = $("#finder-form");
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("change", (e) => {
    const card = e.target.closest(".part-card");
    if (card && e.target.matches("select[id^=choose-]")) cards[card.dataset.role].sync();
    if (e.target.name === "cooler-mode") opt.coolerForm.node.hidden = opt.coolerMode() !== "separate";
    clearTimeout(inputTimer);
    update();
  });
  form.addEventListener("input", (e) => {
    if (e.target.tagName === "SELECT") return; // handled by change
    clearTimeout(inputTimer);
    inputTimer = setTimeout(update, 200);
  });
  $("#reset-button").addEventListener("click", () => {
    for (const kind of ROLES) { cards[kind].select.value = ""; cards[kind].manual.reset(); if (cards[kind].qty) cards[kind].qty.value = "1"; cards[kind].sync(); }
    opt.caseForm.reset(); opt.coolerForm.reset(); opt.biosInput.value = "";
    opt.coolerCard.querySelector("input[name=cooler-mode]").checked = true;
    opt.coolerForm.node.hidden = true;
    openChecks.clear();
    prefs.reset();
    for (const k of Object.keys(prices)) delete prices[k];
    openPlans.clear();
    update();
    cards.cpu.select.focus();
  });

  // Mobile and tablet: show the results bar while the results are out of view.
  const resultsSection = $("#results");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => { for (const en of entries) mobileBar.hidden = en.isIntersecting; }, { threshold: 0.05 });
    io.observe(resultsSection);
  } else mobileBar.hidden = false;
  mobileBar.querySelector("a").addEventListener("click", (e) => {
    e.preventDefault();
    resultsSection.scrollIntoView({ block: "start" });
    resultsSection.focus({ preventScroll: true });
  });

  update({ announce: false });
  document.documentElement.dataset.finderReady = "true";
}

start().catch((err) => {
  const box = document.querySelector("#results-body");
  if (box) box.replaceChildren(el("p", { class: "notice", role: "alert", text: "Something went wrong while starting the finder. Reload the page to try again." }));
  throw err;
});
