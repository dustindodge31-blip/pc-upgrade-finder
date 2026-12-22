// Emergency fallback release (tools/emergency-fallback.js; checklist section 3b). Fast checks, no browser.
// The end-to-end test, with both Cloudflare settings, a browser and the restore, is tools/fallback-test.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, cp, readFile, writeFile, rm, readdir } from "node:fs/promises";
import { join, resolve, dirname, relative, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import {
  applyFallback, checkFallback, readPhase1, placeholderFor, securityBlock,
  PLACEHOLDER_HTML, PLACEHOLDER_JS, PLACEHOLDER_JSON, PLACEHOLDER_CSS, PHASE1_FILES, NOTICE_TITLE
} from "../tools/emergency-fallback.js";
import { loadCatalog } from "../public/assets/js/finder/data.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const PUBLIC = join(REPO, "public");

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full, base)));
    else out.push(relative(base, full).split(sep).join("/"));
  }
  return out;
}

/** A fallback built from the current public/ in a temporary folder, with the release's file list and headers. */
async function build() {
  const dir = await mkdtemp(join(tmpdir(), "puf-fallback-unit-"));
  await cp(PUBLIC, join(dir, "public"), { recursive: true });
  const release = { files: await walk(PUBLIC), headers: await readFile(join(PUBLIC, "_headers"), "utf8") };
  const r = await applyFallback(dir, readPhase1(REPO));
  return { dir, release, r };
}

test("fallback: Phase 1 files come from the Phase 1 commit and match their pinned hashes", () => {
  const p1 = readPhase1(REPO);
  assert.deepEqual(Object.keys(p1).sort(), Object.keys(PHASE1_FILES).sort());
  assert.match(p1["index.html"].toString("utf8"), /Preview build: engine in development/);
  assert.doesNotMatch(p1["index.html"].toString("utf8"), /href="finder\//);
});

test("fallback: built from the release, it is valid and covers every release file in both layouts", async () => {
  const { dir, release, r } = await build();
  try {
    assert.deepEqual(await checkFallback(dir, release), []);
    assert.equal(r.site.length, release.files.length - 1); // every file but _headers
    for (const f of release.files.filter((x) => x !== "_headers")) {
      for (const base of ["public", "public/public", "."]) await readFile(join(dir, base, f)); // exists
    }
    const finder = await readFile(join(dir, "public", "finder", "index.html"), "utf8");
    assert.equal(finder, PLACEHOLDER_HTML);
    for (const f of release.files.filter((x) => x.startsWith("data/catalog/"))) {
      const j = JSON.parse(await readFile(join(dir, "public", f), "utf8"));
      assert.equal(j.withdrawn, true);
      assert.deepEqual(j.entries, []);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("fallback: keeps the release's security headers and drops 1-hour caching from placeholders", async () => {
  const { dir, release } = await build();
  try {
    const h = await readFile(join(dir, "public", "_headers"), "utf8");
    assert.deepEqual(securityBlock(h), securityBlock(release.headers));
    assert.doesNotMatch(h, /\/assets\/\*/);
    assert.match(h, /\/assets\/css\/styles\.css\n\s+Cache-Control: public, max-age=3600/);
    assert.equal(await readFile(join(dir, "_headers"), "utf8"), h);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("fallback check: rejects real catalog data, a missing /public/ copy, changed headers and a changed Phase 1 file", async () => {
  const { dir, release } = await build();
  try {
    await cp(join(PUBLIC, "data", "catalog", "cpus.json"), join(dir, "public", "data", "catalog", "cpus.json"));
    await rm(join(dir, "public", "public", "finder", "index.html"));
    const h = join(dir, "public", "_headers");
    await writeFile(h, (await readFile(h, "utf8")).replace("X-Frame-Options: DENY", "X-Frame-Options: SAMEORIGIN"));
    const home = join(dir, "public", "index.html");
    await writeFile(home, (await readFile(home, "utf8")) + "<!-- changed -->");
    const problems = (await checkFallback(dir, release)).join("\n");
    assert.match(problems, /public\/data\/catalog\/cpus\.json isn't a fallback placeholder/);
    assert.match(problems, /public\/data\/catalog\/cpus\.json contains catalog data/);
    assert.match(problems, /public\/public\/finder\/index\.html is missing/);
    assert.match(problems, /security headers differ/);
    assert.match(problems, /public\/index\.html isn't the Phase 1 file/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("fallback check: a release file without a fallback is reported", async () => {
  const { dir, release } = await build();
  try {
    const problems = await checkFallback(dir, { ...release, files: [...release.files, "assets/js/finder/new-module.js"] });
    assert.ok(problems.some((p) => /assets\/js\/finder\/new-module\.js has no fallback/.test(p)), problems.join("\n"));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("fallback placeholders: same type, no scripts in the page, no exports, imports or network use in the script", () => {
  assert.equal(placeholderFor("finder/index.html"), PLACEHOLDER_HTML);
  assert.equal(placeholderFor("assets/js/finder/engine.js"), PLACEHOLDER_JS);
  assert.equal(placeholderFor("data/catalog/meta.json"), PLACEHOLDER_JSON);
  assert.equal(placeholderFor("assets/css/finder.css"), PLACEHOLDER_CSS);
  assert.throws(() => placeholderFor("assets/img/photo.png"), /No safe placeholder/);
  assert.match(PLACEHOLDER_HTML, new RegExp(`<h1[^>]*>${NOTICE_TITLE}</h1>`));
  assert.doesNotMatch(PLACEHOLDER_HTML, /<script|<form|<input|<select/i);
  assert.doesNotMatch(PLACEHOLDER_JS, /^\s*(export|import)\b/m);
  assert.doesNotMatch(PLACEHOLDER_JS, /fetch\(|XMLHttpRequest|innerHTML|import\(/);
  assert.doesNotMatch(PLACEHOLDER_HTML + PLACEHOLDER_JS, /\bCompatible\b|\bIncompatible\b|Needs Verification/);
});

test("fallback placeholders: the release's catalog loader refuses the placeholder catalog", async () => {
  const fetchFn = async () => ({ ok: true, status: 200, json: async () => JSON.parse(PLACEHOLDER_JSON) });
  await assert.rejects(() => loadCatalog("/data/catalog/", fetchFn), /has kind withdrawn/);
});
