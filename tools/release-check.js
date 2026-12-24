// Release and deployment validation for PC Upgrade Finder.
// Development only. Not part of the website. No dependencies.
//
// Usage:
//   node tools/release-check.js                 normal mode: only public/ holds site files
//   node tools/release-check.js --transitional  transitional release: repository root must hold an
//                                               exact mirror of public/ (see docs/phase-2-technical-plan.md, section 2)
//   node tools/release-check.js --repo <dir>    check another checkout (used by the checker's own tests)
//
// Exit code 0 when every check passes, 1 otherwise.

import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, resolve, dirname, extname, posix, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ANALYTICS } from "./lib/analytics.js";

const args = process.argv.slice(2);
const TRANSITIONAL = args.includes("--transitional");
const repoArg = args.indexOf("--repo");
const REPO = resolve(repoArg !== -1 ? args[repoArg + 1] : join(dirname(fileURLToPath(import.meta.url)), ".."));
const PUBLIC = join(REPO, "public");

// Site files a stray root-level copy would expose under the old Cloudflare setting (output dir = repository root).
const ROOT_SITE_ENTRIES = ["index.html", "404.html", "favicon.svg", "_headers", "assets", "finder", "data"];
const REQUIRED_PUBLIC = ["index.html", "404.html", "_headers", "favicon.svg"];
// The site's own production address, used only in canonical links (and in robots.txt and sitemap.xml). It is not an external dependency.
const SITE_ORIGIN = "https://pc-upgrade-finder.pages.dev/";
// Google Search Console HTML verification files: served exactly as Google issues them (one line, not an HTML page).
const GOOGLE_VERIFICATION = /^google[0-9a-f]{16}\.html$/;
// Outbound links people can follow (never loaded by the page): the privacy policy's link to Cloudflare's policy.
const OUTBOUND_LINKS = new Set(["https://www.cloudflare.com/privacypolicy/"]);
const FORBIDDEN_DIRS = new Set(["tests", "tools", "docs", "node_modules", ".git", ".github", "scratch"]);
const FORBIDDEN_FILE = /(^\.|\.md$|\.test\.js$|\.log$|^package(-lock)?\.json$|^\.env)/i;

const results = [];
const pass = (name, detail = "") => results.push({ ok: true, name, detail });
const fail = (name, detail) => results.push({ ok: false, name, detail });

async function exists(p) { try { await stat(p); return true; } catch { return false; } }

async function walk(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, base)));
    else out.push(relative(base, full).split(sep).join("/"));
  }
  return out;
}

// ---------- 1. public/ exists with the required files ----------
if (!(await exists(PUBLIC))) {
  fail("public/ folder exists", "missing " + PUBLIC);
  report();
}
const files = await walk(PUBLIC);
const missing = REQUIRED_PUBLIC.filter((f) => !files.includes(f));
missing.length ? fail("Required public files", "missing: " + missing.join(", ")) : pass("Required public files", REQUIRED_PUBLIC.join(", "));

// ---------- 2. nothing development-only is published ----------
const forbidden = files.filter((f) => {
  const parts = f.split("/");
  if (f === "_headers" || f === "_redirects") return false;
  return parts.slice(0, -1).some((p) => FORBIDDEN_DIRS.has(p)) || FORBIDDEN_FILE.test(parts.at(-1));
});
forbidden.length ? fail("No development files in public/", forbidden.join(", ")) : pass("No development files in public/", files.length + " files scanned");

// ---------- 3. every local reference resolves inside public/ ----------
const textFiles = files.filter((f) => [".html", ".css", ".js", ".json", ".svg"].includes(extname(f)));
const contents = Object.fromEntries(await Promise.all(textFiles.map(async (f) => [f, await readFile(join(PUBLIC, f), "utf8")])));

function resolveRef(fromFile, ref) {
  const clean = ref.split("#")[0].split("?")[0];
  if (!clean) return null;
  let target = clean.startsWith("/") ? clean.slice(1) : posix.normalize(posix.join(posix.dirname(fromFile), clean));
  if (target.startsWith("..")) return { outside: true, target };
  if (target === "" || target === "." || target.endsWith("/")) target = posix.join(target, "index.html");
  return { target };
}

