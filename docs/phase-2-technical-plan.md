# PC Upgrade Finder: Phase 2 technical plan

**Status:** revision 11, 2026-12-21. Approved. Stages 1–6A are complete on the local `phase-2-engine` branch, with the pricing changes from the final pre-release review and the final catalog safety corrections. Nothing has been pushed, merged or deployed. Catalog 0.1.3 is the development dataset; its publication review, including a plain-English summary and the status of each unresolved issue, is in [publication-review.md](publication-review.md) and needs your approval. The release steps are in [release-checklist.md](release-checklist.md).

**Changes in revision 11 (final catalog safety corrections)**

- **Re-verification at runtime (issue 8):** each catalog part carries its re-verification date (`verification.dueOn`, from `reverifyDueOn`). From that date on, a Compatible or Incompatible result that uses the part becomes Needs Verification with the new reason `outdated`, keeping what the old data shows (`previousStatus`) and giving the dates. Results from current parts are untouched, so their conflicts are preserved. Plans are not built on an outdated conflict. The part summary shows "Due for re-check since …".
- **Adapters (issue 6):** `includedAdapters[].connectorsDocumented`. A power-connector result that needs an adapter whose plugs aren't documented is Needs Verification (ambiguous) and names the plugs to confirm.
- **Conflicting official documents (issue 9a):** entry-level `documentConflicts` (motherboard `maxMemoryGB` for now). Totals above the lower documented value, but within the recorded one, are Needs Verification (ambiguous).
- **Seasonic PCIe counts (issue 9b):** now unknown; card power checks on those units are Needs Verification (data missing).
- Catalog 0.1.3; controlled-date tests in `tests/reverification.test.js` and real-catalog sweeps in `tests/release-audit.test.js`.

**Changes in revision 10 (final pre-release review)**

- **Pricing display:** dollar amounts, a labelled subtotal of priced parts, remaining budget, and warnings about unpriced required parts, possible extra parts, shipping and taxes. An incomplete estimate is never called a total (section 7.1).
- **Catalog:** plain-English summary of the 10 unresolved issues, each classified as "publish with warning" or "block affected claims" ([publication-review.md](publication-review.md), section 2a).

**Changes in revision 9 (Stage 6A)**

- **Integration:** the homepage's Find My Upgrade buttons open `/finder/`. The Phase 1 demos and the upgrade brief are labelled "Concept demo". Homepage text that described the engine as unreleased, or promised power estimates and impact ordering, now matches what the finder does, and the homepage states the catalog, data, pricing and benchmark limits.
- **Testing:** `tests/release-audit.test.js` sweeps the real catalog for overstated compatibility or performance. `tools/journey-test.js` runs the whole visitor journey with real clicks on three viewports. `browser-smoke.js --setting old` tests the old Cloudflare setting. `tools/release-rehearsal.js` rehearses the transitional structure, rollback target and cleanup in a throwaway clone. The finder and journey tests accept `--url`.
- **Release:** `docs/release-checklist.md` gives the exact migration and rollback steps (expanding section 2.3). `docs/publication-review.md` reviews the 37 entries for disclosure.
- **Fix:** leaving the budget or a price field no longer re-renders the plans a second time, which could swallow the next click.
- **Baseline:** the homepage now differs from the Phase 1 screenshots by design. Release verification compares production with screenshots made from the release commit itself (checklist section 4), not with the Phase 1 baseline.

**Changes in revision 8 (Stage 5.1, from the Stage 5 review)**

- **Upgrade classification:** plans are labelled "Potential upgrade", "Alternative" or "Adds a part" from verified specification differences, never as faster. Graphics cards with equal video memory are offered as alternatives when other verified capabilities differ (section 7.1).
- **Ordering:** compatibility confidence outranks appearance for every priority (section 7.1).
- **GPU length:** catalog 0.1.2 records length as unknown for the four ASUS/PowerColor cards with unlabeled dimensions.

**Changes in revision 7**

- **Stage 5:** upgrade plans on the finder page, from `recommend.js`. Section 7.1 records how section 7 was implemented, including one ordering interpretation for your review.
- **Testing:** `tests/recommend.test.js`; the finder browser test covers the plans section.

**Changes in revision 6**

- **Stage 4:** the finder page at `/finder/` (section 10). Catalog follow-ups from the Stage 3 review are recorded in the source report and data changelog (0.1.1).
- **Testing:** `tools/finder-browser-test.js` tests the finder page; both browser tools share `tools/lib/browser.js`.

**Changes in revision 5**

- **Power (stage 3 decisions D1–D3):** no calculated estimates or headroom constants in V1. GPU chip vendor reference figures are informational only. The second CPU power connector follows the board maker's documentation (optional, required or unclear). PCIe power records physical connectors and independent cable runs separately, and a daisy-chained cable is accepted only when a maker explicitly allows it (section 5.1).
- **Catalog:** 37 manufacturer-verified entries. Approved domains may be expanded under D4; none were needed.

**Scope:** a working compatibility and upgrade recommendation engine for AMD AM4/AM5 systems. It runs entirely in the browser on local JSON data, is served from Cloudflare Pages as a static site, and uses no paid APIs, accounts, ads, tracking or external data services.

**Changes in revision 3**

- **Power:** GPU board power plus CPU TDP is no longer treated as a proven minimum load. Electrical Incompatible results now need reliable, applicable manufacturer specifications. Estimates are always labeled, with their assumptions, and return Needs Verification (section 5.1).
- **Migration:** a transitional release that works under both the old and new Cloudflare settings. It's checked first on a separate staging project, rollback included, before any production setting changes (section 2.3).
- **Commands:** tests run with `node --test "tests/**/*.test.js"`, because Node 24 takes file patterns rather than a folder.

