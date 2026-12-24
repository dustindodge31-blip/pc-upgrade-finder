// Complete visitor journey (Stage 6A). Development only. Not part of the website. No dependencies.
// Uses real mouse clicks (Chrome DevTools protocol) on desktop, tablet and mobile:
//   homepage → Find My Upgrade → compatibility finder → enter a PC → results → upgrade plans →
//   allow a new platform → enter prices → technical details → How results work → Catalog coverage →
//   Home → concept demos; plus the 404 page → finder.
// Checks navigation, layout overflow, honest labels, console and network at every step, and writes
// the final screenshots (homepage, finder, upgrade plans with a priced AM5 platform upgrade).
//
// Usage: node tools/journey-test.js [--dir public | --url https://site/] [--out <screenshot dir>]
// Exit code 0 when every check passes, 1 otherwise.

import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { startServer } from "./lib/static-server.js";
import { launchBrowser, sleep } from "./lib/browser.js";
import { isAnalyticsUrl } from "./lib/analytics.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : def; };
const REMOTE = opt("--url", null);
const DIR = resolve(REPO, opt("--dir", "public"));
const OUT = resolve(opt("--out", await mkdtemp(join(tmpdir(), "puf-journey-"))));
await mkdir(OUT, { recursive: true });
const VIEWPORTS = [["desktop", 1440, 900], ["tablet", 820, 1180], ["mobile", 390, 844]];

const results = [];
const check = (ok, name, detail = "") => results.push({ ok: !!ok, name, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });

let server = null;
let BASE = REMOTE;
if (!BASE) { server = await startServer(DIR); BASE = server.url; }
const origin = new URL(BASE).origin;
const b = await launchBrowser({ ignoreLog: (e) => /status of 404/.test(e.text) && /\/no-such-page$/.test(e.url || "") });

// ev() that tolerates the moment a navigation replaces the page.
async function safeEv(expr) { try { return await b.ev(expr); } catch { return undefined; } }
async function waitFor(expr, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await safeEv(`!!(${expr})`)) return true; await sleep(80); }
  return false;
}
/** A real mouse click in the middle of the first visible element matching selector (scrolled into view). */
async function click(selector) {
  const box = await b.ev(`(() => {
    const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== 'hidden'; });
    if (!e) return null;
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = e.getClientRects()[0]; // first line box, for links that wrap
    const x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, ok: !!hit && (e === hit || e.contains(hit) || (e.labels && [...e.labels].some(l => l.contains(hit)))), hit: hit ? hit.outerHTML.slice(0, 100) : 'nothing' };
  })()`);
  if (!box) throw new Error("No visible element for " + selector);
  if (!box.ok) throw new Error(`Click on ${selector} would land on ${box.hit}`);
  await sleep(120);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
    await b.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
}
async function navClick(selector) {
  // Narrow layouts (tablet and mobile) put the navigation behind the menu button.
  if (await b.ev("getComputedStyle(document.querySelector('.nav-toggle')).display !== 'none'")) { await click(".nav-toggle"); await sleep(200); }
  await click(selector);
}
const overflow = () => b.ev("document.documentElement.scrollWidth - document.documentElement.clientWidth");
const inView = (id) => b.ev(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })()`);
async function shot(name, full) {
  await b.ev("(() => { const m = document.getElementById('mobile-bar'); if (m) m.style.visibility = 'hidden'; return 1; })()");
  if (full) { await b.ev("window.scrollTo(0, 0); 1"); await sleep(150); }
  await b.screenshot(join(OUT, name + ".png"), full);
  await b.ev("(() => { const m = document.getElementById('mobile-bar'); if (m) m.style.visibility = ''; return 1; })()");
}
/** Screenshot of one element at full height (document coordinates). */
async function shotElement(name, selector) {
  await b.ev("document.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; }); 1");
  const r = await b.ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); const r = e.getBoundingClientRect(); return { x: r.left + scrollX - 12, y: r.top + scrollY - 12, width: r.width + 24, height: r.height + 24 }; })()`);
  const out = await b.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...r, scale: 1 } });
  const { writeFile } = await import("node:fs/promises");
  await writeFile(join(OUT, name + ".png"), Buffer.from(out.result.data, "base64"));
}
const choose = (id, v) => `(() => { const e = document.getElementById('${id}'); e.value = '${v}'; e.dispatchEvent(new Event('change', { bubbles: true })); })();`;

