# Release checklist: Cloudflare migration and rollback

The exact steps for releasing Phase 2. This expands section 2.3 of the [technical plan](phase-2-technical-plan.md).

**Every step after section 1 needs your explicit approval first.** That covers pushing any branch, merging into `main`, and any change in the Cloudflare dashboard. I can't see or change your Cloudflare settings: dashboard steps are yours, and the commands verify the result.

| Name | Value |
|---|---|
| Production project | `pc-upgrade-finder` → https://pc-upgrade-finder.pages.dev |
| Production branch | `main`, currently `35ad780` (Phase 1). This is the rollback target for a full rollback |
| Release branch | `phase-2-engine` (local only): the release |
| Fallback branch | `emergency-fallback` (local only): the emergency fallback, a direct child of the release (section 3b) |
| Staging project | `pc-upgrade-finder-staging`, production branch `release-staging`, output `public` (created; rehearsal passed 2026-12-22) |
| Setting that changes | Build output directory: `.` (today, confirmed in the dashboard) → `public` |
| Phase 1 deployment (rollback target) | `6e85494f-d0f6-4298-99e7-6f02bbb985df` |

**Release order:**
1. Local readiness (section 1).
2. Prepare and test the fallback (3b).
3. Optional: staging rehearsal of the final release and the fallback (3, 3b).
4. Step C (section 4).
5. Step D (section 5).
6. Step E (section 6), then recreate the fallback on the new `main` (3b).

Rollback instructions are under each step, and the emergency procedure is in 3b.

**Read section 3a before any production step.** Cloudflare's edge cache can keep serving a file for up to a week after a deployment stops containing it. That changes how the 404 checks and the rollbacks below behave.

Commands run from the repository root. They need Node 22 or later and a local Chrome or Edge.

## 1. Local readiness (done in Stage 6A; repeat on the final commit)

```sh
node tools/validate-data.js                 # 37 entries, 0 errors
node --test "tests/**/*.test.js"            # unit, catalog and release-audit tests
node tools/release-check.js                 # 9/9, normal mode
node tools/schema-doc.js --check
node tools/source-report.js --check
node tools/publication-review.js --check
node tools/browser-smoke.js                 # homepage, headers, accessibility
node tools/finder-browser-test.js           # finder and upgrade plans
node tools/journey-test.js                  # full journey on desktop, tablet and mobile
node tools/release-rehearsal.js             # transitional structure, both settings, rollback target, cleanup
node tools/fallback-test.js --fallback emergency-fallback   # emergency fallback (section 3b), once that branch exists
```

`release-rehearsal.js` works in a throwaway local clone, never pushes, and leaves the branch untouched. It does the following:
- builds the transitional commit;
- checks it with `release-check --transitional`;
- serves it as Cloudflare would under both settings, runs the smoke and journey tests, and requires the two settings to render pixel-identical pages;
- checks that the rollback target (`origin/main`) still serves the Phase 1 site;
- rehearses the cleanup commit.

**Gate:** all pass, and you have visually approved the site.

**Before step 2, please confirm in the dashboard** (Workers & Pages → `pc-upgrade-finder` → Settings → Builds & deployments):
- framework preset None;
- build command empty;
- build output directory `/` or empty;
- root directory empty;
- production branch `main`.

If any of these differ, stop: the plan assumes them.

Also note the deployment ID of the current production deployment, which is the Phase 1 rollback target.

## 2. Create the transitional commit (local; approval: "create the transitional commit")

```sh
git switch phase-2-engine
node tools/transition-mirror.js create --root --confirm
node tools/release-check.js --transitional      # must pass; normal mode will now fail, as intended
git add -A
git commit -m "Transitional release: root mirror of public/"
```

The commit adds copies of these at the root, and nothing else:
- `index.html`, `404.html`, `favicon.svg`, `_headers`;
- `assets/`, `data/`, `finder/`.

`node tools/transition-mirror.js list` prints that list. From this commit until step 6, any change to `public/` must be mirrored again before committing; `release-check --transitional` enforces that.