**Changes in revision 2**

- **D1:** the whole-build verdict can't be Compatible when a critical check rests on visitor-entered data (section 3).
- **D2:** "Incompatible: BIOS update required", and Needs Verification whenever version formats are ambiguous (rule 3, section 4.3).
- **D3:** the three PSU outcomes are defined, and connectors are Incompatible unless an official solution is verified (rules 13 and 14, section 4.2).
- **D4:** a new deployment design that publishes only a `public/` folder. It replaces the `_redirects` idea (section 2).
- **D5:** editorial performance tiers are removed. There are no performance scores or rankings in the first release (sections 6 and 7).
- **D6:** re-verification windows of 6 and 12 months, plus manual "re-verify now" flags (section 8).

---

## 1. Architecture overview

```
public/                       ← the ONLY folder Cloudflare Pages publishes
  index.html                  Homepage (approved Phase 1 design, moved unchanged)
  404.html, favicon.svg
  _headers                    Security headers (interest-cohort removed)
  finder/index.html           The real engine UI
  assets/css/styles.css       Shared design system (existing)
  assets/css/finder.css       Finder-only styles
  assets/js/main.js           Homepage script (existing)
  assets/js/finder/           Finder code, native ES modules, no bundler
      data.js                 Loads and indexes catalog JSON
      model.js                Normalizes a build from catalog + visitor entries
      rules/                  One module per rule family (section 5)
      engine.js               Runs rules, computes verdicts
      recommend.js            Builds and orders upgrade plans
      bios.js                 Per-vendor BIOS version parsing
      ui/                     DOM code only
  data/catalog/               cpus, motherboards, gpus, memory, psus (.json) + meta.json

tests/                        node --test suites (repository only, never published)
tools/                        release-check.js, browser-smoke.js, transition-mirror.js, lib/static-server.js (stage 1);
                              validate-data.js, source-report.js (later stages)
docs/                         this plan, catalog source & validation report, data change log
README.md
```

**Key design choices**

- **Pure logic, separate from the DOM.** Everything in `data.js`, `model.js`, `rules/`, `engine.js`, `recommend.js` and `bios.js` is free of `document` and `window`. Node tests import the same files from `public/assets/js/finder/` that visitors load.
- **No dependencies and no package.json.** Node 24 detects ES module syntax automatically, so tests run with `node --test "tests/**/*.test.js"`. Visitors never need Node; it's used only on the development machine.
- **Security headers.** The existing `connect-src 'self'` and `script-src 'self'` already allow the catalog JSON and module scripts. The only header change is removing `interest-cohort=()`.
- **Privacy is unchanged.** Nothing leaves the browser, and nothing is stored between visits in Phase 2.

---

## 2. Deployment design (D4)

### 2.1 Approach

All public files move into `public/`, and Cloudflare Pages publishes only that folder. Tests, tools, docs and the README stay in the repository but are never uploaded, so they can't be served at all. There's nothing to hide with rules.

- **Moving the Phase 1 files** is done with `git mv`, so file history is kept. The homepage files, and their content, don't change.
- **Public URLs are unchanged:** `public/index.html` is still served at `/`, `public/assets/...` at `/assets/...`, and so on.
- **`_headers` and `404.html` move into `public/` too,** because Cloudflare Pages reads both from the published folder.

### 2.2 Required Cloudflare configuration change (one setting)

In the Cloudflare dashboard: **Workers & Pages → pc-upgrade-finder → Settings → Builds & deployments → Build configuration**

| Setting | Current (assumed) | New |
|---|---|---|
| Framework preset | None | None (unchanged) |
| Build command | *(empty)* | *(empty, unchanged)* |
| Build output directory | `/` (repository root) | **`public`** |
| Root directory | *(empty)* | *(empty, unchanged)* |

There's still no build step, no Node on Cloudflare and no new services. I can't see your Cloudflare settings, so the "current" column is inferred from how Phase 1 deployed. Please confirm it when we get to release.

### 2.3 Safe migration procedure (stage 6, each step only with your approval)

**Principle.** For one release, the repository contains the site **twice**: in `public/` and as an exact mirror at the repository root. Under the current setting (output = `/`) Cloudflare serves the root mirror; under the new setting (output = `public`) it serves `public/`. Both are byte-identical, so the homepage stays online, and unchanged, whichever setting is active. Switching back and forth is safe. The mirror is removed only after the new setting has been confirmed live.

**Tooling (built and tested in stage 1)**

- `node tools/transition-mirror.js create --root --confirm` creates the root mirror; `list` prints what it occupies.
- `node tools/release-check.js --transitional` requires the root mirror to be byte-identical to `public/` (it fails on any missing, changed or extra file). Normal mode fails if any site file is left at the root.
- `node tools/browser-smoke.js --dir <folder>` or `--url <site>` runs the browser, accessibility and header checks against a folder or a deployed URL. `--compare <baseline>` pixel-compares against screenshots of the current live homepage. Its `/public/index.html` check reveals which setting is live: it returns 200 under the old setting and 404 under the new one.

**Steps**

