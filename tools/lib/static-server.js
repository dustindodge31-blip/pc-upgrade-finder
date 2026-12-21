// Minimal local static server that approximates Cloudflare Pages behavior for testing:
//  - serves files from one directory (the "build output directory")
//  - "/dir/" serves "dir/index.html"; "/dir" redirects to "/dir/" when that folder has an index
//  - unknown paths return the top-level 404.html with status 404
//  - applies response headers from the directory's _headers file (path patterns with * splats)
//  - never serves _headers itself
// Development only. Not part of the website. No dependencies.

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, resolve, sep, extname } from "node:path";
import { pathToFileURL } from "node:url";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json"
};

/** Parse a Cloudflare Pages _headers file into [{ pattern: RegExp, headers: [[name, value]] }]. */
export function parseHeadersFile(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (/^\s/.test(raw)) {
      if (!current) continue;
      const i = raw.indexOf(":");
      if (i === -1) continue;
      current.headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
    } else {
      const path = raw.trim();
      const re = new RegExp("^" + path.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
      current = { path, pattern: re, headers: [] };
      rules.push(current);
    }
  }
  return rules;
}

async function isFile(p) {
  try { return (await stat(p)).isFile(); } catch { return false; }
}

export async function startServer(rootDir, port = 0) {
  const root = resolve(rootDir);
  let headerRules = [];
  try { headerRules = parseHeadersFile(await readFile(join(root, "_headers"), "utf8")); } catch { /* no _headers */ }

  const applyHeaders = (res, urlPath) => {
    for (const rule of headerRules) {
      if (rule.pattern.test(urlPath)) for (const [k, v] of rule.headers) res.setHeader(k, v);
    }
  };

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      let urlPath = decodeURIComponent(url.pathname);
      const full = resolve(join(root, urlPath));
      if (full !== root && !full.startsWith(root + sep)) { res.writeHead(400); return res.end("Bad path"); }

      let file = null;
      if (urlPath.endsWith("/")) {
        if (await isFile(join(full, "index.html"))) file = join(full, "index.html");
      } else if (await isFile(full) && !full.endsWith(sep + "_headers")) {
        file = full;
      } else if (await isFile(join(full, "index.html"))) {
        res.writeHead(308, { Location: urlPath + "/" + url.search });
        return res.end();
      }

      if (file) {
        const body = await readFile(file);
        applyHeaders(res, urlPath);
        res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream" });
        return res.end(req.method === "HEAD" ? undefined : body);
      }

      applyHeaders(res, urlPath);
      const notFound = join(root, "404.html");
      if (await isFile(notFound)) {
        res.writeHead(404, { "Content-Type": TYPES[".html"] });
        return res.end(req.method === "HEAD" ? undefined : await readFile(notFound));
      }
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Server error: " + err.message);
    }
  });

  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const { port: actual } = server.address();
  return { url: `http://127.0.0.1:${actual}/`, close: () => new Promise((r) => server.close(r)) };
}

// CLI: node tools/lib/static-server.js <dir> [port]
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dir = process.argv[2] || "public";
  const { url } = await startServer(dir, Number(process.argv[3]) || 8080);
  console.log(`Serving ${resolve(dir)} at ${url} (Ctrl+C to stop)`);
}
