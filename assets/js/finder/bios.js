// PC Upgrade Finder: manufacturer-specific BIOS version parsing and comparison.
// Pure module. Principle: compare ONLY when both versions parse unambiguously under the board
// maker's scheme and belong to the same board. Anything else is reported as not comparable,
// and the compatibility rule then returns Needs Verification. Never guess.

const clean = (raw) => String(raw ?? "").trim().replace(/^(bios|uefi)\s+/i, "").replace(/^(version|ver\.?)\s*/i, "").trim();

/** Each scheme: parse(text, ctx) → { ok, key, display } | { ok: false, reason } */
export const SCHEMES = {
  asus: {
    label: "ASUS",
    example: "3607",
    parse(text) {
      if (!/^\d{3,4}$/.test(text)) return { ok: false, reason: "ASUS versions are 3–4 digit numbers, e.g. 3607" };
      return { ok: true, key: [Number(text)], display: text };
    }
  },
  gigabyte: {
    label: "GIGABYTE",
    example: "F31 or F31a",
    parse(text) {
      const m = /^F(\d{1,3})([a-z])?$/i.exec(text);
      if (!m) return { ok: false, reason: "GIGABYTE versions look like F31 or F31a" };
      return { ok: true, key: [Number(m[1]), m[2] ? m[2].toLowerCase().charCodeAt(0) - 96 : 0], display: "F" + m[1] + (m[2] ? m[2].toLowerCase() : "") };
    }
  },
  msi: {
    label: "MSI",
    example: "7C91vAA",
    parse(text, ctx = {}) {
      const m = /^([0-9A-Z]{4})V([0-9A-Z])([0-9A-Z])(\d)?$/i.exec(text);
      if (!m) return { ok: false, reason: "MSI versions include the board code, e.g. 7C91vAA (shown in the BIOS and on MSI's support page)" };
      const [, code, major, minor, beta] = m;
      if (beta) return { ok: false, reason: `${text} has a trailing digit, which MSI uses for beta releases` };
      if (ctx.boardCode && code.toUpperCase() !== ctx.boardCode.toUpperCase())
        return { ok: false, reason: `${text} is for board code ${code.toUpperCase()}, but this motherboard's code is ${ctx.boardCode.toUpperCase()}` };
      return { ok: true, key: [major.toUpperCase(), minor.toUpperCase()], code: code.toUpperCase(), display: code.toUpperCase() + "v" + major.toUpperCase() + minor.toUpperCase() };
    },
    // MSI ordering across different major characters (digits vs letters) is not reliably documented,
    // so only versions with the same major character and same minor character class are compared.
    compare(a, b) {
      if (a.code !== b.code) return { comparable: false, reason: `the versions are for different board codes (${a.code} vs ${b.code})` };
      if (a.key[0] !== b.key[0]) return { comparable: false, reason: `MSI release order between series ${a.key[0]} and ${b.key[0]} can't be determined reliably from the version text` };
      const cls = (c) => (/\d/.test(c) ? "digit" : "letter");
      if (cls(a.key[1]) !== cls(b.key[1])) return { comparable: false, reason: "MSI release order between numbered and lettered versions can't be determined reliably" };
      return { comparable: true, cmp: Math.sign(a.key[1].localeCompare(b.key[1])) };
    }
  },
  asrock: {
    label: "ASRock",
    example: "3.40",
    parse(text) {
      if (/^L\d/i.test(text)) return { ok: false, reason: `${text} starts with L, which ASRock uses for beta releases` };
      const m = /^P?(\d{1,2})\.(\d{1,2})$/i.exec(text);
      if (!m) return { ok: false, reason: "ASRock versions look like 3.40 or P3.40" };
      return { ok: true, key: [Number(m[1]), Number(m[2].padEnd(2, "0"))], display: m[1] + "." + m[2].padEnd(2, "0") };
    }
  }
};

function lexCompare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

/** Which other schemes would accept this text (used to explain likely mix-ups). */
function lookalikes(text, scheme) {
  return Object.entries(SCHEMES).filter(([k, s]) => k !== scheme && s.parse(text, {}).ok).map(([, s]) => s.label);
}

export function parseBios(scheme, raw, ctx = {}) {
  const s = SCHEMES[scheme];
  if (!s) return { ok: false, reason: "this motherboard's BIOS version format isn't known" };
  const text = clean(raw);
  if (!text) return { ok: false, reason: "no BIOS version given" };
  const r = s.parse(text, ctx);
  if (!r.ok) {
    const others = lookalikes(text, scheme);
    return { ok: false, reason: r.reason + (others.length ? ` ("${text}" looks like a ${others.join(" or ")} version; is it from a different board?)` : "") };
  }
  return r;
}

/**
 * Compare an installed BIOS with a required minimum.
 * Returns { comparable: true, cmp: -1 | 0 | 1, installed, minimum } or { comparable: false, reason }.
 * cmp < 0 means the installed version is older than the minimum.
 */
export function compareBios(scheme, installedRaw, minimumRaw, ctx = {}) {
  const min = parseBios(scheme, minimumRaw, ctx);
  if (!min.ok) return { comparable: false, reason: `the required version "${clean(minimumRaw)}" can't be read reliably: ${min.reason}` };
  const inst = parseBios(scheme, installedRaw, ctx);
  if (!inst.ok) return { comparable: false, reason: `your version "${clean(installedRaw)}" can't be compared reliably: ${inst.reason}` };
  const s = SCHEMES[scheme];
  const r = s.compare ? s.compare(inst, min) : { comparable: true, cmp: lexCompare(inst.key, min.key) };
  if (!r.comparable) return r;
  return { comparable: true, cmp: r.cmp, installed: inst.display, minimum: min.display };
}