| Step | What happens | Production setting | Verification | Rollback |
|---|---|---|---|---|
| A. Local rehearsal | Build the transitional commit on the branch. Serve the repository root (old setting) and `public/` (new setting) with the local Cloudflare-like server. | unchanged | `release-check --transitional` passes; browser smoke on both layouts matches the live-site baseline pixel for pixel. *Rehearsed successfully in stage 1.* | none needed |
| B. Staging rehearsal | Create a separate free Pages project, e.g. `pc-upgrade-finder-staging`, connected to the same repository, with production branch `release-staging` and build output `public`. Push the transitional commit to `release-staging` only (needs your approval to push that branch). | unchanged | Browser smoke against the staging URL: every check passes, and the dev paths return 404. | n/a |
| B2. Rollback rehearsal on staging | On staging only: switch output to `/` and retry the deployment (should still serve the site, from the mirror); then use "Rollback to this deployment" on the earlier staging deployment. | unchanged | The site stays up through both changes. This proves the rollback mechanics before production is touched. Then the staging project can be deleted. | n/a |
| C. Transitional production release | Merge into `main` and push. Production still uses output `/`, so it serves the root mirror, which is identical to today's homepage. | `/` (unchanged) | Browser smoke against production with `--compare` to the baseline. Expected: dev files are reachable, as today (see note). | "Rollback to this deployment" on the previous production deployment |
| D. Switch the setting | You change Build output directory to `public`. Then use "Retry deployment" on the latest production deployment (no push needed). | **`public`** | Full browser smoke against production: all checks pass, including dev paths 404 and `/public/index.html` 404 (proves the new setting is live). | Instant: "Rollback to this deployment" on step C's deployment. Or set the output back to `/` and retry; the root mirror is still in the commit, so that also works. |
| E. Cleanup (after a few days stable) | Commit that removes the root mirror; `release-check` (normal mode) passes; push. | `public` | Browser smoke against production; `/public/index.html` must still return 404 *before* pushing (the gate that ensures the setting really is `public`). | Revert the cleanup commit, or dashboard rollback |

**Why this can't take the homepage offline**

- From step C onwards, every commit contains a complete site under *both* layouts until step E.
- Step E's cleanup is gated on the new setting being confirmed live.
- If a build ever fails, Cloudflare Pages keeps serving the last successful deployment. A configuration mistake therefore leaves the current site in place rather than removing it.

**Note on the transition window.** Between steps C and D, under the old setting, Cloudflare serves the whole repository, as it does today (the README is public now). That means `/docs`, `/tools`, `/tests` and `/public/` are briefly reachable. They contain no secrets or personal data. Steps C and D are planned back to back in one session to keep that window to minutes.

**Settings I can't see.** I can't see your Cloudflare dashboard. Before step B, please confirm the current build settings, especially that the output directory really is `/`. Menu names in the dashboard may differ slightly from section 2.2.

### 2.4 Local preview

`node tools/lib/static-server.js public 8080`, which also applies `_headers` and the 404 page as Cloudflare does. Or `python -m http.server 8080 --directory public` for a plain preview.

---

## 3. Results and verdicts (D1)

### 3.1 Individual checks

```jsonc
{
  "ruleId": "psu-gpu-connectors",
  "title": "Graphics card power connectors",
  "critical": true,
  "status": "compatible",       // compatible | incompatible | needs-verification | not-checked
  "basis": "manufacturer",      // manufacturer | user | mixed
  "reasonKind": "verified",     // verified | conflict | update-required | data-missing | setup-dependent | ambiguous | outdated (revision 11)
  "message": "The card needs 1× 12V-2x6; the PSU provides 1× native 12V-2x6 rated 600 W.",
  "action": null,               // what the visitor should check or do
  "evidence": [
    { "entry": "gpu", "field": "powerConnectors", "value": "...", "sourceId": "s1" },
    { "entry": "psu", "field": "connectors.12V-2x6", "value": "...", "sourceId": "s2" }
  ]
}
```

| Situation | Label shown on the check |
|---|---|
| Passes, using manufacturer data only | **Compatible** |
| Passes, but relies on any visitor-entered value | **Compatible · based on your entries** |
| Demonstrated conflict | **Incompatible** (plus "· based on your entries" when relevant) |
| BIOS below the required version | **Incompatible · BIOS update required** |
| Data missing, ambiguous, or depends on the visitor's setup | **Needs Verification**, naming the cause and a concrete action |
| Inputs not given | **Not checked**, with the reason |

### 3.2 Whole-build verdict

1. Any check is Incompatible → **Incompatible**. If the only conflicts are BIOS-update-required, the verdict says so and explains that the build may work after the update.
2. Otherwise, if any critical check is Needs Verification or Not checked → **Needs Verification**, listing the open checks.
3. Otherwise, if any critical check is "Compatible · based on your entries" → **Needs Verification: provisionally compatible based on your entries**. It lists which results rely on your entries and what to confirm.
4. Only when every critical check is Compatible on manufacturer data → **Compatible**.

The permanent **"Not checked by this tool"** list is always shown, whatever the verdict. It covers things like M.2 and storage, radiators and fans, case PSU length and front-panel connectors.

**Consequence to be aware of.** In Phase 2, case data is always visitor-entered. A complete build that includes a case will therefore never reach a plain Compatible verdict. To keep results useful, the page also shows **group summaries** under the whole-build verdict:

- **Core platform:** CPU, board, memory, BIOS.
- **Power:** PSU wattage and connectors.
- **Physical fit:** case, GPU, cooler.

Each group uses the same rules, so a visitor can see "Core platform: Compatible (manufacturer-verified)" while the whole build remains Needs Verification because of the case.

---

## 4. Hardware data schema

### 4.1 Common envelope

