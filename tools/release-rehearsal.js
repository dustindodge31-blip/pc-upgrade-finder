// Local rehearsal of the Cloudflare migration (technical plan section 2.3, checklist in
// docs/release-checklist.md). Development only. Not part of the website. No dependencies.
//
// Works on a throwaway local clone in a temporary folder. It never pushes, never touches the
// branch it was started from, and never contacts Cloudflare. Steps:
//   1. Clone the committed ref (default HEAD) and build the transitional commit there (root mirror).
//      If the ref already is the transitional release (it has the root mirror), it is checked as it is.
//   2. release-check: --transitional passes on it; normal mode rejects it (the gate works).
//   3. Old setting (output "/"): serve the clone's root. New setting (output "public"): serve public/.
//      Browser smoke on both; the old-setting screenshots must match the new-setting ones pixel for pixel.
//   4. Visitor journey on both settings.
//   5. Rollback target: the previous production commit (default origin/main) still serves its site.
//   6. Cleanup commit (step E): removing the mirror restores a tree identical to the ref (or, for a
//      transitional ref, removes only the mirror), and
//      release-check in normal mode passes.
//
// Usage: node tools/release-rehearsal.js [--ref HEAD] [--previous origin/main] [--work <dir>] [--keep]
// Exit code 0 when every step passes, 1 otherwise.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { startServer } from "./lib/static-server.js";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : def; };
const REF = opt("--ref", "HEAD");
const PREVIOUS = opt("--previous", "origin/main");
const WORK = resolve(opt("--work", await mkdtemp(join(tmpdir(), "puf-rehearsal-"))));
const KEEP = args.includes("--keep");
await mkdir(WORK, { recursive: true });

