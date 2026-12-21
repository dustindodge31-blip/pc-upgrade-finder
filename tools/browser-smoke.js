// Browser, accessibility and deployment smoke test for PC Upgrade Finder.
// Development only. Not part of the website. No dependencies: drives a locally installed
// Chrome/Edge through the DevTools protocol using Node's built-in WebSocket (Node 22+).
//
// Usage:
//   node tools/browser-smoke.js [--dir public] [--out <screenshot dir>] [--compare <baseline screenshot dir>]
//   node tools/browser-smoke.js --url https://example.pages.dev/  (test a deployed site instead of a folder)
//
// --dir      folder served as the Cloudflare "build output directory" (default: public)
// --out      where screenshots are written (default: a temp folder, printed at the end)
// --compare  pixel-compare each screenshot with a same-named PNG in this folder (deltas <= 2 levels ignored as render noise)
// Chrome path: set CHROME_PATH to override auto-detection.
// Exit code 0 when every check passes, 1 otherwise.

import { spawn } from "node:child_process";
import { writeFile, mkdir, readFile, readdir, rm, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { startServer } from "./lib/static-server.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : def; };
const DIR = resolve(REPO, opt("--dir", "public"));
const REMOTE = opt("--url", null);
const OUT = resolve(opt("--out", join(tmpdir(), "puf-smoke-" + Date.now())));
const COMPARE = opt("--compare", null);
const VIEWPORTS = [["desktop", 1440, 900], ["tablet", 820, 1180], ["mobile", 390, 844]];

const results = [];
const check = (ok, name, detail = "") => results.push({ ok: !!ok, name, detail: String(detail) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("No Chrome or Edge found. Set CHROME_PATH.");
  return found;
}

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
  for (const p of ["/tests/", "/tools/release-check.js", "/docs/phase-2-technical-plan.md", "/README.md", "/public/index.html"]) {
    const r = await status(p);
    check(r.status === 404, `Development path not served: ${p}`, r.status);
  }
}

// ---------- Chrome via CDP ----------
const profile = await mkdtemp(join(tmpdir(), "puf-chrome-"));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(findChrome(), ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
  "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

let targets;
for (let i = 0; i < 60 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(250); }
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });

let msgId = 0;
const pending = new Map();
const problems = [];
const requests = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Network.requestWillBeSent") requests.push(m.params.request.url);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type))
    problems.push("console." + m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" "));
  // The 404 page is requested on purpose; only that exact request's 404 log entry is expected.
  if (m.method === "Log.entryAdded" && ["error", "warning"].includes(m.params.entry.level) &&
      !(/status of 404/.test(m.params.entry.text) && (m.params.entry.url || "").endsWith("/this-page-does-not-exist")))
    problems.push("log: " + m.params.entry.text + (m.params.entry.url ? " (" + m.params.entry.url + ")" : ""));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++msgId; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("evaluate failed: " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result.result.value;
}
async function viewport(w, h) { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }); }
async function open(path, wait = 900) {
  await send("Page.navigate", { url: new URL(path, BASE).href });
  await sleep(wait);
  await ev("new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r))");
}
async function screenshot(name, full = true) {
  // Freeze every animation at its start so screenshots are deterministic and comparable.
  await ev("document.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; }); 1");
  let clip;
  if (full) {
    const size = await ev("({ w: document.documentElement.clientWidth, h: document.documentElement.scrollHeight })");
    clip = { x: 0, y: 0, width: size.w, height: size.h, scale: 1 };
  }
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip } : {}) });
  await writeFile(join(OUT, name + ".png"), Buffer.from(r.result.data, "base64"));
}

await send("Runtime.enable");
await send("Log.enable");
await send("Page.enable");
await send("Network.enable");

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

  // ---------- 6. Every request stays on this site ----------
  const origin = new URL(BASE).origin;
  const offsite = [...new Set(requests)].filter((u) => !u.startsWith(origin) && !/^(data|about|blob):/.test(u));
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
      const a = (await readFile(join(COMPARE, f))).toString("base64");
      const b = (await readFile(curPath)).toString("base64");
      const diff = await ev(`(async () => {
        const load = (d) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = 'data:image/png;base64,' + d; });
        const [A, B] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})]);
        if (A.width !== B.width || A.height !== B.height) return 'size ' + A.width + 'x' + A.height + ' vs ' + B.width + 'x' + B.height;
        const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
        // Count pixels whose colour differs by more than 2 levels in any channel. Chrome's gradient
        // dithering varies by 1-2 levels between identical renders, so smaller deltas are noise.
        const p = px(A), q = px(B); let n = 0, max = 0;
        for (let i = 0; i < p.length; i += 4) {
          const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i+1] - q[i+1]), Math.abs(p[i+2] - q[i+2]));
          if (d > max) max = d;
          if (d > 2) n++;
        }
        return { n, max };
      })()`);
      const ok = typeof diff === "object" && diff.n === 0;
      check(ok, `Matches baseline: ${f}`, typeof diff === "object" ? `${diff.n} pixels differ beyond noise (largest channel delta ${diff.max})` : diff);
    }
  }
} catch (err) {
  check(false, "Test run completed", err.stack || err.message);
} finally {
  ws.close();
  chrome.kill();
  if (server) await server.close();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}  ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Target: ${REMOTE || DIR}. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