```jsonc
{
  "id": "msi-mag-b550-tomahawk",
  "kind": "motherboard",                  // cpu | motherboard | gpu | memory | psu
  "manufacturer": "MSI",
  "model": "MAG B550 TOMAHAWK",            // exact marketed model
  "partNumbers": ["..."],                 // MPN/SKU when published, else []
  "revision": null,                       // when it matters, else null
  "series": "MAG",                        // manufacturer series, null if none

  "specs": {
    "socket": { "v": "AM4", "src": "s1" } // every field: { v, src } or null = unknown
  },
  "appearance": {
    "finish": { "v": ["black"], "src": "s1" },
    "rgb": { "v": true, "src": "s1" }
  },

  "sources": [
    { "id": "s1", "type": "manufacturer-spec", "publisher": "MSI",
      "title": "...", "url": "https://...", "accessed": "YYYY-MM-DD" }
  ],

  "verification": {
    "verifiedOn": "YYYY-MM-DD",           // actual date pages were read
    "method": "...",
    "status": "verified",                 // verified | partial
    "unknownFields": ["..."],
    "reverifyWindowMonths": 12,           // 12 standard; 6 for actively maintained board support data
    "flags": [],                          // manual "re-verify now" flags (section 8)
    "notes": ""
  }
}
```

**Rules for the data**

- **Unknown is `null`.** It's never a default or a typical value.
- **Every non-null value cites a `src`.**
- **Not applicable is an explicit value** (for example `integratedGraphics: false`).
- **Allowed source types:** manufacturer spec pages, manufacturer CPU support lists, manufacturer manuals and datasheets. Nothing else. If a value isn't available from these, it stays `null`.

### 4.2 Kind-specific fields

> **Authoritative reference:** [data-schema.md](data-schema.md), generated from `schema.js`. Stage 2 refined a few fields from the lists below:
> - CPU power connectors are counts `{ eps8, eps4 }`.
> - GPU PSU figures are `psuGuidance { watts, kind, wording, appliesTo }`, and `required12v2x6RatingW` was added.
> - PSU connectors are `epsConnectors`, `pcieConnectors`, `pcieCableRuns [{ connectorsPerCable, count }]`, `pcieDaisyChain` and `cable12v2x6 [{ count, ratedW? }]` (stage 3, D3).
> - Boards record `secondaryCpuPower` (optional, required, not-applicable, or unknown; stage 3, D2).
> - GPUs can carry `pcieCableGuidance` (D3) and an informational `chipVendorPsuReference` (D1).
> - MSI boards carry `biosBoardCode`.
> - Cases can give `maxGpuSlots`, and coolers can be `boxed`.

**CPU**

| Field | Notes |
|---|---|
| socket | |
| memoryTypes, officialMemorySpeedMTs | |
| cores, threads, baseClockGHz, boostClockGHz, l3CacheMB | Displayed as specs only |
| defaultTdpW | AMD's published TDP |
| integratedGraphics | |
| pcieGeneration | |
| boxedCooler | |
| launchDate | |

**Motherboard**

| Field | Notes |
|---|---|
| socket, chipset, formFactor | |
| memoryType, memoryModuleType | |
| memorySlots, maxMemoryGB, maxMemoryPerSlotGB | |
| eccSupport | |
| cpuPowerConnectors | Plus `secondaryCpuPower` from the board manual (D2) |
| primaryPcieSlot | |
| biosFlashback | |
| biosVendorScheme | Selects the BIOS parser |
| stillReceivingBiosUpdates | Selects the 6-month window |
| cpuSupport | `{ src, listCheckedOn, entries: [{ cpuId, minBios, notes }] }` |

**GPU (exact partner model only)**

| Field | Notes |
|---|---|
| gpuChip | Identification only |
| memoryGB, memoryType | |
| lengthMm, heightMm, thicknessMm, slotWidth | |
| powerConnectors | |
| includedAdapters | `null` unless the card maker's box contents publish it |
| boardPowerW | From the card maker |
| psuGuidance | `{ watts, kind: "recommended" \| "minimum-required", wording, appliesTo: "this-model", src }`. The card maker's exact words are kept so rule 13 can tell a recommendation from a requirement. `null` when nothing applicable is published. |
| pcieInterface | |
| coolerDesign, fanCount | |

**Memory kit**

| Field | Notes |
|---|---|
| type | DDR4 / DDR5 |
| moduleType, ecc | |
| moduleCount, capacityPerModuleGB, totalGB | |
| ratedSpeedMTs, profiles, jedecSpeedMTs | |
| timings, voltage | |
| heightMm | |

**Power supply**

| Field | Notes |
|---|---|
| wattage | |
| formFactor | |
| atxVersion | |
| connectors | `epsConnectors`, `pcieConnectors`, `pcieCableRuns`, `pcieDaisyChain`, `cable12v2x6` (see 4.2 note) |
| officialCables | Separately sold or included cables the PSU maker documents, for example a 12V-2x6 cable for older units |
| modular, lengthMm | |
| efficiencyRating | Informational only |

**Appearance (where relevant):** finish (black, white, silver, other), rgb, series, GPU size class, coolerDesign.

### 4.3 Visitor-entered parts

These use the same shapes, with `"src": "user"` and `"provenance": "user"`. They're held in memory only. Every field is optional, and blank means unknown.

Two kinds are visitor-entered only:

- **Case:** max GPU length, max GPU thickness or slot count, supported board form factors, max CPU cooler height, PSU form factor.
- **CPU cooler:** height, supported sockets, or "using the boxed cooler".

---

## 5. Rules

Each rule is a module: `{ id, title, critical, group, needs, evaluate(build, ctx) }`. Rules never throw on missing data.

