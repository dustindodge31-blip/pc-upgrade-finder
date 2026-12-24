// Tests for the Stage 1 deployment tooling: release-check.js and the local static server.
// Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, cp } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startServer, parseHeadersFile } from "../tools/lib/static-server.js";
import { ANALYTICS, ANALYTICS_SNIPPET } from "../tools/lib/analytics.js";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = join(REPO, "tools", "release-check.js");

const GOOD_HEADERS = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'

/assets/*
  Cache-Control: public, max-age=3600
`;
const page = (body = "", head = "") => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>T</title><link rel="stylesheet" href="assets/site.css">${head}</head><body id="top"><a href="#top">Top</a>${body}</body></html>`;

/** Build a throwaway repository with a valid public/ site, then apply `mutate`. */
async function fixture(mutate = async () => {}) {
  const repo = await mkdtemp(join(tmpdir(), "puf-fixture-"));
  const pub = join(repo, "public");
  await mkdir(join(pub, "assets"), { recursive: true });
  await writeFile(join(pub, "index.html"), page());
  await writeFile(join(pub, "404.html"), page("<h1>This part isn't in the build</h1>"));
  await writeFile(join(pub, "favicon.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>");
  await writeFile(join(pub, "_headers"), GOOD_HEADERS);
  await writeFile(join(pub, "assets", "site.css"), "body { color: #fff; }");
  await mkdir(join(repo, "tests"));
  await writeFile(join(repo, "README.md"), "# fixture");
  await mutate(repo, pub);
  return repo;
}

function runCheck(repo, extra = []) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [CHECK, "--repo", repo, ...extra], { encoding: "utf8" }) };
  } catch (e) {
    return { code: e.status, out: e.stdout };
  }
}

async function expectFailure(mutate, pattern, extra = []) {
  const repo = await fixture(mutate);
  try {
    const r = runCheck(repo, extra);
    assert.equal(r.code, 1, "release check should fail:\n" + r.out);
    assert.match(r.out, pattern);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
}

// ---------- release-check.js ----------
test("release check passes on a valid public/ site", async () => {
  const repo = await fixture();
  try {
    const r = runCheck(repo);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /9\/9 checks passed/);
  } finally { await rm(repo, { recursive: true, force: true }); }
});

test("release check passes on the real repository", () => {
  // Between the transitional commit and the cleanup (release checklist sections 2-6) the root mirror
  // is present on purpose, and only transitional mode applies.
  const mirrored = existsSync(join(REPO, "index.html"));
  const out = execFileSync(process.execPath, mirrored ? [CHECK, "--transitional"] : [CHECK], { encoding: "utf8" });
  assert.match(out, mirrored ? /checks passed \(transitional mode\)/ : /checks passed/);
});

test("fails when _headers still contains interest-cohort", () =>
  expectFailure((r, pub) => writeFile(join(pub, "_headers"), GOOD_HEADERS.replace("geolocation=()", "geolocation=(), interest-cohort=()")),
    /FAIL\s+_headers security headers.*interest-cohort/));

test("fails when the CSP allows an external or unsafe source", () =>
  expectFailure((r, pub) => writeFile(join(pub, "_headers"), GOOD_HEADERS.replace("script-src 'self'", "script-src 'self' https://cdn.example.com")),
    /FAIL\s+_headers security headers.*CSP allows/));

// Cloudflare Web Analytics is the single allowed external resource: exactly its script, and exactly its two
// origins in the matching CSP directives. Anything broader still fails.
const ANALYTICS_HEADERS = GOOD_HEADERS.replace("script-src 'self'; style-src 'self'",
  `script-src 'self' ${ANALYTICS.scriptOrigin}; style-src 'self'; connect-src 'self' ${ANALYTICS.beaconOrigin}`);

test("allows the Cloudflare Web Analytics snippet and its two CSP origins", async () => {
  const repo = await fixture(async (r, pub) => {
    await writeFile(join(pub, "_headers"), ANALYTICS_HEADERS);
    await writeFile(join(pub, "index.html"), page(ANALYTICS_SNIPPET));
  });
  try {
    const r = runCheck(repo);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /PASS\s+_headers security headers\s+CSP self-only except Cloudflare Web Analytics/);
  } finally { await rm(repo, { recursive: true, force: true }); }
});

