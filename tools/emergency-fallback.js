// Emergency fallback release (docs/release-checklist.md, section 3b). Development only. Not part of the website.
// No dependencies.
//
// Turns the current tree into the EMERGENCY FALLBACK: the Phase 1 homepage, and "Finder temporarily
// unavailable" in place of every Phase 2 page, script, stylesheet and catalog file. It works under both
// Cloudflare build output settings ("." and "public").
//
// Why every Phase 2 path gets a placeholder instead of being deleted: Cloudflare Pages keeps serving a
// cached copy of a file for up to a week after the active deployment stops containing it, but a file that
// IS in the active deployment is always served fresh (confirmed on staging; checklist section 3a).
//
// What the fallback contains:
//   public/                      what the "public" setting serves
//     Phase 1 files              index.html, 404.html, favicon.svg, assets/css/styles.css, assets/js/main.js,
//                                byte-identical to the Phase 1 commit (hashes pinned below)
//     _headers                   the release's security headers; 1-hour caching only on the Phase 1 assets
//     every other release file   a placeholder of the same type:
//                                  .html  the "Finder temporarily unavailable" page (no scripts)
//                                  .js    a script with no exports: an older module that imports from it fails
//                                         before it runs; if an old page loads it, it shows the notice instead
//                                  .json  valid JSON with no hardware data; kind "withdrawn" is rejected by the
//                                         release's catalog loader
//                                  .css   an empty stylesheet
//     public/                    a copy of the above, for "/public/..." URLs cached under the "." setting
//   <repository root>            a copy of public/ (except public/public), for the "." setting
//
// Usage:
//   node tools/emergency-fallback.js apply --confirm [--repo <dir>]
//       Rewrite the working tree into the fallback. Commit the result on a separate branch.
//   node tools/emergency-fallback.js check [--repo <dir>] [--release <git ref>]
//       Verify a fallback tree. With --release, also require that every public/ file of that release
//       commit is covered, and that the security headers equal the release's.
//
// Restoring the release is `git revert` of the fallback commit (or a dashboard rollback to the release
// deployment). Nothing here needs a force-push.