## 3. Staging rehearsal (approval: "push release-staging" and "create the staging project")

1. Push the transitional commit to the staging branch only:
   ```sh
   git push origin phase-2-engine:release-staging
   ```
   **Side effect to expect:** if the production project builds previews for all branches (the default), Cloudflare also makes a *preview* deployment of `release-staging` under the old setting, at a `*.pc-upgrade-finder.pages.dev` preview address. It doesn't change production. It does serve repository files at that preview address, as production does today. To avoid it, restrict preview branches in the production project before pushing (Settings → Builds & deployments → Preview branches: None, or custom).
2. Dashboard: Workers & Pages → Create → Pages → connect to Git → the same repository. Name: `pc-upgrade-finder-staging`. Production branch `release-staging`, framework None, build command empty, build output directory `public`.
3. Verify:
   ```sh
   node tools/browser-smoke.js --url https://pc-upgrade-finder-staging.pages.dev/
   node tools/finder-browser-test.js --url https://pc-upgrade-finder-staging.pages.dev/
   node tools/journey-test.js --url https://pc-upgrade-finder-staging.pages.dev/
   ```
   All checks must pass, including the development paths returning 404.
4. **Rollback rehearsal on staging (B2):**
   - a. Set the staging build output directory to `/`. Then Deployments → latest → ⋯ → Retry deployment.
     `node tools/browser-smoke.js --url https://pc-upgrade-finder-staging.pages.dev/ --setting old` must pass: the site is served from the root mirror.
   - b. Set it back to `public` and retry the deployment. `browser-smoke --url …` (new setting) must pass.
   - c. Deployments → the deployment from step a → ⋯ → Rollback to this deployment. The old-setting smoke test must pass. Then roll forward to the newest deployment the same way.
   - d. The staging project can then be deleted (Settings → Delete project), along with the remote branch: `git push origin --delete release-staging`. That push also needs approval.

**Gate:** every check above passed, and the site stayed up through a–c.

**Result (2026-12-22): passed.**

| Deployment | ID | Output |
|---|---|---|
| Original | `583912c5` | `public` |
| A | `97d7f94d` | `.` |
| B | `4e62fdf9` | `public` |

Rehearsal sequence: A → B → rollback to A → roll forward to B.
- Each switch took effect immediately for every file in the active deployment, on both the main and per-deployment addresses.
- Smoke, finder and journey passed at every step.
- The one exception was the development-path checks on the main address after the switches to `public`. They failed because of stale cache; see 3a.

## 3a. Edge cache behaviour (confirmed on staging)

What the rehearsal showed:
1. **A file in the active deployment is always served fresh.**
   - Responses carry `Cache-Control: public, max-age=0, must-revalidate` for pages and data, and `max-age=3600` for `/assets/*`.
   - There is no `CF-Cache-Status`, including straight after a rollback.
2. **A file the active deployment lacks may still be served from cache.**
   - This applies only if someone requested it while an earlier deployment had it.
   - The cached response has status 200, `CF-Cache-Status: HIT`, a growing `Age`, and `Cache-Control: public, s-maxage=604800`.
   - Example: after switching staging from `.` to `public`, `/README.md`, `/tools/…`, `/docs/…`, `/tests/…` and `/public/` stayed reachable on the main address.
   - Paths nobody had requested returned 404 at once, and so did the same paths with a query string.
3. **Cached copies outlive deployment switches.**
   - The copies cached under A were still there, with their original `Age`, after a round trip A → B → A → B.
   - Being served fresh in between doesn't replace them.
4. **404 responses are never cached.** They carry `Cache-Control: no-store`, so a rollback never leaves stale "not found" errors.
5. **Per-deployment addresses (`<id>.<project>.pages.dev`) aren't affected.** They always show exactly what that deployment contains.
6. **Where the 7 days comes from.**
   - It's Cloudflare Pages' built-in asset cache, which Cloudflare documents as "a time-to-live (TTL) of one week but can also disappear at any time" ([Serving Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/)).
   - It doesn't come from this project's `_headers`, and deployments themselves send `max-age=0`.
   - It can't be configured or purged on a `*.pages.dev` address. Purging needs a custom domain in a Cloudflare zone, which this project doesn't use.