test("fails when an analytics origin is in the wrong CSP directive", () =>
  expectFailure((r, pub) => writeFile(join(pub, "_headers"), GOOD_HEADERS.replace("script-src 'self'", `script-src 'self' ${ANALYTICS.beaconOrigin}`)),
    /FAIL\s+_headers security headers.*CSP allows/));

test("fails when the CSP allows another source next to the analytics origins", () =>
  expectFailure((r, pub) => writeFile(join(pub, "_headers"), ANALYTICS_HEADERS.replace(ANALYTICS.scriptOrigin, ANALYTICS.scriptOrigin + " https://cdn.example.com")),
    /FAIL\s+_headers security headers.*CSP allows/));

test("fails when a page loads a different script from the analytics host", () =>
  expectFailure((r, pub) => writeFile(join(pub, "index.html"), page(ANALYTICS_SNIPPET.replace("beacon.min.js", "other.js"))),
    /FAIL\s+No external URLs.*static\.cloudflareinsights\.com\/other\.js/));

test("fails when a page references a missing file", () =>
  expectFailure((r, pub) => writeFile(join(pub, "index.html"), page("", '<script src="assets/missing.js" defer></script>')),
    /FAIL\s+Local references resolve.*assets\/missing\.js/));

test("fails when a page references a file outside public/", () =>
  expectFailure((r, pub) => writeFile(join(pub, "index.html"), page('<a href="../README.md">readme</a>')),
    /FAIL\s+Local references resolve.*\.\.\/README\.md/));

test("fails when a page loads anything from an external URL", () =>
  expectFailure((r, pub) => writeFile(join(pub, "index.html"), page("", '<link rel="stylesheet" href="https://fonts.example.com/a.css">')),
    /FAIL\s+No external URLs/));

