# PC Upgrade Finder

Static homepage for PC Upgrade Finder, a planned tool for checking CPU / GPU / RAM
compatibility, power supply requirements and budget-aware upgrade paths.

> **Status:** preview. The recommendation engine is not built yet. Every interactive
> demo on the page uses fictional sample parts or the visitor's own inputs. None of it
> is real product, price or compatibility data.

## Structure

```
index.html            Homepage
404.html              Not-found page (served automatically by Cloudflare Pages)
favicon.svg           Brand mark / favicon
_headers              Cloudflare Pages security and cache headers
assets/css/styles.css All styles (no framework)
assets/js/main.js     Nav, tabs and demo logic (no dependencies, no network calls)
```

Plain HTML, CSS and JavaScript, with no build step, frameworks, external fonts, APIs or trackers.

## Preview locally

Any static file server works. From the repository root:

```sh
python -m http.server 8080
# then open http://localhost:8080
```

## Deploy (Cloudflare Pages)

- Build command: *(none)*
- Build output directory: `/` (repository root)