What this means:
- **After step D**, any repository file requested in the week before D can stay reachable for up to a week, but only in data centres that cached it. The content is the same as in the GitHub repository, so the impact is low, but the privacy goal isn't fully met until then.
- **A rollback to Phase 1 doesn't withdraw Phase 2 pages at once.** Phase 1 has no `/finder/`, so cached copies of the finder page, its scripts and the catalog data may keep being served for up to a week. This is inferred from points 2 and 3; the staging rehearsal couldn't test it directly, because every Phase 2 file also existed in deployment A.
- **A deployment that contains a path always wins over the cached copy** (point 1). That's the reliable way to replace content in an emergency; see 3b.

How to verify despite the cache:
- Check development paths with a cache-busting query string, which goes past the cache:
  ```sh
  curl -s -o /dev/null -w '%{http_code}\n' "https://pc-upgrade-finder.pages.dev/README.md?cb=$RANDOM"
  ```
- `browser-smoke --url` requests paths without a query string, so its development-path checks can fail on stale copies. A failure only counts if the cache-busted request also returns 200, or the response has no `CF-Cache-Status: HIT`.
- Also check the deployment's own address (`<id>.pc-upgrade-finder.pages.dev`), which isn't affected by stale copies.
- To minimise exposure, avoid requesting repository paths on production in the week before step D.

## 3b. Emergency fallback release

The **fallback** is a separate commit that withdraws the Finder without deleting anything Cloudflare might still have cached. It lives on the local branch `emergency-fallback`, a direct child of the release commit, and is pushed to `main` only in an emergency (with approval).

| Version | What it is | Branch |
|---|---|---|
| **Release** | Phase 2 with the root mirror; what step C publishes | `phase-2-engine` |
| **Fallback** | Release commit → `node tools/emergency-fallback.js apply --confirm` → one commit | `emergency-fallback` |

### What the fallback contains

**Phase 1 files.** The homepage, `404.html`, `favicon.svg`, `assets/css/styles.css` and `assets/js/main.js`. They are byte-identical to `35ad780`; the tool pins their hashes, and the homepage hash is the one production serves today.

**A placeholder of the same type at every other release path.** Nothing is deleted, because a deployed file always overrides a cached copy (3a, point 1).

| Type | Placeholder | What it does |
|---|---|---|
| `.html` | A "Finder temporarily unavailable" page | No scripts, no form |
| `.js` | A script that exports nothing | An older module that imports from it fails before it runs. If an old Finder page loads it, it replaces the page with the notice |
| `.json` | Valid JSON with no hardware data and `"kind": "withdrawn"` | The release's catalog loader refuses it |
| `.css` | An empty stylesheet | Nothing |

Any other file type is refused by the tool, so a person decides how to handle it.

**Headers.** The release's security headers are kept. Only the Phase 1 assets get the one-hour browser cache; placeholders keep Cloudflare's revalidate-every-time default, so restoring the release reaches browsers at once.

**Both settings and `/public/…` URLs.** The same files are in `public/`, in the repository root (for output `.`) and in `public/public/`, so `/public/finder/` etc. are replaced too.

**What it can't reach.** A browser tab already open on the Finder, or the browser's own one-hour cache of release scripts, can keep a working Finder for up to an hour for that one visitor:
- Catalog parts disappear, because the catalog is refused.
- Manual entry still works in that tab.

### Prepare and test (before step C, and again whenever the release commit changes)

```sh
git switch -c emergency-fallback phase-2-engine
node tools/emergency-fallback.js apply --confirm
node tools/emergency-fallback.js check --release phase-2-engine
git add -A
git commit -m "Emergency fallback: Finder temporarily unavailable (Phase 1 homepage)"
git switch phase-2-engine
node tools/fallback-test.js --ref phase-2-engine --fallback emergency-fallback
```