import { readFile, writeFile, readdir, mkdir, rm, stat } from "node:fs/promises";
import { join, resolve, dirname, relative, sep, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

export const PHASE1_COMMIT = "35ad7809fe8163393d4cddc328d7d1450283174f";
/**
 * Phase 1 site files restored by the fallback: path → sha256 of the committed (LF) content.
 * index.html's hash is the one production serves today (Phase 1 deployment 6e85494f).
 */
export const PHASE1_FILES = {
  "index.html": "db0a7fe14d62eee01f904eeacbede377bd3137f155e93ed132790067ca4f081d",
  "404.html": "573c54cfb40dd75c432eef4be4f6778cf6be74350511d2ed8f6ebdcdf4b1ed35",
  "favicon.svg": "4e6d10a0aca6b555e89564952f87bf9d169747639a9f023b7efd555874df6e46",
  "assets/css/styles.css": "cb55c0e10c67a61a771a63c8b07efcd9b313664ed731266911310a354c06c16f",
  "assets/js/main.js": "3f46a7ac2e01d3c2121d5ce75887d945f48b14c633137519926287ef9a24cffa"
};

export const MARKER = "PC Upgrade Finder emergency fallback";
export const NOTICE_TITLE = "Finder temporarily unavailable";

export const PLACEHOLDER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${NOTICE_TITLE} | PC Upgrade Finder</title>
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#0b0d12">
  <!-- ${MARKER}: this page replaces the compatibility finder. It runs no scripts. -->
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/styles.css">
</head>
<body>
  <main class="notfound" id="main">
    <div class="container">
      <h1 class="section-title">${NOTICE_TITLE}</h1>
      <p class="section-lede">The compatibility finder is offline while we fix a problem. It isn't giving compatibility results or upgrade recommendations right now.</p>
      <p class="section-lede">If you noted results from the finder earlier, check them against the manufacturers' specifications before you buy anything.</p>
      <a class="btn btn-primary btn-lg" href="/">Back to home</a>
    </div>
  </main>
</body>
</html>
`;

export const PLACEHOLDER_JS = `// ${MARKER}: this script was withdrawn and the compatibility finder is temporarily unavailable.
// It deliberately exports nothing, so an older script that imports from it stops before it runs.
// If an older finder page loads it, it replaces the page content with a notice. No network requests.
(function () {
  if (typeof document === "undefined") return;
  function show() {
    var main = document.querySelector("main") || document.body;
    if (!main || main.getAttribute("data-fallback") === "shown") return;
    var box = document.createElement("div");
    box.className = "container";
    var h = document.createElement("h1");
    h.className = "section-title";
    h.textContent = ${JSON.stringify(NOTICE_TITLE)};
    var p = document.createElement("p");
    p.className = "section-lede";
    p.textContent = "The compatibility finder is offline while we fix a problem. It isn't giving compatibility results or upgrade recommendations right now.";
    var a = document.createElement("a");
    a.className = "btn btn-primary btn-lg";
    a.href = "/";
    a.textContent = "Back to home";
    box.append(h, p, a);
    main.className = "notfound";
    main.setAttribute("data-fallback", "shown");
    main.replaceChildren(box);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
  else show();
})();
`;

export const PLACEHOLDER_JSON = JSON.stringify({
  withdrawn: true,
  kind: "withdrawn",
  notice: "The PC Upgrade Finder catalog is temporarily unavailable. This file contains no hardware data.",
  entries: []
}, null, 2) + "\n";

export const PLACEHOLDER_CSS = `/* ${MARKER}: this stylesheet was withdrawn. */\n`;

// robots.txt and sitemap.xml: allow crawling, list no pages.
export const PLACEHOLDER_TXT = `# ${MARKER}: this file was withdrawn.\nUser-agent: *\nAllow: /\n`;
export const PLACEHOLDER_XML = `<?xml version="1.0" encoding="UTF-8"?>\n<!-- ${MARKER}: this sitemap was withdrawn. -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n`;

const PLACEHOLDERS = { ".html": PLACEHOLDER_HTML, ".js": PLACEHOLDER_JS, ".json": PLACEHOLDER_JSON, ".css": PLACEHOLDER_CSS, ".txt": PLACEHOLDER_TXT, ".xml": PLACEHOLDER_XML };

/** The placeholder for a release file, chosen by type. Unknown types are refused, so a person decides. */
export function placeholderFor(path) {
  const p = PLACEHOLDERS[extname(path).toLowerCase()];
  if (p === undefined) throw new Error(`No safe placeholder for ${path}: add one to tools/emergency-fallback.js before using the fallback.`);
  return p;
}

/** Security headers from a release _headers file: the "/*" block, as text lines. */
export function securityBlock(headersText) {
  const lines = headersText.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === "/*");
  if (start === -1) throw new Error("The release _headers file has no /* block.");
  const out = [];
  for (let i = start + 1; i < lines.length && /^\s+\S/.test(lines[i]); i++) out.push(lines[i].trim());
  if (!out.some((l) => /^Content-Security-Policy:/i.test(l))) throw new Error("The release _headers file has no Content-Security-Policy.");
  return out;
}

export function fallbackHeaders(security) {
  return [
    `# ${MARKER}. Cloudflare Pages response headers (https://developers.cloudflare.com/pages/configuration/headers/)`,
    "# Security headers are the release's. Only the Phase 1 assets are cached for an hour; placeholders keep",
    "# Cloudflare's default (revalidate every time), so restoring the release takes effect in browsers at once.",
    "/*",
    ...security.map((l) => "  " + l),
    "",
    "/assets/css/styles.css",
    "  Cache-Control: public, max-age=3600",
    "",
    "/assets/js/main.js",
    "  Cache-Control: public, max-age=3600",
    ""
  ].join("\n");
}

// All site files are text. A Windows checkout (core.autocrlf) holds them with CRLF, while git and Cloudflare
// hold LF, so comparisons use the LF form.
const lf = (buf) => Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
const sha256 = (buf) => createHash("sha256").update(lf(buf)).digest("hex");

async function walk(dir, base = dir) {
  const out = [];
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full, base)));
    else out.push(relative(base, full).split(sep).join("/"));
  }
  return out.sort();
}