const results = [];
const check = (ok, name, detail = "") => { results.push({ ok: !!ok, name, detail: String(detail) }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + String(detail).split("\n")[0] : ""}`); };
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
const ID = ["-c", "user.name=Release rehearsal", "-c", "user.email=rehearsal@localhost", "-c", "commit.gpgsign=false"];
function node(script, scriptArgs, cwd = REPO) {
  const r = spawnSync(process.execPath, [script, ...scriptArgs], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stdout || "") + (r.stderr || "");
  const summary = (out.match(/^\d+\/\d+ checks passed.*$/m) || [out.trim().split("\n").pop()])[0];
  return { ok: r.status === 0, out, summary };
}

const sha = git(REPO, "rev-parse", REF);
const statusBefore = git(REPO, "status", "--porcelain");
const prevSha = (() => { try { return git(REPO, "rev-parse", PREVIOUS); } catch { return null; } })();
console.log(`Rehearsal of ${REF} (${sha.slice(0, 7)}); previous production ${PREVIOUS} (${prevSha ? prevSha.slice(0, 7) : "not found"}). Work folder: ${WORK}\n`);
const T = join(WORK, "transitional");
const P = join(WORK, "previous");
const shots = (n) => join(WORK, "shots-" + n);

try {
  // 1. Transitional commit in a throwaway clone
  git(WORK, "clone", "--quiet", "--no-hardlinks", REPO, T);
  git(T, "checkout", "--quiet", "--detach", sha);
  check(git(T, "remote").split("\n").every((r) => r === "origin") && git(T, "status", "--porcelain") === "", "Clean throwaway clone of the committed ref", T);
  git(T, "remote", "remove", "origin"); // nothing in the clone can be pushed anywhere
  const rootEntries = node(join(T, "tools", "transition-mirror.js"), ["list"], T).out.trim().split(/\r?\n/);
  // The ref is either the commit before the transitional commit (the mirror is built here), or the
  // transitional release itself, which already holds the mirror (then it's checked as it is).
  const already = existsSync(join(T, "index.html"));
  if (already) {
    const tracked = git(T, "ls-files", ...rootEntries).split("\n").filter(Boolean);
    const pub = git(T, "ls-files", "public").split("\n").filter(Boolean).map((f) => f.slice("public/".length));
    check(tracked.length === pub.length && pub.every((f) => tracked.includes(f)),
      "The ref is already the transitional release: its root mirror covers every public/ file", `${tracked.length} mirror files`);
  } else {
    const mirror = node(join(T, "tools", "transition-mirror.js"), ["create", "--root", "--confirm"], T);
    check(mirror.ok, "Root mirror created (transition-mirror create --root --confirm)", mirror.out.trim());
    git(T, "add", "-A");
    git(T, ...ID, "commit", "--quiet", "-m", "Transitional release: root mirror of public/ (rehearsal only)");
    const added = git(T, "diff", "--name-only", sha, "HEAD").split("\n").filter(Boolean);
    check(added.length > 0 && added.every((f) => rootEntries.includes(f.split("/")[0])) && !added.some((f) => f.startsWith("public/")),
      "Transitional commit only adds the root mirror", `${added.length} files under ${rootEntries.join(", ")}`);
  }

  // 2. Release gates
  const trans = node(join(T, "tools", "release-check.js"), ["--repo", T, "--transitional"], T);
  check(trans.ok, "release-check --transitional passes on the transitional commit", trans.summary);
  const normalOnTrans = node(join(T, "tools", "release-check.js"), ["--repo", T], T);
  check(!normalOnTrans.ok && /No site files at repository root/.test(normalOnTrans.out), "release-check (normal mode) rejects the transitional commit, as intended", normalOnTrans.summary);

  // 3. Both Cloudflare settings
  const newSmoke = node(join(REPO, "tools", "browser-smoke.js"), ["--dir", join(T, "public"), "--setting", "new", "--out", shots("new")]);
  check(newSmoke.ok, "New setting (output 'public'): browser smoke", newSmoke.summary);
  const oldSmoke = node(join(REPO, "tools", "browser-smoke.js"), ["--dir", T, "--setting", "old", "--out", shots("old"), "--compare", shots("new")]);
  check(oldSmoke.ok, "Old setting (output '/'): browser smoke, pixel-identical to the new setting", oldSmoke.summary);
  if (!oldSmoke.ok || !newSmoke.ok) console.log([newSmoke.out, oldSmoke.out].join("\n").split("\n").filter((l) => l.startsWith("FAIL")).join("\n"));

  // 4. Visitor journey under both settings
  for (const [name, dir] of [["new", join(T, "public")], ["old", T]]) {
    const j = node(join(REPO, "tools", "journey-test.js"), ["--dir", dir, "--out", shots("journey-" + name)]);
    check(j.ok, `Visitor journey under the ${name} setting`, j.summary);
    if (!j.ok) console.log(j.out.split("\n").filter((l) => l.startsWith("FAIL")).join("\n"));
  }

  // 5. Rollback target: the previous production deployment's commit still serves its site under the old setting
  if (prevSha) {
    git(WORK, "clone", "--quiet", "--no-hardlinks", REPO, P);
    git(P, "checkout", "--quiet", "--detach", prevSha);
    git(P, "remote", "remove", "origin");
    const srv = await startServer(P);
    try {
      const home = await fetch(srv.url);
      const html = await home.text();
      const nf = await fetch(new URL("/no-such-page", srv.url));
      const finder = await fetch(new URL("/finder/", srv.url));
      check(home.status === 200 && /PC Upgrade Finder/.test(html) && /default-src 'self'/.test(home.headers.get("content-security-policy") || "") && nf.status === 404,
        `Rollback target ${prevSha.slice(0, 7)} serves its homepage, headers and 404 page (old setting)`, `home ${home.status}, 404 ${nf.status}`);
      check(finder.status === 404, "Rollback target is the pre-finder site (/finder/ is 404 there), so a rollback restores today's live site", `finder ${finder.status}`);
    } finally { await srv.close(); }
  } else check(false, "Rollback target found", `${PREVIOUS} doesn't exist`);

  // 6. Cleanup (step E): remove the mirror; the tree must equal the ref again
  git(T, "rm", "-r", "--quiet", ...rootEntries);
  git(T, ...ID, "commit", "--quiet", "-m", "Remove transitional root mirror (rehearsal only)");
  const diff = git(T, "diff", "--name-only", sha, "HEAD");
  if (already) {
    const gone = git(T, "diff", "--name-only", "--diff-filter=D", sha, "HEAD").split("\n").filter(Boolean);
    const all = diff.split("\n").filter(Boolean);
    check(all.length > 0 && all.length === gone.length && all.every((f) => rootEntries.includes(f.split("/")[0])),
      "Cleanup commit only removes the root mirror; public/ and everything else are unchanged", `${gone.length} mirror files removed`);
  } else check(diff === "", "Cleanup commit restores a tree identical to the ref", diff || "no differences");
  const normal = node(join(T, "tools", "release-check.js"), ["--repo", T], T);
  check(normal.ok, "release-check (normal mode) passes after cleanup", normal.summary);

  // The source branch was not touched
  check(git(REPO, "rev-parse", REF) === sha && git(REPO, "status", "--porcelain") === statusBefore, "The working branch and its files were not changed by the rehearsal");
} catch (err) {
  check(false, "Rehearsal completed", err.stack || err.message);
} finally {
  if (!KEEP) {
    // Screenshots are kept; the clones are removed.
    await rm(T, { recursive: true, force: true }).catch(() => {});
    await rm(P, { recursive: true, force: true }).catch(() => {});
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} rehearsal steps passed. Screenshots: ${WORK}`);
process.exit(failed ? 1 : 0);