`fallback-test.js` rebuilds the fallback in a throwaway clone and requires the prepared branch to match it exactly. It then:
- serves it under both settings;
- checks every release path and its `/public/` copy: type, content, security headers, no hardware data;
- opens the homepage and the Finder in a browser;
- simulates cached copies:
  - an old Finder page with fallback scripts;
  - an old page with old scripts;
  - an old `main.js` on the Phase 1 homepage;
- reverts the fallback and runs the smoke and finder tests on the restored release.

The prepared commit must be a direct child of what `main` points to, so it can be pushed without a force-push. After step C that holds until the next push to `main`. After step E (or any later push to `main`), recreate it on top of the new `main` the same way, starting from `git switch -c emergency-fallback-2 main`.

**Staging rehearsal (recommended, needs approval).**
1. Push the release to `release-staging`, then the fallback.
2. Verify the staging site with the cache-busted checks below.
3. Restore by dashboard rollback to the release deployment, then push a `git revert` of the fallback.

### Emergency procedure (each push needs approval; no force-push anywhere)

1. **Need something live within a minute?** Use a dashboard rollback first:
   - for a step D problem, roll back to the step C deployment;
   - for a Phase 2 problem, roll back to Phase 1 (`6e85494f`).

   The homepage changes at once. `/finder/` may still be served from cache, which is why step 2 follows.
2. **Withdraw the Finder.**
   ```sh
   git fetch origin
   git merge-base --is-ancestor origin/main emergency-fallback && echo "fast-forward: OK"
   node tools/emergency-fallback.js check --release origin/main
   git push origin emergency-fallback:main
   ```
   If the fast-forward check prints nothing, `main` has moved. Recreate the fallback on top of `origin/main` (see Prepare and test), run `check` and `fallback-test.js`, then push that branch to `main` instead.

   Cloudflare builds the push as a normal production deployment, under either output setting.
3. **Verify** once the deployment shows Success:
   ```sh
   curl -s "https://pc-upgrade-finder.pages.dev/finder/" | grep -c "Finder temporarily unavailable"   # 1
   curl -s "https://pc-upgrade-finder.pages.dev/data/catalog/cpus.json" | grep -c '"withdrawn": true'  # 1
   curl -sI "https://pc-upgrade-finder.pages.dev/" | grep -i content-security-policy
   ```
   Check without a query string here: the fallback must beat the cached copies, and it does because every path is in the deployment.

### Restore the release

1. **Quickest:** in the dashboard, roll back to the last good release deployment. It contains every path, so it takes effect at once.
2. **Then make `main` match it**, before anything else is pushed. Otherwise the next push would build the fallback again.
   ```sh
   git switch main
   git pull --ff-only
   git revert --no-edit <fallback commit>
   git push origin main
   ```
   The revert gives a tree identical to the release; `fallback-test.js` checks this. It's a new commit, so no force-push is needed.

### Which response to use

| Problem | Action | Effect |
|---|---|---|
| A step D problem (wrong output setting, missing files) | Roll back to the step C deployment | Immediate and complete: C contains every public file, at the root and under `/public/` |
| Finder giving wrong or unsafe results | Push the fallback | Complete once it deploys, cached copies included |
| The whole site must return to Phase 1 | Roll back to Phase 1 **and** push the fallback | Homepage immediate; the Finder fully withdrawn once the fallback deploys |

Don't rely on a rollback alone to remove pages that only the newer release has.

## 4. Transitional production release, step C (approval: "merge into main and push")

1. Make the comparison baseline from the exact commit being released (local, no network):
   ```sh
   node tools/browser-smoke.js --out ../puf-baseline-release
   ```
2. Fast-forward `main` and push:
   ```sh
   git switch main
   git merge --ff-only phase-2-engine
   git push origin main
   ```
   `main` is an ancestor of `phase-2-engine`, so this is a fast-forward with no merge commit. Cloudflare builds production with the unchanged setting `/` and serves the root mirror.
