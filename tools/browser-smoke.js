// Browser, accessibility and deployment smoke test for PC Upgrade Finder.
// Development only. Not part of the website. No dependencies: drives a locally installed
// Chrome/Edge through the DevTools protocol using Node's built-in WebSocket (Node 22+).
//
// Usage:
//   node tools/browser-smoke.js [--dir public] [--out <screenshot dir>] [--compare <baseline screenshot dir>]
//   node tools/browser-smoke.js --url https://example.pages.dev/  (test a deployed site instead of a folder)
//   node tools/browser-smoke.js --dir <repo copy> --setting old     (transitional release under the old setting)
//
// --dir      folder served as the Cloudflare "build output directory" (default: public)
// --out      where screenshots are written (default: a temp folder, printed at the end)
// --compare  pixel-compare each screenshot with a same-named PNG in this folder (deltas <= 2 levels ignored as render noise)
// --setting  which Cloudflare "Build output directory" is being tested: "new" (public, the default) expects
//            development paths to return 404; "old" (repository root, transitional release only) expects
//            them to be reachable, as they are on the live site today, and the root mirror to be served.
// Chrome path: set CHROME_PATH to override auto-detection.
// Exit code 0 when every check passes, 1 otherwise.

import { writeFile, mkdir, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { startServer } from "./lib/static-server.js";
import { launchBrowser, comparePng, sleep } from "./lib/browser.js";
import { isAnalyticsUrl, ANALYTICS } from "./lib/analytics.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : def; };
const DIR = resolve(REPO, opt("--dir", "public"));
const REMOTE = opt("--url", null);
const OUT = resolve(opt("--out", join(tmpdir(), "puf-smoke-" + Date.now())));
const COMPARE = opt("--compare", null);
const SETTING = opt("--setting", "new");
if (!["old", "new"].includes(SETTING)) { console.error('--setting must be "old" or "new"'); process.exit(1); }
const VIEWPORTS = [["desktop", 1440, 900], ["tablet", 820, 1180], ["mobile", 390, 844]];

const results = [];
const check = (ok, name, detail = "") => results.push({ ok: !!ok, name, detail: String(detail) });

// ---------- server ----------
let server = null;
let BASE = REMOTE;
if (!BASE) { server = await startServer(DIR); BASE = server.url; }
await mkdir(OUT, { recursive: true });

// ---------- HTTP-level checks (status codes and headers) ----------
async function status(path) { const r = await fetch(new URL(path, BASE), { redirect: "manual" }); return r; }
{
  const home = await status("/");
  check(home.status === 200, "Homepage responds 200", home.status);
  const csp = home.headers.get("content-security-policy") || "";
  check(/default-src 'self'/.test(csp), "Security headers applied (CSP)", csp ? "present" : "missing");
  const pp = home.headers.get("permissions-policy") || "";
  check(pp && !/interest-cohort/.test(pp), "Permissions-Policy has no interest-cohort", pp || "missing");
  check(home.headers.get("x-content-type-options") === "nosniff", "X-Content-Type-Options nosniff");
  const nf = await status("/this-page-does-not-exist");
  const nfText = await nf.text();
  check(nf.status === 404 && /This part isn/.test(nfText), "Unknown paths return the custom 404 page", nf.status);
  const finder = await status("/finder/");
  check(finder.status === 200 && /default-src 'self'/.test(finder.headers.get("content-security-policy") || ""), "Finder page responds 200 with the same security headers", finder.status);
  const finderNoSlash = await status("/finder");
  check([301, 308].includes(finderNoSlash.status) && /\/finder\/$/.test(finderNoSlash.headers.get("location") || ""), "/finder redirects to /finder/", finderNoSlash.status);
  if (SETTING === "new") {
    for (const p of ["/tests/", "/tools/release-check.js", "/docs/phase-2-technical-plan.md", "/README.md", "/public/index.html"]) {
      const r = await status(p);
      check(r.status === 404, `Development path not served: ${p}`, r.status);
    }
  } else {
    // Old setting: Cloudflare serves the whole repository, as the live site does today (technical plan 2.3).
    // The transitional commit must still serve the same site from its root mirror.
    const root = await (await status("/")).text();
    // Cloudflare Pages redirects /x/index.html to /x/ (308), so a redirect to /public/ is followed once.
    let pub = await status("/public/index.html");
    if ([301, 308].includes(pub.status) && /\/public\/$/.test(pub.headers.get("location") || "")) pub = await status("/public/");
    check(pub.status === 200 && (await pub.text()) === root, "Old setting: root mirror serves the same homepage as public/", pub.status);
    const readme = await status("/README.md");
    check(readme.status === 200, "Old setting: repository files reachable, as on today's live site (expected until the setting changes)", readme.status);
  }
}

// ---------- Chrome via CDP (tools/lib/browser.js) ----------
// The 404 page is requested on purpose; only that exact request's 404 log entry is expected.
const browser = await launchBrowser({ ignoreLog: (entry) => /status of 404/.test(entry.text) && (entry.url || "").endsWith("/this-page-does-not-exist") });
const { send, ev, viewport, problems, requests } = browser;
const open = (path, wait) => browser.open(new URL(path, BASE).href, wait);
const screenshot = (name, full = true) => browser.screenshot(join(OUT, name + ".png"), full);

try {
  // ---------- 1. Layout + screenshots at each viewport (reduced motion for deterministic images) ----------
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  for (const [name, w, h] of VIEWPORTS) {
    await viewport(w, h);
    await open("/");
    const sw = await ev("document.documentElement.scrollWidth");
    check(sw <= w, `No horizontal overflow at ${w}px`, `scrollWidth ${sw}`);
    await screenshot("home-" + name);
  }
  await viewport(1440, 900);
  await open("/this-page-does-not-exist");
  await screenshot("404-desktop", false);

  // Reduced motion honoured
  await open("/");
  check(await ev("getComputedStyle(document.querySelector('.scan-line')).display === 'none'"), "prefers-reduced-motion disables hero animation");
  await send("Emulation.setEmulatedMedia", { features: [] });

  // ---------- 2. Homepage behaviour ----------
  await viewport(1280, 900);
  await open("/");
  const behaviour = await ev(`(() => {
    const q = (s) => document.querySelector(s);
    const set = (s, v) => { const e = q(s); e.value = v; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); };
    const r = {};
    r.compatDefault = q('#compat-summary').textContent;
    set('#c-board', 'Y'); set('#c-gpu', '335');
    r.compatConflict = q('#compat-summary').textContent;
    set('#p-cpu', '200'); set('#p-gpu', '400'); set('#p-other', '100'); set('#p-current', '750');
    r.power = q('#p-total').textContent + ' / ' + q('#p-suggest').textContent + ' / warn=' + q('#p-meter').classList.contains('is-warn');
    set('#b-total', '1000'); ['gpu','cpu','ram','storage'].forEach((k, i) => set('#w-' + k, [5,0,0,0][i]));
    r.budget = q('#b-legend li').textContent;
    q('#tab-power').click();
    r.tabClick = !q('#panel-power').hidden && q('#panel-compat').hidden && q('#tab-power').getAttribute('aria-selected') === 'true';
    q('#tab-power').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    r.tabArrow = document.activeElement.id === 'tab-budget' && !q('#panel-budget').hidden;
    q('#tab-budget').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    r.tabHome = document.activeElement.id === 'tab-compat';
    q('#f-budget').value = '5'; q('#find-form').requestSubmit();
    r.findInvalid = q('#f-budget').getAttribute('aria-invalid') === 'true' && q('#find-result').hidden;
    q('#f-budget').value = '750'; q('#find-form').requestSubmit();
    r.findValid = !q('#find-result').hidden && /\\$750/.test(q('#find-result').textContent) && document.activeElement.id === 'find-result';
    return r;
  })()`);
  check(/No conflicts/.test(behaviour.compatDefault), "Compatibility demo: default combination", behaviour.compatDefault);
  check(/3 conflicts/.test(behaviour.compatConflict), "Compatibility demo: conflicts detected", behaviour.compatConflict);
  check(behaviour.power === "700 W / 1000 W / warn=true", "Power demo arithmetic and warning", behaviour.power);
  check(/\$1,000 \(100%\)/.test(behaviour.budget), "Budget demo split", behaviour.budget);
  check(behaviour.tabClick, "Tabs: click activates panel");
  check(behaviour.tabArrow && behaviour.tabHome, "Tabs: arrow and Home keys move focus and selection");
  check(behaviour.findInvalid, "Find form: out-of-range budget rejected");
  check(behaviour.findValid, "Find form: brief shown and focused");

  // ---------- 2b. Integration with the compatibility finder (Stage 6) ----------
  const integ = await ev(`(() => {
    const all = (s) => [...document.querySelectorAll(s)];
    const abs = (a) => new URL(a.getAttribute('href'), location.href).pathname;
    const finds = all('a').filter(a => /Find My Upgrade/.test(a.textContent));
    return {
      finds: finds.map(abs),
      openFinder: all('a').filter(a => /Open the compatibility finder/.test(a.textContent)).map(abs),
      demoBadges: all('#features .badge-demo').map(b => b.textContent.trim()),
      kicker: document.querySelector('#features .kicker').textContent,
      featuresLink: abs(document.querySelector('#features .section-lede a')),
      formLabel: document.querySelector('#find-form .find-demo-label').textContent,
      formButton: document.querySelector('#find-form button[type=submit]').textContent.trim(),
      limits: document.querySelector('#limits-note').textContent,
      text: document.body.innerText
    };
  })()`);
  check(integ.finds.length === 3 && integ.finds.every((p) => p === "/finder/"), "Every Find My Upgrade button opens /finder/", integ.finds.join(", "));
  check(integ.openFinder.length >= 1 && integ.openFinder.every((p) => p === "/finder/") && integ.featuresLink === "/finder/", "Finder links from the Find section and the demos", integ.openFinder.join(", "));
  check(integ.demoBadges.length === 3 && integ.demoBadges.every((t) => t === "Concept demo") && /concept demos/i.test(integ.kicker), "Phase 1 demos labelled as concept demos", integ.demoBadges.join(", "));
  check(/concept demo/i.test(integ.formLabel) && integ.formButton === "Preview my brief", "Upgrade brief labelled as a concept demo", integ.formButton);
  check(["ASUS motherboards only", "manufacturers' pages", "provisional", "no live prices", "no performance benchmarks", "Nothing you enter is sent or stored"].every((t) => integ.limits.includes(t)), "Limitations notice: catalog, manufacturer data, provisional results, prices, benchmarks, privacy");
  check(!/isn't live yet|When the engine launches|engine in development|estimate total system draw|ordered by impact/i.test(integ.text), "No outdated Phase 1 claims (engine not live, power estimates, impact ranking)");

  // ---------- 3. Mobile navigation ----------
  await viewport(390, 844);
  await open("/");
  const nav = await ev(`(() => {
    const t = document.querySelector('.nav-toggle'), n = document.querySelector('#site-nav');
    const s = [getComputedStyle(n).display];
    t.click(); s.push(getComputedStyle(n).display + '/' + t.getAttribute('aria-expanded'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    s.push(getComputedStyle(n).display + '/' + t.getAttribute('aria-expanded') + '/focus=' + (document.activeElement === t));
    return s.join(' -> ');
  })()`);
  check(nav === "none -> block/true -> none/false/focus=true", "Mobile menu opens, closes on Escape, returns focus", nav);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await open("/");
  await ev("document.querySelector('.nav-toggle').click(); 1");
  await sleep(200);
  await screenshot("home-mobile-menu", false);
  await send("Emulation.setEmulatedMedia", { features: [] });

  // ---------- 4. Accessibility ----------
  await viewport(1280, 900);
  await open("/");
  const a11y = await ev(`(() => {
    const all = (s) => [...document.querySelectorAll(s)];
    const r = {};
    r.lang = document.documentElement.lang;
    r.h1 = all('h1').length;
    const levels = all('h1,h2,h3,h4,h5,h6').map(h => +h.tagName[1]);
    r.headingSkips = levels.filter((l, i) => i > 0 && l > levels[i - 1] + 1).length;
    r.imgNoAlt = all('img:not([alt])').length;
    r.unlabeled = all('input, select, textarea').filter(e => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map(e => e.id || e.name);
    const ids = {}; all('[id]').forEach(e => ids[e.id] = (ids[e.id] || 0) + 1);
    r.dupIds = Object.keys(ids).filter(k => ids[k] > 1);
    r.brokenAria = [];
    for (const attr of ['aria-controls', 'aria-labelledby', 'aria-describedby']) {
      all('[' + attr + ']').forEach(e => e.getAttribute(attr).split(/\\s+/).forEach(id => { if (!document.getElementById(id)) r.brokenAria.push(attr + '=' + id); }));
    }
    const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || '').trim();
    r.unnamed = all('a[href], button').filter(e => !name(e)).map(e => e.outerHTML.slice(0, 60));
    r.landmarks = ['header', 'nav', 'main', 'footer'].filter(t => !document.querySelector(t));
    const skip = document.querySelector('.skip-link');
    r.skipLink = !!(skip && document.querySelector(skip.getAttribute('href')));
    // Contrast of the design's text tokens on its darkest and lightest panel backgrounds
    const css = getComputedStyle(document.documentElement);
    const hex = (v) => { v = v.trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) / 255); };
    const lum = (c) => { const [R, G, B] = c.map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
    const ratio = (a, b) => { const [x, y] = [lum(hex(a)), lum(hex(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    r.contrast = {};
    for (const fg of ['--text', '--text-soft', '--muted', '--blue']) for (const bg of ['--bg', '--panel-2'])
      r.contrast[fg + ' on ' + bg] = +ratio(css.getPropertyValue(fg), css.getPropertyValue(bg)).toFixed(2);
    return r;
  })()`);
  check(a11y.lang === "en", "Document language set", a11y.lang);
  check(a11y.h1 === 1, "Exactly one h1", a11y.h1);
  check(a11y.headingSkips === 0, "No skipped heading levels", a11y.headingSkips);
  check(a11y.imgNoAlt === 0, "Images have alt text", a11y.imgNoAlt);
  check(a11y.unlabeled.length === 0, "Form controls have labels", a11y.unlabeled.join(", "));
  check(a11y.dupIds.length === 0, "No duplicate ids", a11y.dupIds.join(", "));
  check(a11y.brokenAria.length === 0, "ARIA references resolve", a11y.brokenAria.join(", "));
  check(a11y.unnamed.length === 0, "Links and buttons have accessible names", a11y.unnamed.join(" | "));
  check(a11y.landmarks.length === 0, "Header, nav, main and footer landmarks present", a11y.landmarks.join(", "));
  check(a11y.skipLink, "Skip link targets main content");
  const lowContrast = Object.entries(a11y.contrast).filter(([, v]) => v < 4.5);
  check(lowContrast.length === 0, "Text colour tokens meet WCAG AA 4.5:1", Object.entries(a11y.contrast).map(([k, v]) => `${k} ${v}`).join("; "));

  // Keyboard: Tab through the whole page; every stop must be visible with a focus indicator
  await ev("window.scrollTo(0, 0); document.activeElement && document.activeElement.blur(); 1");
  const stops = [];
  for (let i = 0; i < 120; i++) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const info = await ev(`(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const target = (getComputedStyle(e).opacity === '0' && e.nextElementSibling) ? e.nextElementSibling : e;
      const s = getComputedStyle(target);
      const indicator = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none' || e.type === 'range';
      const box = e.getBoundingClientRect();
      return { key: e.id || e.name || e.className || e.tagName, indicator, visible: box.width > 0 && box.height > 0 };
    })()`);
    if (!info) break;
    if (stops.length && stops[0].key === info.key && i > 3) break; // wrapped around
    stops.push(info);
  }
  const noIndicator = stops.filter((s) => !s.indicator || !s.visible).map((s) => s.key);
  check(stops.length > 20, "Keyboard: page reachable by Tab", stops.length + " focus stops");
  check(noIndicator.length === 0, "Keyboard: every focus stop shows a focus indicator", noIndicator.join(", "));

  // ---------- 5. Compatibility engine runs in the browser under the site's CSP ----------
  await viewport(1280, 900);
  await open("/");
  const engine = await ev(`(async () => {
    const [e, m, d] = await Promise.all([import('/assets/js/finder/engine.js'), import('/assets/js/finder/model.js'), import('/assets/js/finder/data.js')]);
    const catalog = await d.loadCatalog();
    const build = m.createBuild({
      cpu: m.userPart('cpu', { socket: 'AM5', integratedGraphics: false }),
      motherboard: m.userPart('motherboard', { socket: 'AM4' }),
      gpu: m.noGpu()
    });
    const r = e.evaluateBuild(build);
    return { catalogSize: catalog.size, checks: r.checks.length, socket: r.checks[0].label, display: r.checks.find(c => c.id === 'display-output').status, verdict: r.verdict.status, groups: r.groups.map(g => g.id).join(',') };
  })()`);
  check(engine.checks === 17 && engine.groups === "core,power,fit", "Engine loads in the browser (17 checks, 3 groups)", JSON.stringify(engine));
  check(engine.socket === "Incompatible · based on your entries" && engine.display === "incompatible" && engine.verdict === "incompatible", "Engine evaluates a visitor-entered build in the browser", `${engine.socket}; verdict ${engine.verdict}`);
  check(Number.isInteger(engine.catalogSize), "Catalog JSON loads from the same site", `${engine.catalogSize} entries`);

  // ---------- 5b. Cloudflare Web Analytics: one official snippet per page, allowed by the CSP ----------
  for (const path of ["/", "/finder/", "/this-page-does-not-exist"]) {
    await open(path);
    const a = await ev(`(() => { const s = [...document.querySelectorAll('script[src*="cloudflareinsights"]')];
      return { n: s.length, src: s[0]?.getAttribute("src"), type: s[0]?.type, token: s[0] ? JSON.parse(s[0].dataset.cfBeacon || "{}").token : null,
        last: s[0] ? s[0] === [...document.body.children].filter((e) => e.tagName === "SCRIPT").pop() : false,
        loaded: performance.getEntriesByType("resource").some((e) => e.name === "${ANALYTICS.script}" && e.responseStatus === 200) }; })()`);
    const csp = (await fetch(new URL(path, BASE))).headers.get("content-security-policy") || "";
    const allowed = new RegExp(`script-src [^;]*${ANALYTICS.scriptOrigin.replace(/[.]/g, "\\.")}`).test(csp) && new RegExp(`connect-src [^;]*${ANALYTICS.beaconOrigin.replace(/[.]/g, "\\.")}`).test(csp);
    check(a.n === 1 && a.src === ANALYTICS.script && a.type === "module" && a.token === ANALYTICS.token && a.last && allowed,
      `Cloudflare Web Analytics on ${path}: one script with the site token, last in the body, allowed by the CSP`, `${a.n} script(s)`);
    console.log(`INFO  Analytics script on ${path}: ${a.loaded ? "loaded (HTTP 200)" : "not loaded (unreachable from this network or blocked); the page still works"}`);
  }

  // ---------- 6. Every request stays on this site ----------
  const origin = new URL(BASE).origin;
  const offsite = [...new Set(requests)].filter((u) => !u.startsWith(origin) && !/^(data|about|blob):/.test(u) && !isAnalyticsUrl(u)); // Cloudflare Web Analytics is the one allowed exception
  check(offsite.length === 0, "No requests to other sites", offsite.length ? offsite.join(", ") : `${requests.length} requests, all same-origin`);

  // ---------- 7. Console must be clean across everything above ----------
  check(problems.length === 0, "No console errors, warnings, CSP violations or exceptions", problems.join(" || "));

  // ---------- 8. Optional pixel comparison with a baseline ----------
  if (COMPARE) {
    await viewport(800, 600);
    await send("Page.navigate", { url: "about:blank" });
    await sleep(300);
    for (const f of (await readdir(COMPARE)).filter((x) => x.endsWith(".png"))) {
      const curPath = join(OUT, f);
      if (!existsSync(curPath)) continue;
      const diff = await comparePng(browser, join(COMPARE, f), curPath, readFile);
      const ok = typeof diff === "object" && diff.n === 0;
      check(ok, `Matches baseline: ${f}`, typeof diff === "object" ? `${diff.n} pixels differ beyond noise (largest channel delta ${diff.max})` : diff);
    }
  }
} catch (err) {
  check(false, "Test run completed", err.stack || err.message);
} finally {
  await browser.close();
  if (server) await server.close();
}

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}  ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Target: ${REMOTE || DIR}. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