async function write(path, content) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

/** Read the Phase 1 files from git and verify them against the pinned hashes. */
export function readPhase1(repo) {
  const files = {};
  for (const [f, hash] of Object.entries(PHASE1_FILES)) {
    const buf = execFileSync("git", ["show", `${PHASE1_COMMIT}:${f}`], { cwd: repo, maxBuffer: 16 * 1024 * 1024 });
    if (sha256(buf) !== hash) throw new Error(`Phase 1 ${f} doesn't match its pinned hash.`);
    files[f] = buf;
  }
  return files;
}

/**
 * Rewrite <repo> into the fallback. Uses the release files currently in <repo>/public (the nested
 * public/public copy, if any, is rebuilt) and the Phase 1 files from git.
 * Returns { site: [paths in public/], placeholders: n }.
 */
export async function applyFallback(repo, phase1 = readPhase1(repo)) {
  const pub = join(repo, "public");
  const releaseFiles = (await walk(pub)).filter((f) => !f.startsWith("public/"));
  if (!releaseFiles.includes("_headers")) throw new Error("public/_headers is missing.");
  const security = securityBlock(await readFile(join(pub, "_headers"), "utf8"));

  const site = new Map();
  for (const f of releaseFiles) {
    if (f === "_headers") continue;
    site.set(f, f in phase1 ? phase1[f] : placeholderFor(f));
  }
  for (const [f, buf] of Object.entries(phase1)) site.set(f, buf); // Phase 1 files the release may lack
  const headers = fallbackHeaders(security);
  const placeholders = [...site.keys()].filter((f) => !(f in phase1)).length;

  // public/ (and its nested copy) are rebuilt from scratch; the root mirror is rewritten in place.
  await rm(pub, { recursive: true, force: true });
  const tops = new Set([...site.keys()].map((f) => f.split("/")[0]));
  for (const t of tops) if (t !== "public") await rm(join(repo, t), { recursive: true, force: true });
  await rm(join(repo, "_headers"), { force: true });
  for (const [f, c] of site) {
    await write(join(pub, f), c);
    await write(join(pub, "public", f), c);
    await write(join(repo, f), c);
  }
  await write(join(pub, "_headers"), headers);
  await write(join(repo, "_headers"), headers);
  return { site: [...site.keys()].sort(), placeholders };
}

const isPlaceholder = (f, buf) => {
  try { return !!buf && lf(buf).equals(Buffer.from(placeholderFor(f))); } catch { return false; }
};

/**
 * Verify a fallback tree. Returns a list of problems (empty = valid).
 * release (optional): { files: [paths under public/], headers: text of its public/_headers }.
 */