3. Verify once the deployment shows Success:
   ```sh
   node tools/browser-smoke.js --url https://pc-upgrade-finder.pages.dev/ --setting old --compare ../puf-baseline-release
   node tools/journey-test.js --url https://pc-upgrade-finder.pages.dev/
   ```

**Rollback:** Deployments → the Phase 1 deployment noted in section 1 → ⋯ → Rollback to this deployment. This is instant and needs no push.

To confirm the rollback, check two things:
- The homepage says "Preview build: engine in development".
- `/finder/?cb=<random>` returns 404.

`/finder/` itself, with no query string, may still return a cached copy for up to a week (see 3a). If the Finder must be gone, use the fallback release in 3b.

Production stays on the rolled-back deployment until the next push to `main`, so don't push to `main` until the problem is fixed. Returning `main` itself to `35ad780` would need a force-push, which is destructive and needs separate approval. The usual fix is a new commit instead.

Go straight on to step D in the same session. Between C and D, repository files are reachable under the old setting, as they are today.

## 5. Switch the setting, step D (approval: "change the build output directory")

1. Dashboard: production project → Settings → Builds & deployments → Build output directory: `public` → Save.
2. Deployments → latest production deployment → ⋯ → Retry deployment. No push is needed.
3. Verify:
   ```sh
   node tools/browser-smoke.js --url https://pc-upgrade-finder.pages.dev/ --compare ../puf-baseline-release
   node tools/finder-browser-test.js --url https://pc-upgrade-finder.pages.dev/
   node tools/journey-test.js --url https://pc-upgrade-finder.pages.dev/
   ```
   `/public/index.html`, `/README.md`, `/docs/…`, `/tools/…` and `/tests/` must all return 404 **when requested with a cache-busting query string** (see 3a). They must also return 404 on the new deployment's own address. This proves the new setting is live.

   Without a query string, recently requested paths may return a cached 200 for up to a week. Record which paths do, and re-check them after 7 days.

**Rollback, either way:**
- Deployments → the step C deployment → Rollback to this deployment. It's instant, and that deployment serves the root mirror.
- Or set the output directory back to `/` and retry. The mirror is still in the commit, so that also works.

Full rollback to Phase 1 at any point: roll back to the Phase 1 deployment. Rollback serves a deployment's already-built files, whatever the current setting.

## 6. Cleanup, step E (a few days after D; approval: "remove the root mirror and push")

1. Gate: `curl -I "https://pc-upgrade-finder.pages.dev/public/?cb=$RANDOM"` must return **404**. This confirms the setting really is `public`.
   - The query string goes past the edge cache.
   - Use `/public/` rather than `/public/index.html`, because Cloudflare redirects `…/index.html` with a 308.
   - If step E comes at least 7 days after D, the stale copies from 3a will also have expired.
2. Remove the mirror (bash):
   ```sh
   git switch main
   git rm -r $(node tools/transition-mirror.js list)
   node tools/release-check.js                     # normal mode must pass
   git commit -m "Remove transitional root mirror"
   git push origin main
   ```
3. Verify: `node tools/browser-smoke.js --url https://pc-upgrade-finder.pages.dev/` passes.

**Rollback:** `git revert HEAD`, then push (approval). Or roll back in the dashboard to the step D deployment.

4. Recreate the emergency fallback on top of the new `main`, and run `fallback-test.js` on it (3b). The old `emergency-fallback` branch is no longer a fast-forward from `main`.

## 7. What stays unchanged throughout

- Midnight Optic Studio: no step touches its repository, project or website.
- No new services, accounts, ads or paid APIs. The one approved exception (2026-12-24) is Cloudflare Web Analytics.
- The site only ever requests its own files, apart from the Cloudflare Web Analytics script (static.cloudflareinsights.com) and its page-view beacon (cloudflareinsights.com).