try {
  await b.reducedMotion(true);
  for (const [vp, w, h] of VIEWPORTS) {
    const mobile = w < 700;
    await b.viewport(w, h);

    // 1. Homepage → Find My Upgrade (header button on desktop and tablet, the menu on mobile)
    await b.open(new URL("/", BASE).href);
    check(await overflow() <= 0, `[${vp}] Homepage: no horizontal overflow`);
    await shot(`final-home-${vp}`, true);
    await navClick('.site-nav a.btn-primary');
    const arrived = await waitFor("location.pathname === '/finder/' && document.documentElement.dataset.finderReady === 'true'");
    check(arrived, `[${vp}] Find My Upgrade opens the working finder`, await safeEv("location.pathname"));

    // 2. Enter a PC from the catalog
    await b.ev(choose("choose-cpu", "amd-ryzen-5-5600x") + choose("choose-motherboard", "asus-tuf-gaming-b550-plus") + choose("choose-memory", "gskill-f4-3600c16d-32gvkc") +
      choose("choose-gpu", "sapphire-pulse-rx-9060-xt-oc-16gb") + choose("choose-psu", "seasonic-focus-gx-650") + "1");
    await sleep(300);
    const res = await b.ev(`(() => ({ verdict: document.getElementById('verdict-label') && document.getElementById('verdict-label').textContent,
      checks: document.querySelectorAll('#results [data-check]').length,
      notChecked: [...document.querySelectorAll('#results [data-check]')].filter(c => c.dataset.status === 'not-checked').length }))()`);
    check(res.checks === 17 && res.verdict === "Needs Verification", `[${vp}] Results: 17 checks; not called compatible while the case and cooler are unknown`, res);
    check(await overflow() <= 0, `[${vp}] Finder: no horizontal overflow`);
    if (mobile) {
      await click("#mobile-bar a");
      await sleep(300);
      check(await inView("results"), `[${vp}] Mobile "See results" bar jumps to the results`);
      await b.ev("window.scrollTo(0, 0); 1");
    }
    await shot(`final-finder-${vp}`, true);

    // 3. Upgrade plans: processor, allow a new platform, prices
    await navClick('.site-nav a[href="#upgrades"]');
    check(await waitFor("location.hash === '#upgrades'") && await inView("upgrades"), `[${vp}] Nav: Upgrade plans`);
    await click('input[name="upgrade-target"][value="cpu"]');
    await sleep(150);
    await click('input[name="upgrade-scope"][value="platform"]');
    await sleep(250);
    const planId = await b.ev("(() => { const p = document.querySelector('#upgrade-plans .plan[data-kind=platform]'); return p && p.dataset.plan; })()");
    check(!!planId, `[${vp}] An AM5 platform plan is offered`, planId || "none");
    const card = `document.querySelector('#upgrade-plans .plan[data-plan="${planId}"]')`;
    await click(`#upgrade-plans .plan[data-plan="${planId}"] details.plan-prices > summary`);
    await sleep(150);
    const priceIds = await b.ev(`[...${card}.querySelectorAll('input[data-price-for]')].map(i => i.id)`);
    const prices = [189, 159, 94, 30];
    await click("#pref-budget");
    await b.send("Input.insertText", { text: "600" });
    await sleep(500);
    for (let i = 0; i < priceIds.length; i++) {
      await click("#" + priceIds[i]);
      await b.ev(`(() => { const e = document.getElementById('${priceIds[i]}'); e.value = ''; return 1; })()`);
      await b.send("Input.insertText", { text: String(prices[i] || 50) });
      await sleep(650);
      if (i === 0) {
        const partial = await b.ev(`(() => { const c = ${card}; return c.querySelector('.plan-price').textContent; })()`);
        check(/Subtotal for priced parts: \$189 \(1 of \d parts priced\)/.test(partial) && /\$411 remaining before the unpriced parts/.test(partial) && /Needed with this upgrade and not priced yet/.test(partial),
          `[${vp}] One price entered: partial subtotal, qualified remaining budget, unpriced required parts`);
        await shotElement(`final-plan-card-am5-partial-${vp}`, `#upgrade-plans .plan[data-plan="${planId}"] .plan-price`);
      }
    }
    const priced = await b.ev(`(() => { const c = ${card}; return c && {
      roles: [...c.querySelectorAll('.plan-change')].map(x => x.dataset.role),
      label: c.querySelector('.plan-status .pill').textContent.trim(),
      total: c.querySelector('.plan-price-total') && c.querySelector('.plan-price-total').textContent,
      budget: c.querySelector('.plan-budget') && c.querySelector('.plan-budget').textContent,
      verify: !!c.querySelector('.plan-verify'), cls: c.dataset.classification, text: c.textContent }; })()`);
    const expectedTotal = priceIds.reduce((s, _, i) => s + (prices[i] || 50), 0);
    check(priced && ["cpu", "motherboard", "memory"].every((r) => priced.roles.includes(r)), `[${vp}] Platform plan lists processor, motherboard and memory`, priced && priced.roles);
    check(priced && priced.total === `Subtotal for priced parts: $${expectedTotal} (all ${priceIds.length} parts priced)`, `[${vp}] Subtotal uses only the prices typed in ($${expectedTotal})`, priced && priced.total);
    check(priced && priced.budget === `Budget $600 · $${600 - expectedTotal} remaining`, `[${vp}] Remaining budget from the visitor's own prices`, priced && priced.budget);
    check(priced && /Shipping, taxes and other costs aren't included/.test(priced.text) && !/\bTotal\b/.test(priced.text), `[${vp}] Price says what it leaves out and isn't called a total`);
    check(priced && priced.label.startsWith("Needs Verification") && priced.verify, `[${vp}] Priced plan still says what needs verifying (not called compatible)`, priced && priced.label);
    const claim = priced && priced.text.replace(/isn't shown to be faster|rated faster than the processor's official|doesn't by itself mean the part is faster/g, "").match(/.{0,60}\b(faster|fastest|benchmark\w*|fps|score)\b.{0,40}/i);
    check(priced && !claim, `[${vp}] No performance claims in the plan`, claim && claim[0]);
    check(await overflow() <= 0, `[${vp}] Upgrade plans: no horizontal overflow`);
    await b.ev(`(() => { ${card}.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); return 1; })()`);
    await sleep(200);
    await shot(`final-plans-priced-${vp}`, false);
    await shotElement(`final-plan-card-am5-priced-${vp}`, `#upgrade-plans .plan[data-plan="${planId}"]`);
    if (vp === "desktop") {
      await click(`#upgrade-plans .plan[data-plan="${planId}"] details.plan-tech > summary`);
      await sleep(200);
      const tech = await b.ev(`({ open: ${card}.querySelector('details.plan-tech').open, checks: ${card}.querySelectorAll('.plan-tech li.check').length })`);
      check(tech.open && tech.checks >= 17, `[${vp}] Technical details show every check`, tech);
      await shot("final-plans-priced-desktop-full", true);
    }

    // 4. Supporting explanations, then back home
    await navClick('.site-nav a[href="#guide"]');
    check(await waitFor("location.hash === '#guide'") && await inView("guide"), `[${vp}] Nav: How results work`);
    const guide = await b.ev("document.getElementById('guide').innerText");
    check(/show live prices/.test(guide) && /benchmark/.test(guide) && /date it was checked/.test(guide), `[${vp}] Explanations state the limits (no live prices, no benchmarks, dated sources)`);
    await navClick('.site-nav a[href="#coverage"]');
    check(await waitFor("location.hash === '#coverage'") && await inView("coverage"), `[${vp}] Nav: Catalog coverage`);
    await navClick('.site-nav a[href="../"]');
    check(await waitFor("location.pathname === '/' && document.readyState === 'complete'"), `[${vp}] Nav: back to the homepage`);
    await navClick('.site-nav a[href="#features"]');
    check(await waitFor("location.hash === '#features'") && await inView("features"), `[${vp}] Homepage nav: Concept demos`);
    await click('#features .section-lede a');
    check(await waitFor("location.pathname === '/finder/' && document.documentElement.dataset.finderReady === 'true'"), `[${vp}] Demos link to the real finder`);
    const fresh = await b.ev("[...document.querySelectorAll('select[id^=choose-]')].every(s => s.value === '')");
    check(fresh, `[${vp}] Returning to the finder starts empty (nothing stored)`);

    // 5. 404 → finder
    await b.open(new URL("/no-such-page", BASE).href);
    await click(".notfound-actions a.btn-ghost");
    check(await waitFor("location.pathname === '/finder/'"), `[${vp}] 404 page links to the finder`);
  }

  // Privacy and console across the whole journey
  const offsite = [...new Set(b.requests)].filter((u) => !u.startsWith(origin) && !/^(data|about|blob):/.test(u) && !isAnalyticsUrl(u)); // Cloudflare Web Analytics is the one allowed exception
  check(offsite.length === 0, "No requests to other sites during the journey", offsite.join(", ") || `${b.requests.length} requests, all same-origin`);
  check(!(await b.ev("document.cookie")) && (await b.ev("localStorage.length + sessionStorage.length")) === 0, "No cookies or browser storage used");
  check(b.problems.length === 0, "No console errors, warnings, CSP violations or exceptions", b.problems.join(" || "));
} catch (err) {
  check(false, "Journey completed", err.stack || err.message);
} finally {
  await b.close();
  if (server) await server.close();
}

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}  ${r.ok ? "" : r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Target: ${REMOTE || DIR}. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
