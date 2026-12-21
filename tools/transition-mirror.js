// Transitional deployment helper for the move to public/ (docs/phase-2-technical-plan.md, section 2).
// Development only. Not part of the website. No dependencies.
//
// During the transitional release, the repository root holds an exact copy of public/ so that the site
// works under BOTH Cloudflare Pages settings: build output directory "/" (current) and "public" (new).
//
// Usage:
//   node tools/transition-mirror.js list
//       Print the root paths the mirror occupies (for review, and for removal in the cleanup commit).
//   node tools/transition-mirror.js create --out <dir>
//       Copy public/ into <dir> (e.g. a scratch folder that simulates the repository root).
//   node tools/transition-mirror.js create --root --confirm
//       Copy public/ into the repository root itself. Used only for the approved transitional release.

import { cp, readdir, mkdir } from "node:fs/promises";
import { join, resolve, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const PUBLIC = join(REPO, "public");
const [cmd, ...rest] = process.argv.slice(2);

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else out.push(relative(PUBLIC, full).split(sep).join("/"));
  }
  return out;
}

if (cmd === "list") {
  const top = [...new Set((await walk(PUBLIC)).map((f) => f.split("/")[0]))].sort();
  console.log(top.join("\n"));
} else if (cmd === "create") {
  let out;
  if (rest.includes("--root")) {
    if (!rest.includes("--confirm")) {
      console.error("Refusing to write into the repository root without --confirm.");
      process.exit(1);
    }
    out = REPO;
  } else {
    const i = rest.indexOf("--out");
    if (i === -1 || !rest[i + 1]) { console.error("Give --out <dir> or --root --confirm."); process.exit(1); }
    out = resolve(rest[i + 1]);
  }
  if (out === PUBLIC || out.startsWith(PUBLIC + sep)) { console.error("Output must not be inside public/."); process.exit(1); }
  await mkdir(out, { recursive: true });
  const files = await walk(PUBLIC);
  for (const f of files) {
    await mkdir(dirname(join(out, f)), { recursive: true });
    await cp(join(PUBLIC, f), join(out, f));
  }
  console.log(`Mirrored ${files.length} files from public/ to ${out}`);
} else {
  console.error("Usage: node tools/transition-mirror.js list | create --out <dir> | create --root --confirm");
  process.exit(1);
}
