// Browser tests for the compatibility finder page (/finder/). Development only.
// Drives a local Chrome/Edge (tools/lib/browser.js) against the static site in public/, using the
// real catalog and engine. Covers selection, manual entry, invalid input, missing information,
// conflicts, live updates, accessibility, keyboard use, privacy, and desktop/tablet/mobile layouts.
//
// Also covers the upgrade plans section (Stage 5): preferences, drop-in and platform plans,
// visitor-entered prices and budget, technical details, and their layouts.
//
// Usage: node tools/finder-browser-test.js [--dir public | --url https://site/] [--out <screenshot dir>]
// Exit code 0 when every check passes, 1 otherwise.

import { mkdir, mkdtemp } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { startServer } from "./lib/static-server.js";
import { launchBrowser, sleep } from "./lib/browser.js";
import { isAnalyticsUrl } from "./lib/analytics.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : def; };
const DIR = resolve(REPO, opt("--dir", "public"));
const OUT = resolve(opt("--out", await mkdtemp(join(tmpdir(), "puf-finder-"))));
await mkdir(OUT, { recursive: true });

const results = [];
const check = (ok, name, detail = "") => results.push({ ok: !!ok, name, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });

const REMOTE = opt("--url", null);
const server = REMOTE ? null : await startServer(DIR);
const URL_ = new URL("finder/", REMOTE || server.url).href;
const b = await launchBrowser();

// In-page helpers (installed after each navigation).
const HELPERS = `(() => {
  window.T = {
    q: (s) => document.querySelector(s),
    qa: (s) => [...document.querySelectorAll(s)],
    choose(id, v) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); },
    type(id, v) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); },
    tick(name, v, on = true) { const e = document.querySelector('input[name="' + name + '"][value="' + v + '"]'); e.checked = on; e.dispatchEvent(new Event('change', { bubbles: true })); },
    radio(name, v) { const e = document.querySelector('input[name="' + name + '"][value="' + v + '"]'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); },
    reset() { document.getElementById('reset-button').click(); },
    check(id) { const e = document.querySelector('#results [data-check="' + id + '"]'); return e ? { status: e.dataset.status, label: e.querySelector('.pill').textContent.trim(), text: e.textContent } : null; },
    verdict() { const v = document.getElementById('verdict'); return v ? { status: v.dataset.status, label: document.getElementById('verdict-label').textContent } : null; },
    group(id) { const g = document.querySelector('#results .group-summary[data-group="' + id + '"]'); return g ? { status: g.dataset.status, text: g.innerText } : null; }
  };
  return true;
})()`;
async function load(path = URL_) {
  await b.open(path);
  const ready = await b.until("document.documentElement.dataset.finderReady === 'true'", 8000);
  await b.ev(HELPERS);
  return ready;
}
const settle = () => sleep(350); // text inputs update after a 200 ms pause
async function shot(name, { full = true, results = false } = {}) {
  if (results) await b.ev("(() => { const r = document.getElementById('results'); r.style.position = 'static'; r.style.maxHeight = 'none'; r.style.overflow = 'visible'; return 1; })()");
  // Full-page captures: start at the top, and leave out the fixed results bar (it would appear mid-page).
  if (full) { await b.ev("window.scrollTo(0, 0); document.getElementById('mobile-bar').style.visibility = 'hidden'; 1"); await sleep(150); }
  await b.screenshot(join(OUT, name + ".png"), full);
  if (full) await b.ev("document.getElementById('mobile-bar').style.visibility = ''; 1");
  if (results) await b.ev("(() => { const r = document.getElementById('results'); r.style.position = ''; r.style.maxHeight = ''; r.style.overflow = ''; return 1; })()");
}

