# PC Upgrade Finder

Static website for PC Upgrade Finder, a tool for checking PC hardware compatibility
and planning upgrades.

> **Status:** the live homepage is a preview. Its interactive demos use fictional sample
> parts or the visitor's own inputs, not real product, price or compatibility data.
> Phase 2, the real compatibility engine, is in development: the compatibility finder page
> (`public/finder/`), with upgrade plans, works locally but isn't released yet. See
> [docs/phase-2-technical-plan.md](docs/phase-2-technical-plan.md).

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
node tools/schema-doc.js               # regenerate docs/data-schema.md after schema changes
node tools/source-report.js            # regenerate the source tables in docs/catalog-source-report.md after data changes
```

`browser-smoke.js` also accepts `--url <deployed site>` and `--compare <baseline screenshot folder>`.
Both browser tools accept `--out <folder>` for their screenshots.

## Deploy (Cloudflare Pages)

- Build command: *(none)*
- Build output directory: **`public`** once the Phase 2 migration is complete. Until then the
  production project still publishes the repository root.

Don't change the Cloudflare setting on its own: follow the transitional migration in
section 2.3 of the [technical plan](docs/phase-2-technical-plan.md), which keeps the site
online under both settings.
