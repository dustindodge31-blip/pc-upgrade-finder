# Release checklist: Cloudflare migration and rollback

The exact steps for releasing Phase 2. This expands section 2.3 of the [technical plan](phase-2-technical-plan.md).

**Every step after section 1 needs your explicit approval first.** That covers pushing any branch, merging into `main`, and any change in the Cloudflare dashboard. I can't see or change your Cloudflare settings: dashboard steps are yours, and the commands verify the result.

| Name | Value |
|---|---|
| Production project | `pc-upgrade-finder` → https://pc-upgrade-finder.pages.dev |
| Production branch | `main`, currently `35ad780` (Phase 1). This is the rollback target for a full rollback |
| Release branch | `phase-2-engine` (local only) |
| Staging project (to create) | `pc-upgrade-finder-staging`, production branch `release-staging`, output `public` |
| Setting that changes | Build output directory: `/` (today, assumed) → `public` |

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

To confirm the rollback, check that https://pc-upgrade-finder.pages.dev/finder/ returns 404 and that the homepage says "Preview build: engine in development".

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
   `/public/index.html`, `/README.md`, `/docs/…`, `/tools/…` and `/tests/` must all return 404. This proves the new setting is live.

**Rollback, either way:**
- Deployments → the step C deployment → Rollback to this deployment. It's instant, and that deployment serves the root mirror.
- Or set the output directory back to `/` and retry. The mirror is still in the commit, so that also works.

Full rollback to Phase 1 at any point: roll back to the Phase 1 deployment. Rollback serves a deployment's already-built files, whatever the current setting.

## 6. Cleanup, step E (a few days after D; approval: "remove the root mirror and push")

1. Gate: `curl -I https://pc-upgrade-finder.pages.dev/public/index.html` must return **404**. This confirms the setting really is `public`.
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

## 7. What stays unchanged throughout

- Midnight Optic Studio: no step touches its repository, project or website.
- No new services, accounts, analytics, ads or paid APIs.
- The site only ever requests its own files.