try {
  await b.reducedMotion(true);
  await b.viewport(1440, 900);

  // ---------- 1. Loading, catalog and coverage ----------
  check(await load(), "Finder loads and initialises");
  const start = await b.ev(`(() => ({
    title: document.title,
    options: Object.fromEntries(['cpu','motherboard','memory','gpu','psu'].map(k => [k, T.qa('#choose-' + k + ' option').filter(o => o.value && !o.value.startsWith('__')).length])),
    manualOptions: T.qa('select[id^=choose-] option[value=__manual]').length,
    noGpu: !!T.q('#choose-gpu option[value=__none]'),
    empty: !!T.q('.empty-state'),
    notice: T.q('#coverage-notice').innerText,
    boardHint: T.q('#choose-motherboard-hint').innerText,
    coverageRows: T.qa('#coverage-body tbody tr').length,
    homepageLink: T.q('.site-nav a[href="../"]') !== null
  }))()`);
  const expectCounts = Object.fromEntries([["cpu", "cpus"], ["motherboard", "motherboards"], ["memory", "memory"], ["gpu", "gpus"], ["psu", "psus"]]
    .map(([k, f]) => [k, JSON.parse(readFileSync(join(REPO, "public", "data", "catalog", f + ".json"), "utf8")).entries.length]));
  check(JSON.stringify(start.options) === JSON.stringify(expectCounts), "Catalog parts listed in each part list", JSON.stringify(start.options));
  check(start.manualOptions === 5 && start.noGpu, "Every part offers manual entry; graphics card offers 'no graphics card'", start);
  check(start.empty, "Empty state shown before any part is chosen");
  check(/motherboards are ASUS only/.test(start.notice) && /Only ASUS motherboards are in the catalog/.test(start.boardHint) && start.coverageRows === 5,
    "Limited catalog coverage is stated (notice, motherboard hint, coverage table)", start.notice);
  await shot("finder-desktop-empty", { full: false });

  // ---------- 2. Selection and live updates (real catalog) ----------
  const bios = await b.ev(`(async () => {
    T.choose('choose-cpu', 'amd-ryzen-7-5800x3d'); T.choose('choose-motherboard', 'asus-prime-b450m-a-ii');
    const r = { before: T.check('bios-requirement') };
    T.q('#optional-details').open = true;
    T.type('bios-version', '2409');
    await new Promise(x => setTimeout(x, 350));
    r.old = T.check('bios-requirement'); r.verdictOld = T.verdict();
    r.evidenceUser = T.q('[data-check="bios-requirement"] .tag-user') !== null;
    r.sourceLinks = T.qa('[data-check="bios-requirement"] a.source-link').map(a => a.href);
    T.choose('choose-cpu', 'amd-ryzen-5-5600x');
    r.after = T.check('bios-requirement'); r.verdictAfter = T.verdict();
    r.summaryLinks = T.qa('#part-motherboard-summary a.source-link').length;
    r.badge = T.q('#part-cpu-badge').innerText;
    r.hint = T.q('#bios-version-hint').innerText;
    return r;
  })()`);
  check(bios.before.status === "needs-verification" && /needs BIOS 3211 or later/.test(bios.before.text), "BIOS check asks for the installed version", bios.before.label);
  check(bios.old.label === "Incompatible · BIOS update required" && bios.verdictOld.label === "Incompatible · BIOS update required", "Old BIOS: 'Incompatible · BIOS update required'", bios.verdictOld);
  check(bios.evidenceUser && bios.sourceLinks.length > 0 && bios.sourceLinks.every((u) => /^https:\/\/[a-z]+\.asus\.com\//.test(u)), "Evidence separates visitor entries from manufacturer sources", bios.sourceLinks[0]);
  check(bios.after.status === "compatible", "Changing the processor updates results immediately", bios.after.label);
  check(bios.summaryLinks >= 3 && /Manufacturer data/.test(bios.badge), "Chosen part shows manufacturer data with source links", `${bios.summaryLinks} links; badge ${bios.badge}`);
  check(/For ASUS boards it looks like 3607/.test(bios.hint), "BIOS hint follows the chosen board's version format", bios.hint);

  // ---------- 3. Conflicts explained in ordinary language ----------
  const conflicts = await b.ev(`(async () => {
    T.reset();
    T.choose('choose-cpu', 'amd-ryzen-7-9800x3d'); T.choose('choose-motherboard', 'asus-tuf-gaming-b550-plus');
    T.choose('choose-memory', 'gskill-f5-6000j3038f16gx2-tz5nr');
    T.choose('choose-gpu', 'powercolor-red-devil-spectral-white-rx-9070-xt'); T.choose('choose-psu', 'seasonic-focus-gx-650');
    const r = { socket: T.check('cpu-socket'), mem: T.check('memory-generation'), watts: T.check('psu-wattage'), conn: T.check('gpu-power-connectors'), verdict: T.verdict(), power: T.group('power'), core: T.group('core') };
    r.whyShown = T.q('[data-check="cpu-socket"] .check-why').textContent;
    r.actionShown = !!T.q('[data-check="psu-wattage"] .check-action');
    r.firstInGroup = T.q('#group-core .check').dataset.status;
    T.choose('choose-cpu', 'amd-ryzen-7-5800x3d'); T.choose('choose-gpu', '__none');
    r.display = T.check('display-output');
    T.choose('choose-cpu', 'amd-ryzen-5-8600g');
    r.displayIgpu = T.check('display-output');
    return r;
  })()`);
  check(conflicts.socket.status === "incompatible" && /socket AM5 but the motherboard has socket AM4/.test(conflicts.socket.text), "Socket conflict explained", conflicts.socket.label);
  check(conflicts.mem.status === "incompatible" && /DDR4 and DDR5 modules aren't interchangeable/.test(conflicts.mem.text), "Memory type conflict explained", conflicts.mem.label);
  check(conflicts.watts.status === "incompatible" && /below the 900 W the card maker states as the minimum/.test(conflicts.watts.text) && conflicts.actionShown, "Power supply wattage conflict explained with what to do", conflicts.watts.label);
  check(conflicts.conn.status === "incompatible" || conflicts.conn.status === "needs-verification", "Power connector check runs on daisy-chained cables (D3)", conflicts.conn.label);
  check(/don't work together as specified/.test(conflicts.whyShown), "Each result says why in plain language", conflicts.whyShown);
  check(conflicts.verdict.status === "incompatible" && conflicts.power.status === "incompatible" && conflicts.core.status === "incompatible", "Verdict and Core platform / Power summaries show the conflicts", conflicts.verdict);
  check(conflicts.firstInGroup === "incompatible", "Conflicts are listed first in their group");
  check(conflicts.display.status === "incompatible" && /no integrated graphics/.test(conflicts.display.text), "No graphics card + CPU without graphics: display conflict", conflicts.display.label);
  check(conflicts.displayIgpu.status === "compatible", "Processor with integrated graphics: display output confirmed", conflicts.displayIgpu.label);

  // ---------- 4. Missing information ----------
  const missing = await b.ev(`(async () => {
    T.reset();
    T.choose('choose-gpu', 'sapphire-pulse-rx-9070-xt');
    T.q('#optional-details').open = true;
    T.type('case-maxGpuThicknessMm', '70');
    await new Promise(x => setTimeout(x, 350));
    const r = { thick: T.check('gpu-thickness'), length: T.check('gpu-length'), fit: T.group('fit') };
    r.missingList = T.q('[data-check="gpu-length"] .missing-list') ? T.q('[data-check="gpu-length"] .missing-list').textContent : '';
    r.buttons = T.qa('[data-check="gpu-length"] .link-button').map(x => x.textContent);
    T.choose('choose-cpu', 'amd-ryzen-7-9800x3d'); T.choose('choose-motherboard', 'asus-tuf-gaming-b650-plus-wifi');
    T.type('bios-version', '3001');
    await new Promise(x => setTimeout(x, 350));
    r.conflictingRows = T.check('bios-requirement');
    T.choose('choose-motherboard', 'asus-prime-x870-p-wifi');
    r.unclear = T.check('bios-requirement');
    return r;
  })()`);
  check(missing.thick.status === "needs-verification" && /different units/.test(missing.thick.text), "GPU thickness: slot count vs mm limit is Needs Verification, not guessed", missing.thick.label);
  check(missing.length.status === "needs-verification" && /Maximum graphics card length/.test(missing.missingList) && /not entered/.test(missing.missingList), "Missing case value is named as missing", missing.missingList);
  check(missing.buttons.includes("Enter case details"), "Missing input offers a button to enter it", missing.buttons.join(", "));
  check(missing.fit.status === "needs-verification", "Physical fit summary reflects missing information", missing.fit.text.split("\n").join(" "));
  check(missing.conflictingRows.status === "needs-verification" && /rows disagree/.test(missing.conflictingRows.text), "Contradictory ASUS rows: no conclusive BIOS result even for a newer BIOS", missing.conflictingRows.label);
  check(missing.unclear.status === "needs-verification" && /shows "all"/.test(missing.unclear.text), "ASUS 'all' explained as an unknown minimum", missing.unclear.label);

  // Goto button moves focus to the missing input.
  const gotoFocus = await b.ev(`(() => { T.q('#optional-details').open = false; T.qa('[data-check="gpu-length"] .link-button').find(x => /case/.test(x.textContent)).click();
    return { open: T.q('#optional-details').open, focus: document.activeElement.id }; })()`);
  check(gotoFocus.open && gotoFocus.focus.startsWith("case-"), "'Enter case details' opens the optional section and focuses the case form", gotoFocus);

  // ---------- 5. Manual entry and invalid values ----------
  const manual = await b.ev(`(async () => {
    T.reset();
    T.choose('choose-cpu', '__manual');
    const r = { formShown: !T.q('#m-cpu-form').hidden, badge: T.q('#part-cpu-badge').innerText };
    T.choose('m-cpu-socket', 'AM5'); T.tick('m-cpu-memoryTypes', 'DDR5'); T.choose('m-cpu-integratedGraphics', 'no');
    T.type('m-cpu-name', 'My test CPU');
    T.choose('choose-motherboard', 'asus-prime-a620m-a');
    await new Promise(x => setTimeout(x, 350));
    r.socket = T.check('cpu-socket'); r.support = T.check('board-cpu-support'); r.verdict = T.verdict();
    r.partTag = T.q('.verdict-parts .tag-user') ? T.q('.verdict-parts .tag-user').textContent : '';
    T.choose('choose-memory', '__manual');
    T.choose('m-memory-type', 'DDR5'); T.type('m-memory-moduleCount', '99'); T.type('m-memory-capacityPerModuleGB', '16');
    await new Promise(x => setTimeout(x, 350));
    const err = T.q('[data-field="moduleCount"] .field-error');
    r.error = { shown: !err.hidden, text: err.textContent, invalid: T.q('#m-memory-moduleCount').getAttribute('aria-invalid'), described: T.q('#m-memory-moduleCount').getAttribute('aria-describedby') };
    r.slots = T.check('memory-slots-capacity');
    T.type('m-memory-moduleCount', '2');
    await new Promise(x => setTimeout(x, 350));
    r.fixed = { shown: !err.hidden, invalid: T.q('#m-memory-moduleCount').hasAttribute('aria-invalid'), slots: T.check('memory-slots-capacity') };
    // PSU: connectors split into cables that don't divide evenly
    T.choose('choose-psu', '__manual'); T.type('m-psu-pcieConnectors', '3');
    T.q('#m-psu-form details').open = true; T.choose('m-psu-perCable', '2');
    await new Promise(x => setTimeout(x, 350));
    r.psuError = T.q('[data-field="pcieCableRuns"] .field-error').textContent;
    return r;
  })()`);
  check(manual.formShown && /Entered by you/.test(manual.badge), "'Isn't listed' opens a labelled manual entry form", manual.badge);
  check(manual.socket.label === "Compatible · based on your entries", "Results from visitor data are labelled 'based on your entries'", manual.socket.label);
  check(manual.support.status === "needs-verification" && /entered by you/.test(manual.support.text), "A visitor-entered CPU is never matched to a support list", manual.support.label);
  check(manual.verdict.status !== "compatible", "Whole-build verdict is never plain Compatible with visitor data", manual.verdict.label);
  check(/My test CPU · your entries/.test(manual.partTag), "Visitor-entered parts are marked in the result", manual.partTag);
  check(manual.error.shown && /from 1 to 8/.test(manual.error.text) && manual.error.invalid === "true" && /moduleCount-error/.test(manual.error.described), "Invalid value: inline error, aria-invalid, linked description", manual.error.text);
  check(manual.slots.status === "needs-verification" && /Modules in kit/.test(manual.slots.text), "Invalid value is ignored and treated as unknown", manual.slots.label);
  check(!manual.fixed.shown && !manual.fixed.invalid && manual.fixed.slots.status === "compatible", "Correcting the value clears the error and updates the result", manual.fixed.slots.label);
  check(/can't be split evenly/.test(manual.psuError), "Inconsistent cable layout is rejected with an explanation", manual.psuError);
  await shot("finder-desktop-manual", { full: true, results: true });

  // ---------- 6. A complete build with case and cooler ----------
  const full = await b.ev(`(async () => {
    T.reset();
    T.choose('choose-cpu', 'amd-ryzen-7-7800x3d'); T.choose('choose-motherboard', 'asus-tuf-gaming-b650-plus-wifi');
    T.choose('choose-memory', 'gskill-f5-6000j3038f16gx2-tz5nr'); T.choose('choose-gpu', 'asus-tuf-gaming-geforce-rtx-5070-ti-oc');
    T.choose('choose-psu', 'corsair-rm850x-2024');
    T.q('#optional-details').open = true;
    T.type('case-maxGpuLengthMm', '360'); T.type('case-maxGpuSlots', '4'); T.tick('case-supportedFormFactors', 'ATX'); T.tick('case-psuFormFactors', 'ATX');
    T.type('case-maxCpuCoolerHeightMm', '165');
    T.radio('cooler-mode', 'separate'); T.type('cooler-heightMm', '155'); T.tick('cooler-sockets', 'AM5');
    T.type('bios-version', '1409');
    await new Promise(x => setTimeout(x, 350));
    const r = { verdict: T.verdict(), core: T.group('core'), power: T.group('power'), fit: T.group('fit'), conn: T.check('gpu-power-connectors'), bios: T.check('bios-requirement'), length: T.check('gpu-length') };
    r.untested = T.qa('.untested li').length;
    r.announce = document.getElementById('announcer').textContent;
    return r;
  })()`);
  await sleep(800);
  const announced = await b.ev("document.getElementById('announcer').textContent");
  check(full.power.status === "needs-verification" && full.conn.status === "needs-verification" && full.bios.label === "Compatible · based on your entries" && full.core.status === "needs-verification" && /provisionally compatible/i.test(full.core.text),
    "Real build: card power not confirmed (undocumented ASUS adapter, 0.1.3); Core provisional because the BIOS version is your entry", `${full.core.status} / ${full.power.status} / ${full.conn.status}`);
  check(/"1 x Adpater Cable \(1 to 3\)"/.test(full.conn.text) && /adapter's plugs aren't documented/.test(full.conn.text) && /daisy-chained/.test(full.conn.text),
    "Adapter result quotes the maker's wording, says which plugs need confirming and warns against daisy-chained cables", full.conn.label);
  check(full.length.status === "needs-verification" && /Length/.test(full.length.text) && /unknown/.test(full.length.text) && full.fit.status === "needs-verification",
    "Card length ASUS doesn't label: Needs Verification even with a large case (0.1.2)", full.length.label);
  check(full.verdict.status === "needs-verification" && full.verdict.label === "Needs Verification", "Complete build with an unconfirmed card length: Needs Verification", full.verdict.label);
  check(full.untested === 8, "'Not checked by this tool' list always shown", full.untested);
  check(/Results updated\. Overall: Needs Verification/.test(announced), "Screen readers are told when results change (polite live region)", announced);
  await shot("finder-desktop-build", { full: true, results: true });
  await shot("finder-desktop-viewport", { full: false });

  // ---------- 7. Accessibility ----------
  // Open every disclosure so hidden controls are audited too.
  await b.ev("T.qa('details').forEach(d => d.open = true); T.choose('choose-memory', '__manual'); 1");
  await settle();
  const a11y = await b.ev(`(() => {
    const all = (s) => [...document.querySelectorAll(s)];
    const r = {};
    r.lang = document.documentElement.lang;
    r.h1 = all('h1').length;
    const levels = all('h1,h2,h3,h4,h5,h6').filter(h => h.offsetParent !== null).map(h => +h.tagName[1]);
    r.headingSkips = levels.filter((l, i) => i > 0 && l > levels[i - 1] + 1).length;
    r.unlabeled = all('input, select, textarea').filter(e => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map(e => e.id || e.name);
    const ids = {}; all('[id]').forEach(e => ids[e.id] = (ids[e.id] || 0) + 1);
    r.dupIds = Object.keys(ids).filter(k => ids[k] > 1);
    r.brokenAria = [];
    for (const attr of ['aria-controls', 'aria-labelledby', 'aria-describedby']) all('[' + attr + ']').forEach(e => e.getAttribute(attr).split(/\\s+/).forEach(id => { if (id && !document.getElementById(id)) r.brokenAria.push(attr + '=' + id); }));
    all('label[for]').forEach(l => { if (!document.getElementById(l.htmlFor)) r.brokenAria.push('for=' + l.htmlFor); });
    const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || '').trim();
    r.unnamed = all('a[href], button, summary').filter(e => !name(e)).map(e => e.outerHTML.slice(0, 60));
    r.landmarks = ['header', 'nav', 'main', 'footer'].filter(t => !document.querySelector(t));
    r.live = document.getElementById('announcer').getAttribute('aria-live');
    r.statusNotColourOnly = all('.pill').every(p => p.textContent.trim().length > 0);
    r.tablesHeaders = all('table').every(t => t.querySelector('th[scope]') && t.querySelector('caption'));
    r.externalLinks = all('a[target=_blank]').every(a => /noopener/.test(a.rel) && /noreferrer/.test(a.rel));
    r.fieldsetsLegend = all('fieldset').every(f => f.querySelector(':scope > legend'));
    // Contrast of status pill text on its own tinted background over the panel colour (approximation: opaque panel #181c25).
    const parse = (c) => c.match(/[\\d.]+/g).map(Number);
    const lum = (rgb) => { const [R, G, B] = rgb.slice(0, 3).map(x => x / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
    const blend = (fg, bg) => { const a = fg[3] ?? 1; return [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a)); };
    const panel = [24, 28, 37];
    r.contrast = all('.pill, .tag, .check-why, .hint, .part-meta, .verdict-counts, .field-error').slice(0, 400).map(e => {
      const s = getComputedStyle(e); const bg = blend(parse(s.backgroundColor), panel); const fg = blend(parse(s.color), bg);
      const L = [lum(fg), lum(bg)].sort((x, y) => y - x); return { cls: e.className, ratio: +((L[0] + 0.05) / (L[1] + 0.05)).toFixed(2) };
    });
    r.minContrast = r.contrast.reduce((m, c) => (c.ratio < m.ratio ? c : m), { ratio: 99 });
    // Touch targets: interactive controls at least 24x24 CSS px (WCAG 2.2 AA)
    r.smallTargets = all('select, input:not([type=checkbox]):not([type=radio]), button, .chip span, .radio').filter(e => e.offsetParent !== null).filter(e => { const b = e.getBoundingClientRect(); return b.width < 24 || b.height < 24; }).map(e => e.id || e.className);
    return r;
  })()`);
  check(a11y.lang === "en" && a11y.h1 === 1, "Language set and exactly one h1", `${a11y.lang}, ${a11y.h1}`);
  check(a11y.headingSkips === 0, "No skipped heading levels", a11y.headingSkips);
  check(a11y.unlabeled.length === 0, "Every form control has a label", a11y.unlabeled.join(", "));
  check(a11y.dupIds.length === 0, "No duplicate ids", a11y.dupIds.join(", "));
  check(a11y.brokenAria.length === 0, "ARIA and label references resolve", a11y.brokenAria.join(", "));
  check(a11y.unnamed.length === 0, "Links, buttons and disclosures have accessible names", a11y.unnamed.join(" | "));
  check(a11y.landmarks.length === 0, "Header, nav, main and footer landmarks present", a11y.landmarks.join(", "));
  check(a11y.live === "polite", "Result announcements use a polite live region");
  check(a11y.statusNotColourOnly, "Statuses are shown as text, not colour alone");
  check(a11y.tablesHeaders, "Data tables have captions and header cells");
  check(a11y.fieldsetsLegend, "Grouped controls have legends");
  check(a11y.externalLinks, "Manufacturer links open safely (noopener, noreferrer)");
  check(a11y.minContrast.ratio >= 4.5, "Result text contrast meets WCAG AA 4.5:1", `lowest ${a11y.minContrast.ratio} (${a11y.minContrast.cls})`);
  check(a11y.smallTargets.length === 0, "Controls are at least 24×24 px", a11y.smallTargets.join(", "));

  // Keyboard: choose a part with the keyboard only, then Tab through the page.
  await load();
  const kb = await b.ev("(() => { document.getElementById('choose-cpu').focus(); return document.activeElement.id; })()");
  await b.key("ArrowDown", "ArrowDown", 40); await b.key("ArrowDown", "ArrowDown", 40);
  await settle();
  const kbResult = await b.ev("({ value: document.getElementById('choose-cpu').value, verdict: !!document.getElementById('verdict') })");
  check(kb === "choose-cpu" && kbResult.value && kbResult.verdict, "Keyboard: a part can be chosen with the arrow keys and results appear", kbResult.value);
  await b.ev("window.scrollTo(0, 0); document.activeElement.blur(); 1");
  const stops = [];
  for (let i = 0; i < 160; i++) {
    await b.key("Tab", "Tab", 9);
    const info = await b.ev(`(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const target = (getComputedStyle(e).opacity === '0' && e.nextElementSibling) ? e.nextElementSibling : e;
      const s = getComputedStyle(target);
      const indicator = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
      const box = e.getBoundingClientRect();
      return { key: e.id || e.getAttribute('href') || e.textContent.trim().slice(0, 30) || e.tagName, indicator, visible: box.width > 0 && box.height > 0 };
    })()`);
    if (!info) break;
    if (stops.length && stops[0].key === info.key && i > 3) break;
    stops.push(info);
  }
  const noIndicator = stops.filter((s) => !s.indicator || !s.visible).map((s) => s.key);
  check(stops.length > 15, "Keyboard: the finder is reachable by Tab", `${stops.length} focus stops`);
  check(noIndicator.length === 0, "Keyboard: every focus stop shows a focus indicator", noIndicator.join(", "));

  // ---------- 8. Responsive layouts ----------
  const LAYOUTS = [["desktop", 1440, 900], ["tablet", 820, 1180], ["mobile", 390, 844]];
  for (const [name, w, h] of LAYOUTS) {
    await b.viewport(w, h);
    await load();
    await b.ev(`(() => { T.choose('choose-cpu', 'amd-ryzen-5-5600x'); T.choose('choose-motherboard', 'asus-rog-strix-b550-i-gaming');
      T.choose('choose-memory', 'gskill-f4-3200c16q-64gvk'); T.choose('choose-gpu', 'nvidia-geforce-rtx-5090-founders-edition'); T.choose('choose-psu', 'corsair-sf750-2024'); return 1; })()`);
    await settle();
    const layout = await b.ev(`(() => ({
      sw: document.documentElement.scrollWidth,
      cols: getComputedStyle(document.querySelector('.finder-layout')).gridTemplateColumns.split(' ').length,
      sticky: getComputedStyle(document.getElementById('results')).position,
      bar: !document.getElementById('mobile-bar').hidden && getComputedStyle(document.getElementById('mobile-bar')).display !== 'none',
      slots: T.check('memory-slots-capacity').status
    }))()`);
    check(layout.sw <= w, `No horizontal overflow at ${w}px with long product names`, `scrollWidth ${layout.sw}`);
    if (name === "desktop") check(layout.cols === 2 && layout.sticky === "sticky" && !layout.bar, "Desktop: parts and results side by side, results stay in view", layout);
    else check(layout.cols === 1 && layout.bar, `${name}: single column with a 'See results' bar`, layout);
    check(layout.slots === "incompatible", `${name}: 4-module kit on a 2-slot Mini-ITX board flagged`, layout.slots);
    await shot(`finder-${name}-build`, { full: true, results: name === "desktop" });
    if (name !== "desktop") {
      await b.ev("document.getElementById('results').scrollIntoView(); 1");
      await sleep(300);
      await shot(`finder-${name}-results-viewport`, { full: false });
      const barHidden = await b.ev("document.getElementById('mobile-bar').hidden");
      check(barHidden, `${name}: results bar hides when the results are on screen`);
    }
  }
  await b.viewport(390, 844);
  await load();
  await b.ev("document.querySelector('.nav-toggle').click(); 1");
  const nav = await b.ev("({ open: getComputedStyle(document.getElementById('site-nav')).display, expanded: document.querySelector('.nav-toggle').getAttribute('aria-expanded') })");
  check(nav.open === "block" && nav.expanded === "true", "Mobile menu works on the finder page", nav);


  // ---------- 9. Upgrade plans ----------
  const AM4 = `T.choose('choose-cpu', 'amd-ryzen-5-5600x'); T.choose('choose-motherboard', 'asus-prime-b450m-a-ii');
    T.choose('choose-memory', 'gskill-f4-3600c16d-32gvkc'); T.choose('choose-gpu', 'sapphire-pulse-rx-9070-xt'); T.choose('choose-psu', 'corsair-rm850x-2024');`;
  const planInfo = `(() => T.qa('#upgrade-plans .plan').map(p => ({
    id: p.dataset.plan, kind: p.dataset.kind, status: p.dataset.status,
    label: p.querySelector('.plan-status .pill').textContent.trim(),
    title: p.querySelector('.plan-title').textContent,
    roles: [...p.querySelectorAll('.plan-change')].map(c => c.dataset.role + (c.dataset.required === 'true' ? '*' : '')),
    text: p.textContent
  })))()`;
  await b.viewport(1440, 900);
  await load();
  const fresh = await b.ev(`(() => ({
    selects: T.qa('select[id^=choose-]').map(s => s.value),
    targets: T.qa('input[name=upgrade-target]:checked').length, slow: T.qa('input[name=upgrade-slow]:checked').length,
    priority: T.q('input[name=upgrade-priority]:checked').value, scope: T.q('input[name=upgrade-scope]:checked').value,
    budget: T.q('#pref-budget').value, empty: T.q('#upgrade-plans .empty-state') && T.q('#upgrade-plans .empty-state').textContent,
    status: T.q('#upgrade-plans').dataset.status, navLink: !!T.q('.site-nav a[href="#upgrades"]')
  }))()`);
  check(fresh.selects.every((v) => v === "") && fresh.targets === 0 && fresh.slow === 0 && fresh.budget === "", "New visitors start with no parts or upgrade choices preselected", fresh.selects);
  check(fresh.priority === "balance" && fresh.scope === "drop-in", "Default preferences: balanced, keep my motherboard", fresh);
  check(fresh.status === "need-parts" && /Add at least your processor and motherboard/.test(fresh.empty) && fresh.navLink, "Plans ask for the current PC first", fresh.status);

  const dropIn = await b.ev(`(async () => { ${AM4} T.tick('upgrade-target', 'cpu'); return ${planInfo}; })()`);
  check(dropIn.length >= 1 && dropIn.length <= 5, "Drop-in processor plans are shown (1 to 5)", dropIn.map((p) => p.title));
  check(dropIn.every((p) => p.kind === "drop-in" && !p.roles.some((r) => r.startsWith("motherboard"))), "Keep my motherboard: no plan changes the motherboard", dropIn.map((p) => p.roles.join("+")));
  check(dropIn.every((p) => /Why it's suggested/.test(p.text) && /Not priced yet\./.test(p.text) && !/\$\d/.test(p.text)), "Every plan says why, and shows no price until the visitor enters one");
  check(dropIn.every((p) => p.status !== "compatible" || !/Still to verify/.test(p.text)), "A plan with items to verify is never shown as compatible", dropIn.map((p) => p.label));
  const notices = await b.ev("T.qa('#upgrade-plans .plan-notices li').map(l => l.textContent)");
  check(notices.some((n) => /don't guarantee better real-world performance/.test(n)) && notices.some((n) => /small catalog/.test(n)), "Performance and catalog-size notices are shown", notices);
  check(notices.some((n) => /Allow a new platform/.test(n)), "Explains how to include platform changes");

  const platform = await b.ev(`(async () => { T.radio('upgrade-scope', 'platform'); return ${planInfo}; })()`);
  const am5 = platform.filter((p) => p.kind === "platform");
  check(am5.length >= 1, "Allow a new platform: AM5 plans appear", platform.map((p) => p.title));
  check(am5.every((p) => ["cpu", "motherboard*", "memory*"].every((r) => p.roles.includes(r)) && /DDR4 memory can't be used/.test(p.text) && /F5-/.test(p.text)),
    "AM4 → AM5 plans include the processor, an AM5 motherboard and DDR5 memory", am5.map((p) => p.roles.join("+")));
  check(am5.every((p) => /BIOS version/.test(p.text) && /installed BIOS version can't be known/.test(p.text)), "A new board's unknown BIOS version is listed to verify");
  check(am5.every((p) => /CPU cooler wasn't entered/.test(p.text)), "Platform plans say the cooler wasn't checked");
  check(platform.every((p) => !/\bscore\b|\btier\b|\bfps\b|benchmark/i.test(p.text)), "No scores, tiers or benchmark figures in plans");
  await b.ev("document.getElementById('upgrades').scrollIntoView(); 1");
  await sleep(250);
  await shot("plans-desktop-viewport", { full: false });

  // Prices: entered per part, shared across plans, focus kept while typing.
  // First only the processor (a partial subtotal with required parts unpriced), then every part.
  const priced = await b.ev(`(async () => {
    const wait = (ms) => new Promise(x => setTimeout(x, ms));
    const priceText = (c) => { const q = (s) => c.querySelector(s); return { subtotal: q('.plan-price-total') && q('.plan-price-total').textContent,
      missing: q('.plan-price-missing') && q('.plan-price-missing').textContent, budget: q('.plan-budget') && q('.plan-budget').textContent,
      budgetClass: q('.plan-budget') && q('.plan-budget').className, warnings: [...c.querySelectorAll('.plan-price-warnings li')].map(l => l.textContent), block: q('.plan-price').textContent }; };
    const card = T.qa('#upgrade-plans .plan').find(p => p.dataset.kind === 'platform');
    const id = card.dataset.plan;
    const find = () => T.qa('#upgrade-plans .plan').find(p => p.dataset.plan === id);
    const r = { unpriced: priceText(card) };
    card.querySelector('details.plan-prices').open = true;
    const inputs = [...card.querySelectorAll('input[data-price-for]')];
    const ids = inputs.map(i => i.id);
    r.labels = inputs.map(i => i.labels[0].textContent);
    const values = [180, 110, 95];
    const set = async (i) => { const e = document.getElementById(ids[i]); e.focus(); e.value = String(values[i] || 50); e.dispatchEvent(new Event('input', { bubbles: true })); await wait(600); };
    T.type('pref-budget', '600'); await wait(450);
    await set(0);
    r.partial = priceText(find());
    for (let i = 1; i < inputs.length; i++) await set(i);
    const again = find();
    r.n = inputs.length; r.focus = document.activeElement && document.activeElement.id === ids[ids.length - 1]; r.open = again.querySelector('details.plan-prices').open;
    r.full = priceText(again);
    T.type('pref-budget', '5000'); await wait(450);
    const b3 = find();
    r.within = b3 && b3.querySelector('.plan-budget') && b3.querySelector('.plan-budget').textContent;
    r.withinFirst = T.q('#upgrade-plans .plan[data-kind="platform"]').dataset.plan === id;
    // Over budget: the plan is labelled, and ranks below plans that aren't over budget (so it may leave the top five).
    T.type('pref-budget', '200'); await wait(450);
    const order = T.qa('#upgrade-plans .plan').map(p => p.dataset.plan);
    const b2 = find();
    r.over = b2 ? b2.querySelector('.plan-budget') && b2.querySelector('.plan-budget').textContent : 'moved out of the top five';
    r.overLast = !b2 || order.indexOf(id) === order.length - 1;
    r.notices = T.qa('#upgrade-plans .plan-notices li').map(l => l.textContent);
    r.anyTotal = T.qa('#upgrade-plans .plan-price').some(x => /\bTotal\b/i.test(x.textContent));
    return r;
  })()`);
  const expectedTotal = [180, 110, 95].slice(0, priced.n).reduce((a, c) => a + c, 0) + Math.max(0, priced.n - 3) * 50;
  const SHIPPING = "Shipping, taxes and other costs aren't included. This is not the full cost of the upgrade.";
  check(/^Not priced yet\./.test(priced.unpriced.missing || "") && !priced.unpriced.subtotal && priced.unpriced.warnings.some((w) => /^Needed with this upgrade and not priced yet: .+/.test(w)), "No prices: no figure shown; unpriced required parts listed", priced.unpriced);
  check(priced.labels.every((l) => /\(\$( each, ×\d+)?\)$/.test(l)), "Price fields are labelled in dollars", priced.labels);
  check(priced.partial.subtotal === `Subtotal for priced parts: $180 (1 of ${priced.n} parts priced)`, "Missing prices: subtotal of priced parts only, with a dollar sign and a count", priced.partial.subtotal);
  check(priced.partial.budget === "Budget $600 · $420 remaining before the unpriced parts" && /is-partial/.test(priced.partial.budgetClass), "Remaining budget shown, qualified while parts are unpriced", priced.partial.budget);
  check(priced.partial.warnings.some((w) => /^Needed with this upgrade and not priced yet: .+\. The cost will be higher once they're added\.$/.test(w)) && priced.partial.warnings.includes(SHIPPING), "Unpriced required parts, shipping and taxes are warned about", priced.partial.warnings);
  check(priced.full.subtotal === `Subtotal for priced parts: $${expectedTotal} (all ${priced.n} parts priced)`, "Every price entered: still a parts subtotal (visitor prices only)", priced.full.subtotal);
  check(priced.full.budget === `Budget $600 · $${600 - expectedTotal} remaining` && /is-within/.test(priced.full.budgetClass), "Remaining budget when every part is priced", priced.full.budget);
  check(priced.full.warnings.includes(SHIPPING) && priced.full.warnings.some((w) => /^You may also need a CPU cooler that supports AM5/.test(w)), "Fully priced plans still warn about shipping, taxes and a possible extra cooler", priced.full.warnings);
  check(!priced.anyTotal, "No plan describes a price as a total");
  check(priced.focus && priced.open, "Typing a price keeps focus and the price fields open", priced);
  check(/\$\d[\d,]* remaining$/.test(priced.within || "") && priced.withinFirst, "Within budget ranks first among plans of the same size (budget is the fifth ordering rule)", priced.within);
  check((/^\$\d[\d,]* over your budget of \$200/.test(priced.over || "") || priced.over === "moved out of the top five") && priced.overLast, "An over-budget plan is labelled and ranked below the others", priced.over);
  check(priced.notices.some((n) => /only counts as within budget once every part in it is priced/.test(n)) && priced.notices.some((n) => /Shipping, taxes and any unpriced parts aren't included/.test(n)), "Budget notices explain the subtotal and its limits", priced.notices);
  await b.ev("(() => { const c = T.qa('#upgrade-plans .plan').find(p => p.dataset.kind === 'platform'); c.scrollIntoView(); return 1; })()");
  await sleep(250);
  await shot("plans-desktop-priced", { full: false });

  // Technical details on request
  const tech = await b.ev(`(() => {
    const card = T.qa('#upgrade-plans .plan').find(p => p.dataset.kind === 'platform');
    const d = card.querySelector('details.plan-tech');
    const closed = !d.open; d.open = true;
    return { closed, tables: d.querySelectorAll('table').length, nowCol: [...d.querySelectorAll('thead th')].some(t => t.textContent === 'Now'),
      checks: d.querySelectorAll('.plan-checks .check').length, sources: [...d.querySelectorAll('a.source-link')].map(a => a.href), groups: d.querySelectorAll('.plan-groups .group-summary').length };
  })()`);
  check(tech.closed, "Technical details are closed until requested");
  check(tech.tables >= 1 && tech.nowCol && tech.groups === 3 && tech.checks >= 10, "Technical details: spec comparison, Core/Power/Fit and every check", tech);
  check(tech.sources.length >= 3 && tech.sources.every((u) => /^https:\/\//.test(u)), "Technical details link to the manufacturer sources", tech.sources.length);
  await b.ev("(() => { const c = T.qa('#upgrade-plans .plan').find(p => p.dataset.kind === 'platform'); c.querySelector('details.plan-tech').scrollIntoView(); return 1; })()");
  await sleep(250);
  await shot("plans-desktop-technical", { full: false });

  // Appearance preference vs compatibility confidence. With no graphics card, every catalog card is a candidate.
  // A case is entered, so cards whose length the maker doesn't label (catalog 0.1.2) keep a length warning.
  const look = await b.ev(`(async () => {
    T.choose('choose-gpu', '__none'); T.radio('upgrade-scope', 'drop-in');
    T.q('#optional-details').open = true; T.type('case-maxGpuLengthMm', '400'); T.type('case-maxGpuSlots', '4');
    await new Promise(x => setTimeout(x, 450));
    T.tick('upgrade-target', 'cpu', false); T.tick('upgrade-target', 'gpu');
    T.choose('pref-finish', 'white'); T.radio('upgrade-priority', 'appearance');
    await new Promise(x => setTimeout(x, 450));
    const plans = T.qa('#upgrade-plans .plan').map(p => ({ id: p.dataset.plan, open: +p.dataset.open, cls: p.dataset.classification,
      tag: (p.querySelector('.tag-class') || {}).textContent, text: p.textContent }));
    return plans;
  })()`);
  const opens = look.map((p) => p.open);
  check(look.length >= 1 && opens.every((o, i) => i === 0 || o >= opens[i - 1]), "Appearance priority: compatibility confidence still orders the plans (fewest open items first)", opens);
  const lengthUnknown = look.filter((p) => /asus|powercolor/.test(p.id));
  check(lengthUnknown.every((p) => /Graphics card length/.test(p.text) && p.open > look[0].open) && !/Graphics card length:/.test(look[0].text),
    "Cards with an unlabeled length keep their length warning and rank below confirmed ones", lengthUnknown.map((p) => `${p.id.split(":")[1]}=${p.open}`));
  check(look.every((p) => p.cls === "added" && p.tag === "Adds a part"), "Adding a card where there is none is labelled 'Adds a part'", look.map((p) => p.tag));
  const cls = await b.ev(`(async () => {
    T.choose('choose-gpu', 'sapphire-pulse-rx-9070-xt'); T.choose('pref-finish', ''); T.radio('upgrade-priority', 'balance');
    await new Promise(x => setTimeout(x, 450));
    const plans = T.qa('#upgrade-plans .plan').map(p => ({ cls: p.dataset.classification, tag: (p.querySelector('.tag-class') || {}).textContent, text: p.textContent, why: p.querySelector('.plan-why').textContent,
      dirs: [...p.querySelectorAll('.plan-tech tbody tr')].map(r => r.lastElementChild.textContent) }));
    return plans;
  })()`);
  check(cls.length >= 1 && cls.every((p) => ["Potential upgrade", "Alternative"].includes(p.tag)), "Graphics card plans are labelled potential upgrade or alternative", cls.map((p) => p.tag));
  check(cls.filter((p) => p.cls === "alternative").every((p) => /not a confirmed upgrade/.test(p.text) && !/Potential upgrade:/.test(p.text)), "Alternatives are never described as upgrades", cls.filter((p) => p.cls === "alternative").length);
  check(cls.some((p) => /the same video memory \(16 GB\), with different video memory type GDDR6 → GDDR7/.test(p.text)), "A 16 GB card with different verified capabilities is offered as an alternative", cls.map((p) => p.tag));
  check(cls.every((p) => p.dirs.length && p.dirs.every((d) => /Higher published value|Lower published value|Different capability|For reference|Not comparable/.test(d))), "Technical details state each difference without performance claims");
  check(cls.every((p) => !/\bfaster than\b|better performance|\bscore\b|benchmark/i.test(p.why)), "No performance claims in why a plan is suggested", cls.map((p) => p.why.slice(0, 80)));
  await b.ev("T.choose('choose-gpu', '__none'); T.radio('upgrade-priority', 'appearance'); T.choose('pref-finish', 'white'); 1");
  await settle();
  const slowRes = await b.ev(`(async () => { T.tick('upgrade-target', 'gpu', false); T.tick('upgrade-slow', 'games'); T.radio('upgrade-priority', 'performance'); const p = ${planInfo}; return p.map(x => x.roles[0]); })()`);
  check(slowRes.length >= 1 && slowRes.every((r) => ["gpu", "cpu"].includes(r.replace("*", ""))), "'Games feel slow' looks at the graphics card and processor", slowRes);

  // Start over clears preferences and prices
  const cleared = await b.ev(`(() => { T.reset(); return { targets: T.qa('input[name=upgrade-target]:checked').length, slow: T.qa('input[name=upgrade-slow]:checked').length,
    finish: T.q('#pref-finish').value, budget: T.q('#pref-budget').value, status: T.q('#upgrade-plans').dataset.status }; })()`);
  check(cleared.targets === 0 && cleared.slow === 0 && cleared.finish === "" && cleared.budget === "" && cleared.status === "need-parts", "Start over clears the upgrade preferences too", cleared);

  // Layouts
  for (const [name, w, h] of [["tablet", 820, 1180], ["mobile", 390, 844]]) {
    await b.viewport(w, h);
    await load();
    await b.ev(`(() => { ${AM4} T.tick('upgrade-target', 'cpu'); T.radio('upgrade-scope', 'platform'); return 1; })()`);
    await settle();
    const lay = await b.ev(`(() => ({ sw: document.documentElement.scrollWidth, cols: getComputedStyle(document.querySelector('.upgrade-layout')).gridTemplateColumns.split(' ').length, plans: T.qa('#upgrade-plans .plan').length }))()`);
    check(lay.sw <= w && lay.cols === 1 && lay.plans >= 1, `${name}: plans in one column without horizontal overflow`, lay);
    await b.ev("document.getElementById('upgrade-plans').scrollIntoView(); document.getElementById('mobile-bar').style.visibility = 'hidden'; 1");
    await sleep(250);
    await shot(`plans-${name}-viewport`, { full: false });
    await b.ev("document.getElementById('mobile-bar').style.visibility = ''; 1");
  }
  await b.viewport(1440, 900);
  await load();
  await b.ev(`(() => { ${AM4} T.tick('upgrade-target', 'cpu'); T.radio('upgrade-scope', 'platform'); return 1; })()`);
  await settle();
  await b.ev("(() => { const r = document.getElementById('results'); r.style.position = 'static'; r.style.maxHeight = 'none'; r.style.overflow = 'visible'; document.querySelector('.upgrade-form').style.position = 'static'; return 1; })()");
  await shot("plans-desktop-full", { full: true });

  // ---------- 10. Privacy and safety ----------
  const origin = new URL(URL_).origin;
  const offsite = [...new Set(b.requests)].filter((u) => !u.startsWith(origin) && !/^(data|about|blob):/.test(u) && !isAnalyticsUrl(u)); // Cloudflare Web Analytics is the one allowed exception
  check(offsite.length === 0, "No requests to other sites (manufacturer links are never fetched)", offsite.length ? offsite.join(", ") : `${b.requests.length} requests, all same-origin`);
  const storage = await b.ev("({ cookies: document.cookie, local: localStorage.length, session: sessionStorage.length })");
  check(!storage.cookies && storage.local === 0 && storage.session === 0, "Nothing stored in the browser (no cookies or storage)", storage);
  const inj = await b.ev(`(async () => {
    T.choose('choose-gpu', '__manual'); T.type('m-gpu-name', '<img src=x onerror=alert(1)>');
    await new Promise(x => setTimeout(x, 350));
    return { imgs: document.querySelectorAll('#results img').length, shown: document.getElementById('results').innerText.includes('<img src=x') };
  })()`);
  check(inj.imgs === 0 && inj.shown, "Visitor text is shown as text, never as markup", inj);
  check(b.problems.length === 0, "No console errors, warnings, CSP violations or exceptions", b.problems.join(" || "));
} catch (err) {
  check(false, "Test run completed", err.stack || err.message);
} finally {
  await b.close();
  if (server) await server.close();
}

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}  ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