| # | Rule | Group | Critical | Logic |
|---|---|---|---|---|
| 1 | CPU socket | Core | yes | cpu.socket = board.socket |
| 2 | Board CPU support | Core | yes | On the support list → Compatible (cites list and date). Same socket but not listed → Needs Verification. |
| 3 | BIOS requirement | Core | yes | No minimum → Compatible. Installed BIOS reliably ≥ minimum → Compatible. Reliably < minimum → **Incompatible · BIOS update required**, explaining it may work after the update, and whether BIOS Flashback allows updating without a supported CPU. Installed version blank, ambiguous, beta, or from another board → **Needs Verification** (never guessed). |
| 4 | Memory generation | Core | yes | Kit type supported by both board and CPU |
| 5 | Memory module type | Core | yes | Desktop UDIMM required. SO-DIMM/RDIMM → Incompatible. ECC UDIMM: board support unknown → Needs Verification. |
| 6 | Memory slots and capacity | Core | yes | Modules ≤ slots; total ≤ board maximum; per-module ≤ per-slot maximum when known |
| 7 | Memory speed notice | Core | no | Informational only. XMP/EXPO speed isn't guaranteed. **Never Incompatible.** QVL status isn't used. |
| 8 | Display output | Core | yes | No graphics card and CPU lacks integrated graphics → Incompatible |
| 9 | GPU length | Fit | yes | Card length ≤ the case limit entered. Not entered → Not checked. |
| 10 | GPU thickness | Fit | yes | Thickness or slot width vs the case limit. Limit not entered → Needs Verification. |
| 11 | Board/case form factor | Fit | yes | Board form factor in the case's supported list. Not entered → Not checked. |
| 12 | CPU cooler | Fit | yes | Socket support and height vs case. Missing → Not checked. |
| 13 | PSU wattage | Power | yes | See section 5.1 |
| 14 | GPU power connectors | Power | yes | See section 5.1 |
| 15 | CPU power connectors | Power | yes | See section 5.1 (D2) |
| 16 | PSU/case form factor | Fit | no | When the case is entered |
| 17 | PCIe link notice | Core | no | Informational only, never Incompatible |

### 5.1 Power rules (D3)

**Rule 13: wattage**

The card maker's published PSU figure for the **exact card model** is the primary evidence. It's stored in `psuGuidance` with its exact wording (section 4.2), because "recommended" and "required" mean different things.

