// PC Upgrade Finder: catalog loading. Pure module.
// The catalog is static JSON served from this site. Source URLs inside it are reference
// information for people to read; the engine never requests them.

import { KINDS } from "./schema.js";

export const CATALOG_FILES = { cpu: "cpus.json", motherboard: "motherboards.json", gpu: "gpus.json", memory: "memory.json", psu: "psus.json" };

/** Build an indexed catalog from already-parsed data: { meta, cpu: [...], motherboard: [...], ... } */
export function createCatalog(data) {
  const byId = new Map();
  const byKind = {};
  for (const kind of KINDS) {
    byKind[kind] = (data[kind] || []).slice();
    for (const e of byKind[kind]) byId.set(e.id, e);
  }
  return {
    meta: data.meta || {},
    get: (id) => byId.get(id) || null,
    list: (kind) => byKind[kind] || [],
    size: byId.size
  };
}

/**
 * Load the catalog in a browser from the same site (relative URLs only).
 * baseUrl defaults to "/data/catalog/". fetchFn can be injected for testing.
 */
export async function loadCatalog(baseUrl = "/data/catalog/", fetchFn = globalThis.fetch) {
  if (/^[a-z]+:\/\//i.test(baseUrl)) throw new Error("The catalog must be loaded from this site (relative URL only).");
  const get = async (file) => {
    const res = await fetchFn(baseUrl + file, { credentials: "same-origin" });
    if (!res.ok) throw new Error(`Catalog file ${file} could not be loaded (${res.status})`);
    return res.json();
  };
  const [meta, ...files] = await Promise.all([get("meta.json"), ...KINDS.map((k) => get(CATALOG_FILES[k]))]);
  const data = { meta };
  KINDS.forEach((k, i) => {
    if (files[i].kind !== k) throw new Error(`${CATALOG_FILES[k]} has kind ${files[i].kind}`);
    data[k] = files[i].entries;
  });
  return createCatalog(data);
}