const broken = [];
const external = [];
for (const [f, text] of Object.entries(contents)) {
  const refs = [];
  if (f.endsWith(".html")) for (const m of text.matchAll(/\s(?:href|src)\s*=\s*"([^"]*)"/gi)) refs.push(m[1]);
  if (f.endsWith(".css")) for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) refs.push(m[1]);
  for (const ref of refs) {
    if (f.endsWith(".html") && ref === ANALYTICS.script) continue; // Cloudflare Web Analytics, the one allowed external script
    if (f.endsWith(".html") && ref.startsWith(SITE_ORIGIN)) continue; // canonical link to this site
    if (f.endsWith(".html") && OUTBOUND_LINKS.has(ref)) continue; // a link to follow, not a dependency
    if (/^(https?:)?\/\//i.test(ref)) { external.push(`${f}: ${ref}`); continue; }
    if (/^(mailto:|tel:|data:|#)/i.test(ref)) continue;
    const r = resolveRef(f, ref);
    if (!r) continue;
    if (r.outside || !files.includes(r.target)) broken.push(`${f} -> ${ref}`);
  }
  // Any other absolute URL in page code or styles is an external dependency.
  if (/\.(html|css|js)$/.test(f)) {
    for (const m of text.matchAll(/https?:\/\/[^\s"'<>)]+/gi)) {
      if (f.endsWith(".html") && m[0] === ANALYTICS.script) continue;
      if (f.endsWith(".html") && m[0].startsWith(SITE_ORIGIN)) continue;
      if (f.endsWith(".html") && OUTBOUND_LINKS.has(m[0])) continue;
      if (!f.endsWith(".svg") && !/^http:\/\/www\.w3\.org\//.test(m[0])) external.push(`${f}: ${m[0]}`);
    }
  }
}
broken.length ? fail("Local references resolve inside public/", broken.join("; ")) : pass("Local references resolve inside public/");
const uniqueExternal = [...new Set(external)];
uniqueExternal.length ? fail("No external URLs in pages, scripts or styles", uniqueExternal.join("; ")) : pass("No external URLs in pages, scripts or styles");

// ---------- 4. in-page anchors point at existing ids ----------
const badAnchors = [];
for (const [f, text] of Object.entries(contents)) {
  if (!f.endsWith(".html")) continue;
  const ids = new Set([...text.matchAll(/\sid\s*=\s*"([^"]+)"/gi)].map((m) => m[1]));
  for (const m of text.matchAll(/\shref\s*=\s*"#([^"]+)"/gi)) if (!ids.has(m[1])) badAnchors.push(`${f}#${m[1]}`);
}
badAnchors.length ? fail("In-page anchors have targets", badAnchors.join(", ")) : pass("In-page anchors have targets");

// ---------- 5. basic HTML document requirements ----------
const htmlProblems = [];
for (const [f, text] of Object.entries(contents)) {
  if (!f.endsWith(".html") || GOOGLE_VERIFICATION.test(f)) continue;
  if (!/^<!DOCTYPE html>/i.test(text.trimStart())) htmlProblems.push(f + ": doctype");
  if (!/<html[^>]*\slang="[a-z-]+"/i.test(text)) htmlProblems.push(f + ": lang");
  if (!/<meta charset="utf-8"/i.test(text)) htmlProblems.push(f + ": charset");
  if (!/<meta name="viewport"/i.test(text)) htmlProblems.push(f + ": viewport");
  if (!/<title>[^<]+<\/title>/i.test(text)) htmlProblems.push(f + ": title");
  if (/\sstyle\s*=\s*"/i.test(text)) htmlProblems.push(f + ": inline style attribute (blocked by CSP)");
  if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(text)) htmlProblems.push(f + ": inline script (blocked by CSP)");
}
htmlProblems.length ? fail("HTML documents well-formed for the CSP", htmlProblems.join("; ")) : pass("HTML documents well-formed for the CSP");

// ---------- 6. _headers ----------
const headersText = await readFile(join(PUBLIC, "_headers"), "utf8").catch(() => "");
const hp = [];
if (/interest-cohort/i.test(headersText)) hp.push("contains obsolete interest-cohort");
if (!/^\/\*\s*$/m.test(headersText)) hp.push("no /* rule");
for (const h of ["Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy"]) {
  if (!new RegExp("^\\s+" + h + ":", "mi").test(headersText)) hp.push("missing " + h);
}
const csp = (headersText.match(/^\s+Content-Security-Policy:\s*(.+)$/mi) || [])[1] || "";
// The only external sources allowed: the Cloudflare Web Analytics script (script-src) and its beacon (connect-src).
const allowedExtra = { "script-src": ANALYTICS.scriptOrigin, "connect-src": ANALYTICS.beaconOrigin };
const analyticsAllowed = [];
const cspRest = csp.split(";").map((d) => {
  const [name, ...vals] = d.trim().split(/\s+/);
  const keep = vals.filter((v) => { if (allowedExtra[name] === v) { analyticsAllowed.push(name); return false; } return true; });
  return [name, ...keep].join(" ");
}).join("; ");
if (/https?:|\*\.|'unsafe-inline'|'unsafe-eval'/i.test(cspRest)) hp.push("CSP allows external or unsafe sources: " + csp);
hp.length ? fail("_headers security headers", hp.join("; "))
  : pass("_headers security headers", (analyticsAllowed.length ? "CSP self-only except Cloudflare Web Analytics" : "CSP self-only") + ", interest-cohort absent");

// ---------- 7. data files: valid JSON; URLs only as source references; no synthetic data ----------
// Catalog entries cite manufacturer pages as reference information. Those URLs may only appear
// as sources[n].url values (shown to people as links, never fetched), must use https, and may not
// appear anywhere else in data files. Pages, scripts and styles may contain no external URLs at all (check 3).
const dataProblems = [];
let referenceUrls = 0;
for (const f of files.filter((x) => x.endsWith(".json"))) {
  let json;
  try { json = JSON.parse(contents[f]); } catch (e) { dataProblems.push(`${f}: invalid JSON (${e.message})`); continue; }
  const walkJson = (node, path) => {
    if (typeof node === "string") {
      if (/^[a-z][a-z0-9+.-]*:/i.test(node) && /^(https?|ftp|wss?|data|javascript):/i.test(node)) {
        const isSourceRef = /\.sources\[\d+\]\.url$/.test(path);
        if (!isSourceRef) dataProblems.push(`${f}: URL outside a source reference at ${path}`);
        else if (!/^https:\/\//i.test(node)) dataProblems.push(`${f}: source reference must use https at ${path}`);
        else referenceUrls++;
      }
      if (/example\.(invalid|com|org|net)\b/i.test(node)) dataProblems.push(`${f}: placeholder or test domain at ${path}`);
    } else if (Array.isArray(node)) node.forEach((x, i) => walkJson(x, `${path}[${i}]`));
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) {
      if (k === "synthetic") dataProblems.push(`${f}: synthetic test data at ${path}.${k}`);
      walkJson(v, `${path}.${k}`);
    }
  };
  walkJson(json, "$");
}
dataProblems.length
  ? fail("Data files: JSON valid, URLs only as source references", dataProblems.join("; "))
  : pass("Data files: JSON valid, URLs only as source references", `${files.filter((x) => x.endsWith(".json")).length} files, ${referenceUrls} reference URLs`);

// ---------- 8. repository root vs. deployment mode ----------
const rootSite = [];
for (const e of ROOT_SITE_ENTRIES) if (await exists(join(REPO, e))) rootSite.push(e);

if (!TRANSITIONAL) {
  rootSite.length
    ? fail("No site files at repository root", "found " + rootSite.join(", ") + " (run with --transitional only for the transitional release)")
    : pass("No site files at repository root", "public/ is the only site source");
} else {
  // Root must be an exact mirror of public/ so the old setting (output dir = root) serves the same site.
  const diffs = [];
  for (const f of files) {
    const a = await readFile(join(PUBLIC, f)).catch(() => null);
    const b = await readFile(join(REPO, f)).catch(() => null);
    if (!b) diffs.push("missing at root: " + f);
    else if (!a.equals(b)) diffs.push("differs: " + f);
  }
  for (const e of rootSite) {
    const p = join(REPO, e);
    const isDir = (await stat(p)).isDirectory();
    const list = isDir ? (await walk(p)).map((x) => e + "/" + x) : [e];
    for (const x of list) if (!files.includes(x)) diffs.push("extra at root: " + x);
  }
  diffs.length ? fail("Transitional root mirror matches public/", diffs.join("; ")) : pass("Transitional root mirror matches public/", files.length + " files identical");
}

report();

function report() {
  const width = Math.max(...results.map((r) => r.name.length), 10);
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name.padEnd(width)}  ${r.detail}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed${TRANSITIONAL ? " (transitional mode)" : ""}.`);
  process.exit(failed ? 1 : 0);
}
