// Local test of the emergency fallback release (docs/release-checklist.md, section 3b).
// Development only. Not part of the website. No dependencies beyond a local Chrome or Edge.
//
// Works on a throwaway local clone. It never pushes, never touches the working branch, and never contacts
// Cloudflare. Steps:
//   1. Clone the release ref (default HEAD), build the fallback there and commit it (as on the real branch).
//      With --fallback <ref>, the prepared fallback commit must have exactly the same tree.
//   2. emergency-fallback check: Phase 1 files, placeholders, headers, both layouts, full release coverage.
//   3. Under BOTH Cloudflare settings (output "." = clone root, "public" = clone/public):
//      every release path and its /public/ copy answers 200 with its own type and no hardware data,
//      security headers on every response, Phase 1 homepage and 404 page, and in a browser: the homepage
//      works, the finder page says "Finder temporarily unavailable" and offers no checks or recommendations.
//   4. Cached copies (Cloudflare edge or browser): an old finder page with fallback scripts shows the notice;
//      an old finder page with old scripts gets no catalog; the Phase 1 homepage with an old main.js works.
//   5. Restore: `git revert` of the fallback commit gives a tree identical to the release, and the release
//      passes the smoke and finder tests again under both settings.
//
// Usage: node tools/fallback-test.js [--ref HEAD] [--fallback <ref>] [--work <dir>] [--keep]
// Exit code 0 when every check passes, 1 otherwise.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile, cp } from "node:fs/promises";
import { join, resolve, dirname, extname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { startServer } from "./lib/static-server.js";
import { launchBrowser } from "./lib/browser.js";
import { applyFallback, checkFallback, releaseFromGit, securityBlock, placeholderFor, PHASE1_FILES, PHASE1_COMMIT, NOTICE_TITLE } from "./emergency-fallback.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : def; };
const REF = opt("--ref", "HEAD");
const FALLBACK = opt("--fallback", null);
const WORK = resolve(opt("--work", await mkdtemp(join(tmpdir(), "puf-fallback-"))));
const KEEP = args.includes("--keep");
await mkdir(WORK, { recursive: true });

const results = [];
const check = (ok, name, detail = "") => { results.push({ ok: !!ok, name }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + String(detail).split("\n")[0] : ""}`); };
const GIT_OPTS = { maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }; // line-ending warnings stay quiet
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", ...GIT_OPTS }).trim();
const gitBuf = (cwd, ...a) => execFileSync("git", a, { cwd, ...GIT_OPTS });
const ID = ["-c", "user.name=Fallback test", "-c", "user.email=fallback-test@localhost", "-c", "commit.gpgsign=false"];
function node(script, scriptArgs, cwd = REPO) {
  const r = spawnSync(process.execPath, [script, ...scriptArgs], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stdout || "") + (r.stderr || "");
  return { ok: r.status === 0, out, summary: (out.match(/^\d+\/\d+ checks passed.*$/m) || [out.trim().split("\n").pop()])[0] };
}
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const VERDICTS = /\bCompatible\b|\bIncompatible\b|Needs Verification|Not checked|upgrade plan/;

const sha = git(REPO, "rev-parse", REF);
const statusBefore = git(REPO, "status", "--porcelain");
const T = join(WORK, "fallback");
console.log(`Fallback test of release ${REF} (${sha.slice(0, 7)})${FALLBACK ? `, prepared fallback ${FALLBACK}` : ""}. Work folder: ${WORK}\n`);

let browser;
try {
  // 1. Build and commit the fallback in a throwaway clone
  git(WORK, "clone", "--quiet", "--no-hardlinks", REPO, T);
  git(T, "checkout", "--quiet", "--detach", sha);
  git(T, "remote", "remove", "origin"); // nothing in the clone can be pushed anywhere
  const built = await applyFallback(T);
  git(T, "add", "-A");
  git(T, ...ID, "commit", "--quiet", "-m", "Emergency fallback (test only)");
  const fsha = git(T, "rev-parse", "HEAD");
  const changed = git(T, "diff", "--name-only", sha, fsha).split("\n").filter(Boolean);
  const siteTops = new Set(built.site.map((f) => f.split("/")[0]).concat(["public", "_headers"]));
  check(changed.length > 0 && changed.every((f) => siteTops.has(f.split("/")[0])),
    "Fallback commit only changes site files (public/ and the root mirror)", `${built.site.length} site files, ${built.placeholders} placeholders, ${changed.length} paths changed`);
  if (FALLBACK) {
    const want = git(REPO, "rev-parse", FALLBACK + "^{tree}");
    check(want === git(T, "rev-parse", "HEAD^{tree}"), `Prepared fallback ${FALLBACK} is exactly the fallback of the release`, `tree ${want.slice(0, 12)}`);
    check(git(REPO, "rev-parse", FALLBACK + "^") === sha, `Prepared fallback ${FALLBACK} is a direct child of the release (pushes as a fast-forward)`);
  }

  // 2. Structural check
  const release = releaseFromGit(T, sha);
  const problems = await checkFallback(T, release);
  check(problems.length === 0, "emergency-fallback check: Phase 1 files, placeholders, headers, both layouts, full coverage", problems.join("; ") || `${release.files.length} release files covered`);
  const security = securityBlock(release.headers).map((l) => { const i = l.indexOf(":"); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; });
  const phase1 = Object.fromEntries(Object.keys(PHASE1_FILES).map((f) => [f, gitBuf(T, "show", `${PHASE1_COMMIT}:${f}`)]));
  const expected = (f) => (f in phase1 ? phase1[f] : Buffer.from(placeholderFor(f)));
  const urlOf = (f) => "/" + f.replace(/(^|\/)index\.html$/, "$1");
  const siteFiles = release.files.filter((f) => f !== "_headers");

  browser = await launchBrowser();
  const b = browser;

  // 3. Both settings
  for (const [setting, dir] of [["old ('.')", T], ["new ('public')", join(T, "public")]]) {
    const srv = await startServer(dir);
    try {
      let bad = [], hdr = [], cache = [];
      for (const f of siteFiles) {
        for (const prefix of ["", "/public"]) {
          const res = await fetch(new URL(prefix + urlOf(f), srv.url));
          const body = Buffer.from(await res.arrayBuffer());
          const type = res.headers.get("content-type") || "";
          let ok = res.status === 200 && type.startsWith(TYPES[extname(f)]) && body.equals(expected(f));
          if (ok && f.endsWith(".json")) { const j = JSON.parse(body.toString("utf8")); ok = j.withdrawn === true && Array.isArray(j.entries) && j.entries.length === 0; }
          if (!ok) bad.push(`${prefix + urlOf(f)} ${res.status} ${type}`);
          for (const [k, v] of security) if (res.headers.get(k) !== v) hdr.push(`${prefix + urlOf(f)} ${k}`);
          if (!(f in phase1) && /max-age=[1-9]/.test(res.headers.get("cache-control") || "")) cache.push(prefix + urlOf(f));
        }
      }
      check(bad.length === 0, `${setting}: all ${siteFiles.length * 2} release paths (site and /public/ copy) answer 200 with their own type and fallback content`, bad.slice(0, 4).join(", "));
      check(hdr.length === 0, `${setting}: release security headers on every response`, hdr.slice(0, 4).join(", "));
      check(cache.length === 0, `${setting}: placeholders aren't cached by browsers (restoring takes effect at once)`, cache.slice(0, 4).join(", "));
      const nf = await fetch(new URL("/no-such-page", srv.url));
      check(nf.status === 404 && Buffer.from(await nf.arrayBuffer()).equals(phase1["404.html"]) && security.every(([k, v]) => nf.headers.get(k) === v),
        `${setting}: unknown paths get the Phase 1 404 page with security headers`, nf.status);
      const hx = await fetch(new URL("/_headers", srv.url));
      check(hx.status === 404, `${setting}: _headers isn't served`, hx.status);

      // Browser
      b.problems.length = 0; b.requests.length = 0;
      await b.open(srv.url);
      const home = await b.ev(`({ title: document.title, preview: document.body.innerText.includes("Preview build: engine in development"), finderLink: !!document.querySelector('a[href$="finder/"]') })`);
      check(home.preview && /PC Upgrade Finder/.test(home.title) && !home.finderLink && b.problems.length === 0,
        `${setting}: Phase 1 homepage loads without errors and has no finder link`, b.problems[0] || home.title);
      for (const path of ["/finder/", "/public/finder/", "/public/"]) {
        b.problems.length = 0; b.requests.length = 0;
        await b.open(new URL(path, srv.url).href);
        if (path === "/public/") {
          const p = await b.ev(`document.body.innerText.includes("Preview build: engine in development")`);
          check(p && b.problems.length === 0, `${setting}: ${path} is the Phase 1 homepage`, b.problems[0] || "");
          continue;
        }
        const f = await b.ev(`({ h1: document.querySelector("h1")?.textContent.trim(), controls: document.querySelectorAll("form, input, select, textarea, button").length,
          scripts: document.scripts.length, text: document.body.innerText })`);
        const scriptReqs = b.requests.filter((u) => /\.js(\?|$)|\.json(\?|$)/.test(u));
        check(f.h1 === NOTICE_TITLE && f.controls === 0 && f.scripts === 0 && scriptReqs.length === 0 && !VERDICTS.test(f.text) && b.problems.length === 0,
          `${setting}: ${path} says "${NOTICE_TITLE}", runs no scripts, offers no checks or recommendations`, b.problems[0] || `${f.controls} controls, ${scriptReqs.length} script/data requests`);
      }
    } finally { await srv.close(); }
  }

  // 4. Cached copies of release files meeting the fallback
  const staleDir = async (name, overrides) => {
    const d = join(WORK, "stale-" + name);
    await rm(d, { recursive: true, force: true });
    await cp(join(T, "public"), d, { recursive: true });
    for (const f of overrides) {
      await mkdir(dirname(join(d, f)), { recursive: true });
      await writeFile(join(d, f), gitBuf(T, "show", `${sha}:public/${f}`));
    }
    return d;
  };
  const releaseJs = release.files.filter((f) => f.startsWith("assets/js/finder/"));
  {
    // a. Old finder page (edge-cached) + fallback scripts → notice, nothing runs
    const srv = await startServer(await staleDir("html", ["finder/index.html"]));
    try {
      b.problems.length = 0; b.requests.length = 0;
      await b.open(new URL("/finder/", srv.url).href, 1500);
      const r = await b.ev(`({ shown: document.querySelector("main")?.getAttribute("data-fallback") === "shown", h1: document.querySelector("main h1")?.textContent.trim(),
        controls: document.querySelectorAll("main form, main input, main select").length, text: document.querySelector("main")?.innerText || "" })`);
      const data = b.requests.filter((u) => u.includes("/data/"));
      check(r.shown && r.h1 === NOTICE_TITLE && r.controls === 0 && data.length === 0 && !VERDICTS.test(r.text),
        "Old finder page with fallback scripts: shows the notice, loads no catalog, offers no checks", b.problems[0] || `${data.length} data requests`);
    } finally { await srv.close(); }
  }
  {
    // b. Old finder page + old scripts (browser cache) + fallback catalog → the catalog is refused
    const srv = await startServer(await staleDir("js", ["finder/index.html", "assets/css/finder.css", ...releaseJs]));
    try {
      b.problems.length = 0; b.requests.length = 0;
      await b.open(new URL("/finder/", srv.url).href, 2000);
      await b.until(`document.querySelector("#part-cards [role=alert]")`, 5000);
      // Every real catalog entry (id and model name) from the release; none may reach the page.
      const entries = release.files.filter((f) => /^data\/catalog\/(?!meta)/.test(f))
        .flatMap((f) => JSON.parse(gitBuf(T, "show", `${sha}:public/${f}`).toString("utf8")).entries);
      const r = await b.ev(`({ alert: document.querySelector("#part-cards [role=alert]")?.textContent || "",
        values: [...document.querySelectorAll("option")].map(o => o.value), html: document.body.innerHTML,
        results: document.querySelector("#results-body")?.innerText || "" })`);
      const leaked = entries.filter((e) => r.values.includes(e.id) || r.html.includes(e.id) || r.html.includes(e.model));
      check(entries.length > 30 && /couldn't be loaded/.test(r.alert) && leaked.length === 0 && !/\b(Compatible|Incompatible)\b/.test(r.results),
        "Old finder page with old scripts: the fallback catalog is refused; none of the release's catalog parts or any verdict appears",
        leaked.length ? "leaked: " + leaked.slice(0, 3).map((e) => e.id).join(", ") : `${entries.length} catalog parts checked, manual entry only`);
    } finally { await srv.close(); }
  }
  {
    // c. Phase 1 homepage + a browser-cached release main.js → still works
    const srv = await startServer(await staleDir("main", ["assets/js/main.js"]));
    try {
      b.problems.length = 0;
      await b.open(srv.url);
      check(b.problems.length === 0 && await b.ev(`document.body.innerText.includes("Preview build: engine in development")`),
        "Phase 1 homepage with a cached release main.js: no errors", b.problems[0] || "");
    } finally { await srv.close(); }
  }
  await b.close(); browser = null;

  // 5. Restore the release
  git(T, ...ID, "revert", "--no-edit", fsha);
  const back = git(T, "diff", "--name-only", sha, "HEAD");
  check(back === "", "Restore: `git revert` of the fallback commit gives a tree identical to the release", back.split("\n").slice(0, 3).join(", ") || "no differences");
  const sNew = node(join(REPO, "tools", "browser-smoke.js"), ["--dir", join(T, "public"), "--setting", "new", "--out", join(WORK, "shots-restore-new")]);
  check(sNew.ok, "Restored release, new setting: browser smoke", sNew.summary);
  const sOld = node(join(REPO, "tools", "browser-smoke.js"), ["--dir", T, "--setting", "old", "--out", join(WORK, "shots-restore-old")]);
  check(sOld.ok, "Restored release, old setting: browser smoke", sOld.summary);
  const fin = node(join(REPO, "tools", "finder-browser-test.js"), ["--dir", join(T, "public"), "--out", join(WORK, "shots-restore-finder")]);
  check(fin.ok, "Restored release: finder test", fin.summary);
  for (const r of [sNew, sOld, fin]) if (!r.ok) console.log(r.out.split("\n").filter((l) => l.startsWith("FAIL")).join("\n"));

  check(git(REPO, "rev-parse", REF) === sha && git(REPO, "status", "--porcelain") === statusBefore, "The working branch and its files were not changed by the test");
} catch (err) {
  check(false, "Fallback test completed", err.stack || err.message);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (!KEEP) await rm(T, { recursive: true, force: true }).catch(() => {});
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} fallback checks passed. Work folder: ${WORK}`);
process.exit(failed ? 1 : 0);