| Condition | Result |
|---|---|
| PSU wattage ≥ the card maker's published PSU figure for this exact card | **Compatible**, citing the source |
| PSU wattage < a figure the maker publishes as **recommended** | **Needs Verification**. Shows the gap and says the figure is the manufacturer's recommendation for a typical system, not a measured requirement. |
| PSU wattage < a figure the card or PSU maker explicitly publishes as a **minimum requirement** for this exact model | **Incompatible**, quoting the manufacturer's wording |
| The only figure is for a different model (for example the GPU vendor's reference card rather than this partner card) | Treated as no figure (next row) |
| No applicable manufacturer figure | **Needs Verification**, with reference figures only (below). Never Compatible or Incompatible. |

**Estimates (decision D1, final).** V1 calculates no system power estimate and uses no headroom constants. When there's no applicable manufacturer figure, rule 13 returns Needs Verification and lists the published CPU TDP, card board power and, where recorded, the GPU chip vendor's reference-design figure (`chipVendorPsuReference`) as separate reference values. They are never added together and never establish compatibility for another maker's card. The validator requires `psuGuidance` to cite the card's own maker and `chipVendorPsuReference` to cite AMD or NVIDIA. The Phase 1 40% rule is not reused, and the sum of TDP and board power is **not** treated as a proven minimum load or as measured consumption.

**When an electrical Incompatible is allowed.** Only on reliable, applicable manufacturer specifications:

- a manufacturer-stated *minimum* PSU requirement for the exact model (rule 13);
- missing required power connectors (rules 14 and 15);
- a cable or connector rating the manufacturer documents as below what the card requires, for example a 12V-2x6 cable rated 450 W where the card maker requires 600 W (rule 14);
- the board maker's statement that both CPU power connectors must be connected (rule 15);
- the card maker's requirement for separate PCIe cables that the PSU can't provide (rule 14).

In every other case, insufficient evidence returns Needs Verification.

**Rule 14: GPU connectors**

| Condition | Result |
|---|---|
| The PSU's native connectors meet the card's requirement (incl. 12V-2x6 cable rating ≥ what the card requires) | Compatible |
| Not met natively, but an official solution is **verified**: the adapter is listed in the card maker's published box contents, or the PSU maker documents an official cable | Compatible, with the solution named and cited |
| Not met, and no official solution verified | **Incompatible.** The message says to check the card's box contents or the PSU maker's cable options, which could change the result. |
| A native 12V-2x6 cable whose rating the PSU maker doesn't document | Needs Verification (never confirms compatibility) |

**PCIe cable runs (decision D3).** Physical PCIe connectors and independent cable runs are counted separately, and a daisy-chained cable (two connectors on one cable) is never two cables. The same logic covers the inputs of a card's included adapter. Only cables documented for this PSU model by its own maker are counted, and modular cables from other models or makers never are.

| PCIe inputs needed (n ≥ 2) | Result |
|---|---|
| Fewer physical connectors than n | Incompatible |
| At least n independent cables | Compatible |
| Fewer than n cables, so a daisy-chained cable would be needed, and the PSU or card maker explicitly allows it (neither forbids or discourages it) | Compatible, with a note |
| As above, but the card maker requires separate cables | Incompatible |
| As above with no explicit permission, or the cable layout isn't documented | Needs Verification |

**Rule 15: CPU power connectors (decision D2)**

| Condition | Result |
|---|---|
| PSU CPU (EPS) cables ≥ board connectors | Compatible |
| Fewer, but this PSU maker documents an official extra EPS cable | Compatible |
| Fewer, and the board maker documents the extra connector as optional (one primary connector is enough) | Compatible, with a note |
| Fewer, and the board maker states every connector is required | **Incompatible** |
| Fewer, and the documentation is unclear or silent | Needs Verification |
| No CPU cable at all | Incompatible |

---

## 6. BIOS version handling (D2)

- `bios.js` has one parser per vendor scheme, plus a board-identity check (some vendors prefix versions with a board code).
- A comparison is made **only** when both versions parse unambiguously under the same scheme and belong to the same board. Anything else returns Needs Verification, quoting both version strings.
- Beta, release-candidate or unrecognized suffixes → Needs Verification.
- Every scheme gets tests for ordering, prefixes, betas and malformed input.

---

## 7. Recommendation engine (D5)

**No performance scores, tiers or rankings in the first release.** Specs are presented as facts side by side, with a fixed notice: *"Higher clocks, core counts or video memory don't guarantee better real-world performance. We'll add evidence-based performance comparisons in a later release."*

**Inputs**

- The current build, including case and cooler.
- Which components the visitor wants to upgrade, and what feels slow (as in the Phase 1 brief).
- Priority: **performance, appearance or balance**.
- Appearance preferences.
- Scope: drop-in only, or allow a platform change.
- Optional budget, and optional prices the visitor enters per part.

**Process**

1. **Generate plans** from the catalog: single-part swaps, and platform plans (CPU + board + DDR5).
2. **Add every required co-replacement.** Examples: a PSU when connectors or wattage fail; a board and DDR5 memory for AM5; a cooler notice when moving from AM4 to AM5.
3. **Run the full rule engine** on each resulting build. Drop plans with any Incompatible result. BIOS-update-required plans are kept only when the update path is documented, and shown with the required steps.
4. **Order plans** by these steps, in this order. None of them uses model numbers or performance assumptions.
   1. Plans that address the components the visitor chose.
   2. Fewer open Needs Verification items.
   3. Fewer required co-replacements (and drop-in before platform change, when scope allows both).
   4. Appearance match. Weighted high for the appearance priority, low for performance, medium for balance.
   5. Budget fit, when every price in the plan is entered.
   6. A stable alphabetical tie-break.
5. **What "performance" priority means in v1.** It focuses suggestions on the components tied to what the visitor said feels slow, and shows the factual spec differences. The page states that it doesn't rank performance yet.
6. **Show 3 to 5 plans.** Each explains:
   - why it was suggested;
   - every part it requires;
   - each check's status and evidence;
   - what's unverified;
   - the subtotal of the prices entered, in US dollars, with how many parts are priced; never called a total (revision 10);
   - that suggestions come from a small catalog.

No MSRP data is stored or shown.

### 7.1 As implemented (stage 5)

`public/assets/js/finder/recommend.js` (pure) and `public/assets/js/finder/ui/plans.js` (page). Decisions made while implementing section 7:

- **How suggestions are classified (Stage 5.1).** Published values are compared with the current part's. *Headline specifications* (processor cores, threads, max boost clock, L3 cache; graphics card video memory; memory capacity and rated speed; power supply wattage, PCIe and CPU power connectors) can be higher or lower. *Capabilities* (processor memory types, official memory speed, integrated graphics, PCIe generation; graphics card memory type and PCIe interface; memory type; power supply ATX version and native 12V-2x6 cables) can only differ. Board power, length, slot width and TDP are shown for reference only.
  - **Potential upgrade:** at least one higher headline value and none lower. The plan says the values are higher and that higher specifications don't by themselves show better real-world performance.
  - **Alternative:** higher and lower headline values; or equal headline values with different capabilities (for example a graphics card with the same video memory but a different memory type or PCIe interface); or the current part's values are unknown. The plan says it isn't a confirmed upgrade and isn't shown to be faster.
  - **Adds a part:** a graphics card where there is none.
  - **Not suggested:** no verified difference, or only lower headline values, or no headline value published for the new part.
  - No benchmark, score or ranking is used or shown.
- **Drop-in candidates** stay on the current socket and memory type. Other sockets appear only as platform plans when the visitor allows a new platform.
- **Platform plans.** For each processor on another socket, every catalog board for that socket is tried; the best resulting plan is shown and the other boards that also work are listed as alternatives. Memory is added whenever the memory check fails or no memory was entered. The board's installed BIOS version is treated as unknown, so the BIOS check stays Needs Verification with "ask the seller or plan to update".
- **Co-replacements** (memory, power supply) are chosen from the catalog: the option with the fewest items to verify, then appearance (except for the performance priority), then a visitor-entered price, then name. Other working options are listed.
- **Cooler.** The cooler isn't in the catalog. If the visitor's cooler (or a missing boxed cooler) conflicts with the new processor, the plan lists "A CPU cooler for the new processor" as an unpriced requirement. A platform plan without a cooler entered says the cooler's socket support wasn't checked.
- **BIOS updates.** Kept only when the board has BIOS FlashBack, or when the current processor is on the board's support list and the installed BIOS already supports it (so it can run the update). The plan shows the steps and is labelled "Needs Verification · BIOS update required first", never Compatible.
- **What feels slow** only chooses which parts are looked at when none are ticked: games → graphics card and processor; video, 3D or photo work → processor, memory and graphics card; many apps at once → memory and processor. It never orders plans.
- **Ordering (corrected in Stage 5.1).** Compatibility confidence outranks every preference: (1) plans that address the chosen components; (2) fewer items still to verify, counting a required BIOS update as one; (3) fewer results that rely on the visitor's own entries. Only among plans with the same confidence: for the **appearance** priority, appearance match, then fewer extra parts, then budget fit; for **balance** and **performance**, fewer extra parts, then appearance, then budget fit. Then potential upgrades before alternatives, then the alphabetical tie-break. A plan's open compatibility items are always listed on it, whatever it looks like.
- **Variety.** The best plan of each kind of change (processor, graphics card, memory, power supply, new platform) is taken first, then the rest in order, up to five. Fewer are shown when fewer pass, with a notice that nothing was invented to fill the list.
- **Labels.** "Compatible on manufacturer data" only when the engine's verdict for the upgraded build is Compatible. Otherwise the engine's own label (including "provisionally compatible based on your entries"). Each plan separates items still to verify, checks not yet run because a part wasn't entered, and results based on the visitor's entries.
- **Prices** are kept in the page's memory only, keyed by catalog part, shared by every plan with that part, and never stored or sent. Negative or non-numeric prices are ignored. A plan with any unpriced part (or a requirement outside the catalog) is "Not fully priced" and isn't compared with the budget. *(Revision 10)* Prices and budget are in US dollars. Each plan shows "Subtotal for priced parts: $N (k of n parts priced)" and the remaining budget, qualified "before the unpriced parts" while any are unpriced. It lists unpriced required parts separately from optional ones, plus possible extra parts such as a cooler that wasn't entered. It always says that shipping, taxes and other costs aren't included and that this isn't the full cost of the upgrade. A plan counts as within budget only when every part is priced; it counts as over budget as soon as the priced parts alone exceed the budget.
- **Appearance** uses only finishes and lighting the maker documents; undocumented values are reported as unknown, never assumed.

---

## 8. Catalog research and maintenance

**Targets.** About 8 CPUs, 8 motherboards, 10 exact GPU models, 6 memory kits and 6 PSUs. These are targets only: an entry that can't be verified from manufacturer sources is left out, not filled.

**Selection criteria.** Entries are chosen to exercise every rule:

- AM4 and AM5;
- CPUs with and without integrated graphics;
- an older AM4 board with a BIOS minimum;
- ATX, micro-ATX and Mini-ITX;
- with and without BIOS Flashback;
- GPU lengths from about 200 to 360 mm, slot widths from 2 to 3.5, and 8-pin as well as 12V-2x6 connectors;
- DDR4 and DDR5, in 2- and 4-module kits;
- ATX 3.1 PSUs with native 12V-2x6, an 8-pin-only PSU, and an SFX PSU;
- black and white finishes, with and without RGB.

**Candidate CPUs, to be confirmed during research.** Ryzen 5 5600, 5600G, Ryzen 7 5700X3D, Ryzen 5 7600, 8600G, Ryzen 7 7800X3D, 9700X, 9800X3D. AMD's current lineup will be checked during research rather than assumed.

**Process for each entry**

1. Read the manufacturer pages.
2. Match the exact model, revision and part number.
3. Transcribe values field by field with their sources; ambiguous values stay `null` with a note.
4. Record the real access date.
5. Run the validator.

**Deliverable for your review.** `docs/catalog-source-report.md`, generated by `tools/source-report.js`. For every entry it lists: sources, fields filled, fields unknown, notes and the next re-verification date. It also includes the entries considered and rejected, with the reason.

**Re-verification (D6)**

- **Standard specifications:** every 12 months.
- **Motherboard CPU support and BIOS data:** at least every 6 months, tracked through `cpuSupport.listCheckedOn`. This applies to boards still receiving updates.
- **Re-verify now:** when we learn of a change sooner (a new BIOS, a revised spec page, a new support-list entry), a dated flag goes into `verification.flags`. The validator fails until the entry is re-verified and the flag resolved.
- **`docs/data-changelog.md`** records every data change, with its date and reason.
- There's no automatic change detection, because no external services are used. The report lists everything due within 60 days.

---

## 9. Testing (local only)

- **`tools/validate-data.js`** checks:
  - the schema and required fields;
  - that every non-null value has a valid source;
  - that sources are https and on the manufacturer's own domain (a per-manufacturer allowlist);
  - that dates are real and not in the future;
  - that `cpuSupport` references existing CPUs;
  - that IDs are unique;
  - re-verification windows and open flags.
- **`tests/rules/*.test.js`** uses real catalog parts and small fixtures:
  - incompatible sockets;
  - BIOS below the minimum, BIOS blank, ambiguous or beta BIOS strings;
  - DDR4 kit on AM5, SO-DIMM, too many modules, over capacity;
  - no display output;
  - GPU too long; thickness limit missing;
  - 12V-2x6 card on an 8-pin-only PSU: with a verified adapter, an unverified one, and an official PSU cable;
  - PSU below a *recommended* figure (Needs Verification), below a manufacturer-stated *minimum requirement* (Incompatible), and above the figure (Compatible);
  - a figure that only applies to a different model (treated as no figure);
  - no applicable figure → estimate shown, result is always Needs Verification and never Compatible or Incompatible;
  - a 12V-2x6 cable rated below the card's documented requirement (Incompatible);
  - no recommendation published, so the estimate path is used;
  - memory speed above spec never Incompatible;
  - an EPS shortfall;
  - verdict rules from section 3.2, including the "provisionally compatible" case.
- **`tests/bios.test.js`** covers every vendor scheme, including the ambiguous and malformed cases.
- **`tests/recommend.test.js`** covers co-replacements, exclusion of incompatible plans, missing prices, ordering rules, and a check that no performance score field exists in the output.
- **`tools/release-check.js`** checks the deployment:
  - every file referenced from `public/` exists inside `public/`;
  - nothing in `public/` is a test, tool, doc or `.md` file;
  - no external URLs in scripts or styles;
  - `_headers` has no `interest-cohort` entry.
- **`tools/browser-smoke.js`:** headless Chrome, as in Phase 1. It covers the homepage (console errors, layout at 390, 820 and 1440 px, keyboard flow, labels, screenshots and baseline comparison) and the security headers of `/` and `/finder/`.
- **`tools/finder-browser-test.js`:** the finder page with the real catalog: selection and live updates, manual entry and invalid values, missing information, conflicts, the "based on your entries" rules, accessibility and keyboard use, privacy (same-origin requests, no storage), and layouts at 1440, 820 and 390 px.

**Run with:** `node tools/validate-data.js && node --test "tests/**/*.test.js" && node tools/release-check.js && node tools/browser-smoke.js`.

---

## 10. Implementation stages (revised)

All work happens on the local `phase-2-engine` branch, one commit or more per stage. Nothing is merged, pushed or deployed until stage 6 with your approval. The live site stays exactly as it is until then.

| Stage | Contents | Review gate |
|---|---|---|
| **1. Foundation ✅ done** | Removed `interest-cohort` from `_headers`. Moved public files into `public/` with `git mv` (homepage unchanged). Added `release-check.js`, `browser-smoke.js`, `transition-mirror.js`, the local Cloudflare-like server, and tests. Rehearsed the migration locally. README updated. | Your review of the stage 1 report |
| **2. Engine core ✅ done** | Data schema, validator, BIOS parsers, all 17 rules, verdict and group logic, tests with synthetic fixtures. The PSU estimate methodology is proposed in `docs/psu-estimate-proposal.md`; no estimate formula is implemented. | Your review of the stage 2 report and the PSU proposal |
| **3. Catalog ✅ done** | 37 manufacturer-verified entries (8 CPUs, 8 boards, 10 GPUs, 6 memory kits, 5 PSUs); D1–D3 implemented; real-hardware test scenarios; `docs/catalog-source-report.md` (generated source tables plus research findings) and `docs/data-changelog.md` | **Your data review: required before release** |
| **4. Finder UI ✅ done** | `/finder/` page: catalog choice or labelled manual entry for each part (essential fields first, more on request); optional case, cooler and BIOS version; live verdict, Core platform / Power / Physical fit summaries, plain-language reasons, evidence with manufacturer sources vs your entries, Not-checked list; catalog coverage stated; responsive (desktop two-column, tablet/mobile single column with a results bar) and accessible. Tests: `tests/ui.test.js`, `tools/finder-browser-test.js` | **Visual review** |
| **5. Recommendations ✅ done** | Upgrade plans section on `/finder/`: preferences (parts to upgrade, what feels slow, priority, appearance, drop-in or new platform, budget); up to five plans from the catalog with every co-replacement, full engine checks, reasons, items to verify, visitor-entered prices; technical details on request (section 7.1). Tests: `tests/recommend.test.js`, plans section in `tools/finder-browser-test.js` | Your review |
| **6A. Integration and local release preparation ✅ done** | Homepage demos labelled "Concept demo"; Find My Upgrade buttons open `/finder/`; limits stated; release audit, journey test and rehearsal; publication review; release checklist. | Your visual approval of the finished site |
| **6B. Release** | Only with your approval, step by step: staging, merge, Cloudflare setting change, push, live verification ([release-checklist.md](release-checklist.md)). | **Final approval** |
| Later | Shareable builds through URL parameters; evidence-based performance comparisons; more catalog entries | |

The site stays ad-free throughout, and there are no paid APIs at any stage.

---

## 11. Technical risks

1. **Manufacturer sites may block automated reading.** Some pages load content with scripts or bot protection. I'll use alternative official pages and manuals; anything still unreadable stays `null` or the entry is dropped. I may ask you to confirm a page. The catalog may be smaller than the targets.
2. **Transcription errors** can't be detected by tests. Every value cites its page, and your review of the report is required.
3. **BIOS formats vary.** Ambiguous comparisons return Needs Verification (section 6).
4. **Measurement conventions differ** (GPU length with or without the bracket; case limits that assume no front fans or radiator). The forms explain what to enter, and margins under 10 mm get a note.
5. **Box contents and cable ratings are often unpublished.** Under D3, that means connector shortfalls show as Incompatible more often. The message explains how the visitor can resolve it.
6. **Recommended PSU wattage** is the card maker's whole-system assumption and differs between partner models of the same chip. It's shown with that caveat.
7. **A plain Compatible verdict for a complete build won't happen in Phase 2,** because case data is always visitor-entered (D1). The group summaries keep the result useful.
8. **A small catalog means few suggestions.** The UI says so instead of padding results.
9. **The migration depends on one dashboard setting.** The transitional release (section 2.3) keeps the site online under both settings, and it's rehearsed on a staging project (rollback included) before production changes. During the short window between steps C and D, development files are reachable under the old setting, as the README is today.
10. **Trademarks.** Product names are used for identification only; no manufacturer images or logos. "Not affiliated" and "verify before you buy" notices are shown.

---

## 12. Decision record

| # | Decision |
|---|---|
| D1 | Checks that pass on visitor data are labeled "Compatible · based on your entries". The whole build stays Needs Verification (provisionally compatible) when critical checks depend on visitor data. |
| D2 | "Incompatible · BIOS update required", with an explanation of the update path. Ambiguous versions → Needs Verification. |
| D3 (corrected in rev. 3) | Below the card maker's *recommended* figure → Needs Verification. Incompatible only on reliable, applicable manufacturer specifications: a stated minimum requirement for the exact model, missing required connectors, or documented insufficient cable ratings. Estimates are labeled with their assumptions and always return Needs Verification. TDP + board power is not treated as a proven minimum load. |
| D4 (extended in rev. 3) | Publish only `public/` (Build output directory = `public`). No `_redirects` hiding. Migrate through a transitional release that works under both settings, rehearsed on staging with rollback, before changing production (section 2.3). |
| D5 | No performance tiers, scores or rankings in the first release; specs are shown factually with a notice. |
| D6 | Re-verify specs every 12 months and board CPU support/BIOS data every 6 months; manual re-verify flags for earlier changes. |