test("fails when an in-page anchor has no target", () =>
  expectFailure((r, pub) => writeFile(join(pub, "index.html"), page('<a href="#nowhere">x</a>')),
    /FAIL\s+In-page anchors have targets.*#nowhere/));

test("fails on inline scripts or style attributes the CSP would block", () =>
  expectFailure((r, pub) => writeFile(join(pub, "index.html"), page('<p style="color:red">x</p><script>alert(1)</script>')),
    /FAIL\s+HTML documents well-formed for the CSP.*inline style.*inline script/));

test("fails when development files are placed in public/", () =>
  expectFailure(async (r, pub) => {
    await mkdir(join(pub, "tests"));
    await writeFile(join(pub, "tests", "x.test.js"), "");
    await writeFile(join(pub, "NOTES.md"), "");
    await writeFile(join(pub, ".env"), "");
  }, /FAIL\s+No development files in public\/.*tests\/x\.test\.js.*NOTES\.md|FAIL\s+No development files in public\/.*\.env/));

test("fails when required public files are missing", () =>
  expectFailure((r, pub) => rm(join(pub, "404.html")), /FAIL\s+Required public files.*404\.html/));

test("normal mode fails when site files are left at the repository root", () =>
  expectFailure((repo) => writeFile(join(repo, "index.html"), page()), /FAIL\s+No site files at repository root.*index\.html/));

test("transitional mode passes when the root mirrors public/ exactly", async () => {
  const repo = await fixture(async (r, pub) => { await cp(pub, r, { recursive: true }); });
  try {
    const r = runCheck(repo, ["--transitional"]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Transitional root mirror matches public\//);
  } finally { await rm(repo, { recursive: true, force: true }); }
});

test("transitional mode fails when the root copy differs, is missing a file, or has extras", () =>
  expectFailure(async (repo, pub) => {
    await cp(pub, repo, { recursive: true });
    await writeFile(join(repo, "assets", "site.css"), "body { color: red; }");
    await rm(join(repo, "favicon.svg"));
    await writeFile(join(repo, "assets", "stale.js"), "");
  }, /FAIL\s+Transitional root mirror(?=.*differs: assets\/site\.css)(?=.*missing at root: favicon\.svg)(?=.*extra at root: assets\/stale\.js)/, ["--transitional"]));

// ---------- data files: source URLs are references only ----------
const catalogWith = (entries) => JSON.stringify({ schemaVersion: 1, kind: "cpu", entries });
const sourced = (url, extra = {}) => ({ id: "amd-test", sources: [{ id: "s1", url }], ...extra });

test("data files: https source references are allowed", async () => {
  const repo = await fixture(async (r, pub) => {
    await mkdir(join(pub, "data"), { recursive: true });
    await writeFile(join(pub, "data", "cpus.json"), catalogWith([sourced("https://www.amd.com/en/products/x")]));
  });
  try {
    const r = runCheck(repo);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /1 files, 1 reference URLs/);
  } finally { await rm(repo, { recursive: true, force: true }); }
});

test("data files: URLs outside source references fail", () =>
  expectFailure(async (r, pub) => {
    await mkdir(join(pub, "data"), { recursive: true });
    await writeFile(join(pub, "data", "cpus.json"), catalogWith([sourced("https://www.amd.com/a", { image: "https://cdn.amd.com/x.png" })]));
  }, /FAIL\s+Data files.*URL outside a source reference at \$\.entries\[0\]\.image/));

test("data files: non-https, script URLs, invalid JSON and synthetic data fail", () =>
  expectFailure(async (r, pub) => {
    await mkdir(join(pub, "data"), { recursive: true });
    await writeFile(join(pub, "data", "a.json"), catalogWith([sourced("http://www.amd.com/a")]));
    await writeFile(join(pub, "data", "b.json"), catalogWith([sourced("javascript:alert(1)")]));
    await writeFile(join(pub, "data", "c.json"), "{ not json");
    await writeFile(join(pub, "data", "d.json"), catalogWith([sourced("https://example.invalid/x", { synthetic: true })]));
  }, /FAIL\s+Data files(?=.*must use https)(?=.*b\.json: source reference must use https)(?=.*c\.json: invalid JSON)(?=.*synthetic test data)(?=.*placeholder or test domain)/));

test("pages and scripts still may not contain external URLs", () =>
  expectFailure((r, pub) => writeFile(join(pub, "assets", "x.js"), 'fetch("https://api.example.net/prices");'),
    /FAIL\s+No external URLs.*assets\/x\.js: https:\/\/api\.example\.net/));

// ---------- static server ----------
test("parseHeadersFile reads path rules and headers", () => {
  const rules = parseHeadersFile(GOOD_HEADERS);
  assert.equal(rules.length, 2);
  assert.ok(rules[0].pattern.test("/anything/at/all"));
  assert.ok(rules[1].pattern.test("/assets/x.css"));
  assert.ok(!rules[1].pattern.test("/index.html"));
  assert.deepEqual(rules[1].headers, [["Cache-Control", "public, max-age=3600"]]);
});

test("static server: headers, index, 404, redirect, hidden _headers and path traversal", async () => {
  const repo = await fixture(async (r, pub) => {
    await mkdir(join(pub, "finder"));
    await writeFile(join(pub, "finder", "index.html"), page());
  });
  const srv = await startServer(join(repo, "public"));
  try {
    const get = (p) => fetch(srv.url + p.replace(/^\//, ""), { redirect: "manual" });
    const home = await get("/");
    assert.equal(home.status, 200);
    assert.match(home.headers.get("content-security-policy"), /default-src 'self'/);
    assert.equal(home.headers.get("cache-control"), null);
    const css = await get("/assets/site.css");
    assert.equal(css.headers.get("cache-control"), "public, max-age=3600");
    assert.match(css.headers.get("content-type"), /text\/css/);
    assert.equal((await get("/finder/")).status, 200);
    const redirect = await get("/finder");
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get("location"), "/finder/");
    const missing = await get("/nope");
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /This part isn't in the build/);
    assert.equal((await get("/_headers")).status, 404);
    // Encoded traversal attempt must not escape the served folder
    const trav = await fetch(srv.url + "..%2f..%2fREADME.md");
    assert.notEqual(await trav.text(), "# fixture");
  } finally {
    await srv.close();
    await rm(repo, { recursive: true, force: true });
  }
});
