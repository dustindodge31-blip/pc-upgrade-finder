# PC Upgrade Finder

Static website for PC Upgrade Finder, a tool for checking PC hardware compatibility
and planning upgrades.

> **Status:** the live site is still the Phase 1 preview. Phase 2 (the compatibility finder at
> `public/finder/`, with upgrade plans, linked from the homepage) is complete on the
> `phase-2-engine` branch and waiting for release approval. The homepage's interactive demos are
> labelled concept demos: they use fictional sample parts, not real product, price or
> compatibility data. See [docs/phase-2-technical-plan.md](docs/phase-2-technical-plan.md) and
> [docs/release-checklist.md](docs/release-checklist.md).

## Repository layout

```
public/                  The website: the only folder that is published
  index.html             Homepage
  404.html               Not-found page (served automatically by Cloudflare Pages)
  favicon.svg            Brand mark / favicon
  _headers               Cloudflare Pages security and cache headers
  assets/css/styles.css  Styles (no framework)
  assets/css/finder.css  Compatibility finder styles
  finder/index.html      Compatibility finder page
  assets/js/main.js      Homepage script (no dependencies, no network calls)
  assets/js/finder/      Compatibility engine (browser + Node; no DOM or network in the logic)
  assets/js/finder/ui/   Finder page code (DOM); fields.js and format.js are pure and Node-tested
  data/catalog/          Hardware catalog JSON (manufacturer-sourced; see docs/catalog-source-report.md)

tests/                   Node.js tests and synthetic fixtures (development only, never published)
tools/                   Release checks, browser smoke test, local server (development only)
docs/                    Plans and data reports (development only)
```

Plain HTML, CSS and JavaScript. No build step, frameworks, external fonts, APIs, ads or trackers.
Visitors never need Node.js; it's used only for local development checks.

## Preview locally

Serve the `public/` folder. The bundled server applies `_headers` and the 404 page the way
Cloudflare Pages does:

```sh
node tools/lib/static-server.js public 8080
# or, without header emulation:
python -m http.server 8080 --directory public
```

Then open http://localhost:8080 (homepage) or http://localhost:8080/finder/ (compatibility finder).

## Checks (Node.js 22 or later, no dependencies to install)

```sh
node tools/validate-data.js            # hardware catalog: schema, sources, dates, conflicts
node --test "tests/**/*.test.js"       # unit tests (engine, rules, BIOS, schema, tooling)
node tools/release-check.js            # deployment and publishing rules
node tools/browser-smoke.js            # homepage browser, accessibility and header checks (uses local Chrome or Edge)
node tools/finder-browser-test.js      # finder page: selection, manual entry, conflicts, upgrade plans, accessibility, layouts
node tools/journey-test.js             # full visitor journey with real clicks on desktop, tablet and mobile
node tools/release-rehearsal.js        # migration rehearsal in a throwaway clone (both Cloudflare settings, rollback, cleanup)
node tools/publication-review.js       # regenerate the per-entry tables in docs/publication-review.md
node tools/schema-doc.js               # regenerate docs/data-schema.md after schema changes
node tools/source-report.js            # regenerate the source tables in docs/catalog-source-report.md after data changes
```

`browser-smoke.js`, `finder-browser-test.js` and `journey-test.js` accept `--url <deployed site>`. `browser-smoke.js` also accepts
`--compare <baseline screenshot folder>` and `--setting old` (the transitional release under the old Cloudflare setting).
Both browser tools accept `--out <folder>` for their screenshots.

## Deploy (Cloudflare Pages)

- Build command: *(none)*
- Build output directory: **`public`** once the Phase 2 migration is complete. Until then the
  production project still publishes the repository root.

Don't change the Cloudflare setting on its own: follow the transitional migration in the
[release checklist](docs/release-checklist.md), which keeps the site online under both
settings and gives the rollback for every step.