export async function checkFallback(repo, release = null) {
  const problems = [];
  const pub = join(repo, "public");
  const files = (await walk(pub)).filter((f) => !f.startsWith("public/"));
  const read = (p) => readFile(p).catch(() => null);

  // Phase 1 files
  for (const [f, hash] of Object.entries(PHASE1_FILES)) {
    const buf = await read(join(pub, f));
    if (!buf) problems.push(`public/${f} is missing`);
    else if (sha256(buf) !== hash) problems.push(`public/${f} isn't the Phase 1 file`);
  }
  // Everything else is a placeholder of its own type
  for (const f of files) {
    if (f === "_headers" || f in PHASE1_FILES) continue;
    const buf = await read(join(pub, f));
    if (!isPlaceholder(f, buf)) problems.push(`public/${f} isn't a fallback placeholder`);
  }
  // Headers
  const headers = (await read(join(pub, "_headers")))?.toString("utf8");
  if (!headers) problems.push("public/_headers is missing");
  else {
    let sec = [];
    try { sec = securityBlock(headers); } catch (e) { problems.push("public/_headers: " + e.message); }
    if (release?.headers) {
      const want = securityBlock(release.headers);
      if (JSON.stringify(sec) !== JSON.stringify(want)) problems.push("public/_headers security headers differ from the release's");
    }
    if (/\/assets\/\*/.test(headers)) problems.push("public/_headers caches every /assets/ file, placeholders included");
  }
  // Nested copy and root mirror are identical to public/
  for (const [label, base, extra] of [["public/public", join(pub, "public"), false], ["repository root", repo, true]]) {
    for (const f of files) {
      if (label === "public/public" && f === "_headers") continue;
      const a = await read(join(pub, f));
      const b = await read(join(base, f));
      if (!a || !b || !lf(a).equals(lf(b))) problems.push(`${label}/${f} is missing or differs from public/${f}`);
    }
    if (!extra) {
      const nested = (await walk(join(pub, "public"))).filter((f) => !f.startsWith("public/"));
      for (const f of nested) if (!files.includes(f)) problems.push(`public/public/${f} has no counterpart in public/`);
    }
  }
  // Coverage of the release
  if (release?.files) {
    for (const f of release.files) {
      if (f.startsWith("public/")) continue;
      if (!files.includes(f)) problems.push(`release file public/${f} has no fallback`);
      if (f !== "_headers" && !(await read(join(pub, "public", f)))) problems.push(`release file /public/${f} has no fallback copy`);
    }
  }
  // No hardware data anywhere in the site
  for (const f of files) {
    const text = (await read(join(pub, f)))?.toString("utf8") || "";
    if (/"catalogVersion"|"partNumbers"|"socket"\s*:/.test(text)) problems.push(`public/${f} contains catalog data`);
  }
  return problems;
}

/** The release's public files and headers from git. */
export function releaseFromGit(repo, ref) {
  const files = execFileSync("git", ["ls-tree", "-r", "--name-only", ref, "public"], { cwd: repo, encoding: "utf8" })
    .split("\n").filter(Boolean).map((f) => f.slice("public/".length));
  const headers = execFileSync("git", ["show", `${ref}:public/_headers`], { cwd: repo, encoding: "utf8" });
  return { files, headers };
}

// ---------- CLI ----------
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i !== -1 ? args[i + 1] : d; };
  const repo = resolve(opt("--repo", join(dirname(fileURLToPath(import.meta.url)), "..")));
  const cmd = args[0];
  if (cmd === "apply") {
    if (!args.includes("--confirm")) { console.error("Refusing to rewrite the tree without --confirm."); process.exit(1); }
    if (!(await stat(join(repo, "public")).catch(() => null))) { console.error(`No public/ folder in ${repo}.`); process.exit(1); }
    const r = await applyFallback(repo);
    console.log(`Emergency fallback written to ${repo}: ${r.site.length} site files (${r.placeholders} placeholders), ` +
      "in public/, public/public/ and the repository root. Check it, then commit it on its own branch.");
  } else if (cmd === "check") {
    const ref = opt("--release", null);
    const problems = await checkFallback(repo, ref ? releaseFromGit(repo, ref) : null);
    for (const p of problems) console.log("FAIL  " + p);
    console.log(problems.length ? `${problems.length} problems: not a valid fallback.` : `Fallback is valid${ref ? ` and covers every public file of ${ref}` : ""}.`);
    process.exit(problems.length ? 1 : 0);
  } else {
    console.error("Usage: node tools/emergency-fallback.js apply --confirm [--repo <dir>] | check [--repo <dir>] [--release <ref>]");
    process.exit(1);
  }
}
