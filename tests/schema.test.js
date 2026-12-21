// Catalog schema and validation: missing specs, conflicting data, sources, dates, synthetic guard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { validateEntry, validateCatalog, addMonths, isIsoDate } from "../public/assets/js/finder/schema.js";
import { syntheticCatalog, f, syn, FIXTURE_TODAY } from "./fixtures/synthetic.js";

const clone = (x) => structuredClone(x);
const DOMAINS = { AMD: ["amd.com"], MSI: ["msi.com"] };

/** Turn a synthetic fixture into a realistic-looking (non-synthetic) entry for validator tests. */
function realistic(entry, { manufacturer = "AMD", host = "www.amd.com" } = {}) {
  const e = clone(entry);
  delete e.synthetic;
  e.id = e.id.replace(/^synthetic-/, "test-");
  e.manufacturer = manufacturer;
  e.model = "Validator Case " + e.id;
  e.verification.notes = "";
  e.verification.method = "Read manufacturer pages";
  for (const s of e.sources) { s.publisher = manufacturer; s.url = `https://${host}/products/${e.id}-${s.id}`; s.title = "Product page"; }
  return e;
}
const errorsOf = (entry, opts = {}) => validateEntry(entry, { today: FIXTURE_TODAY, manufacturerDomains: DOMAINS, ...opts }).errors;
const expectError = (entry, re, opts) => {
  const errs = errorsOf(entry, opts);
  assert.ok(errs.some((e) => re.test(e)), `expected an error matching ${re}, got:\n${errs.join("\n") || "(no errors)"}`);
};

test("synthetic fixtures are schema-valid as fixtures", () => {
  const r = validateCatalog(syntheticCatalog, { today: FIXTURE_TODAY, allowSynthetic: true });
  assert.deepEqual(r.errors, []);
  assert.equal(r.count, 29);
});

test("synthetic fixtures are rejected as catalog data", () => {
  const r = validateCatalog(syntheticCatalog, { today: FIXTURE_TODAY });
  for (const kind of ["cpu", "motherboard", "gpu", "memory", "psu"])
    for (const e of syntheticCatalog[kind]) assert.ok(r.errors.some((x) => x.startsWith(e.id + ": looks like synthetic")), e.id);
  // Even with the flag removed, the reserved test domain still marks it synthetic
  const sneaky = clone(f("cpu-am4-a"));
  delete sneaky.synthetic;
  sneaky.id = "amd-ryzen-test";
  expectError(sneaky, /synthetic/);
});

test("a realistic entry passes and the shipped catalog validates", () => {
  assert.deepEqual(errorsOf(realistic(f("cpu-am4-a"))), []);
  const out = execFileSync(process.execPath, ["tools/validate-data.js"], { encoding: "utf8" });
  assert.match(out, /0 error\(s\)/);
});

test("missing specifications", () => {
  const e = realistic(f("cpu-am4-a"));
  delete e.specs.cores;
  expectError(e, /specs\.cores is missing \(use null when unknown\)/);
  const id = realistic(f("cpu-am4-a"));
  id.specs.socket = null;
  id.verification.unknownFields.push("specs.socket");
  id.verification.status = "partial";
  expectError(id, /socket is required for identification/);
  const board = realistic(f("board-am4-gb"));
  delete board.cpuSupport;
  expectError(board, /cpuSupport is required/);
});

test("unknownFields must match the actual unknown values, and status must reflect them", () => {
  const e = realistic(f("cpu-am4-a"));
  e.specs.l3CacheMB = null;
  expectError(e, /unknownFields .* does not match/);
  e.verification.unknownFields = ["specs.l3CacheMB"];
  expectError(e, /status "verified" but some specs are unknown/);
  e.verification.status = "partial";
  assert.deepEqual(errorsOf(e), []);
});

test("wrong value types and unknown fields", () => {
  const e = realistic(f("cpu-am4-a"));
  e.specs.cores.v = 6.5;
  e.specs.socket.v = "LGA1700";
  e.specs.madeUp = { v: 1, src: "s1" };
  expectError(e, /specs\.cores must be an integer/);
  expectError(e, /specs\.socket must be one of AM4, AM5/);
  expectError(e, /specs\.madeUp is not a known field/);
  const g = realistic(f("gpu-long-12v"));
  g.specs.powerConnectors.v = [{ type: "12VHPWR-ish", count: 1 }];
  expectError(g, /powerConnectors item 1 "type" must be one of/);
});

test("source references", () => {
  const e = realistic(f("cpu-am4-a"));
  e.specs.cores.src = "s9";
  expectError(e, /specs\.cores cites unknown source "s9"/);
  const http = realistic(f("cpu-am4-a"));
  http.sources[0].url = "http://www.amd.com/x";
  expectError(http, /url must use https/);
  const spoof = realistic(f("cpu-am4-a"), { host: "amd.com.evil.example.net" });
  expectError(spoof, /not an approved domain for AMD/);
  const wrongPublisher = realistic(f("cpu-am4-a"), { manufacturer: "Some Retailer", host: "shop.example.net" });
  expectError(wrongPublisher, /no approved manufacturer domain list/);
  const sub = realistic(f("cpu-am4-a"), { host: "support.amd.com" });
  assert.deepEqual(errorsOf(sub), [], "subdomains of an approved domain are allowed");
  const none = realistic(f("cpu-am4-a"));
  none.sources = [];
  expectError(none, /at least one source is required/);
  const board = realistic(f("board-am4-gb"), { manufacturer: "MSI", host: "www.msi.com" });
  board.cpuSupport.src = "s1";
  expectError(board, /cpuSupport must cite a source of type cpu-support-list/);
});

test("verification dates", () => {
  assert.equal(isIsoDate("2026-02-30"), false);
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  const fut = realistic(f("cpu-am4-a"));
  fut.sources[0].accessed = "2027-01-05";
  fut.verification.verifiedOn = "2027-01-05";
  expectError(fut, /accessed date 2027-01-05 is in the future/);
  expectError(fut, /verifiedOn is in the future/);
  const order = realistic(f("cpu-am4-a"));
  order.sources[0].accessed = "2026-11-05";
  expectError(order, /accessed after verifiedOn/);
  const bad = realistic(f("cpu-am4-a"));
  bad.verification.verifiedOn = "2026-13-01";
  expectError(bad, /verifiedOn must be a real YYYY-MM-DD date/);
});

test("re-verification windows: 12 months standard, 6 months for maintained BIOS support data", () => {
  const old = realistic(f("cpu-am4-a"));
  old.verification.verifiedOn = "2025-12-01";
  old.sources[0].accessed = "2025-12-01";
  expectError(old, /re-verification overdue: verified 2025-12-01, due 2026-12-01/);
  const soon = realistic(f("cpu-am4-a"));
  soon.verification.verifiedOn = "2026-01-15";
  soon.sources[0].accessed = "2026-01-15";
  const w = validateEntry(soon, { today: FIXTURE_TODAY, manufacturerDomains: DOMAINS }).warnings;
  assert.ok(w.some((x) => /re-verification due by 2027-01-15/.test(x)), w.join("\n"));

  const board = realistic(f("board-am5-msi"), { manufacturer: "MSI", host: "www.msi.com" });
  board.cpuSupport.listCheckedOn = "2026-06-01";
  for (const s of board.sources) s.accessed = "2026-06-01";
  board.verification.verifiedOn = "2026-06-01";
  expectError(board, /CPU support list re-check overdue: checked 2026-06-01, due 2026-12-01/);
  const wrongWindow = realistic(f("board-am5-msi"), { manufacturer: "MSI", host: "www.msi.com" });
  wrongWindow.verification.reverifyWindowMonths = 12;
  expectError(wrongWindow, /reverifyWindowMonths must be 6/);
});

test("re-verify-now flags block until resolved", () => {
  const e = realistic(f("cpu-am4-a"));
  e.verification.flags = [{ raised: "2026-12-01", reason: "AMD updated the spec page" }];
  expectError(e, /open re-verification flag \(2026-12-01\): AMD updated the spec page/);
  e.verification.flags[0].resolvedOn = "2026-12-02";
  assert.deepEqual(errorsOf(e), []);
  e.verification.flags[0].resolvedOn = "2026-11-30";
  expectError(e, /resolvedOn must be a date on or after raised/);
});

test("conflicting data within an entry", () => {
  const cases = [
    ["cpu-am4-a", (e) => { e.specs.threads.v = 4; }, /threads is less than cores/],
    ["cpu-am4-a", (e) => { e.specs.boostClockGHz.v = 3.0; }, /boost clock is below base clock/],
    ["cpu-am5-a", (e) => { e.specs.memoryTypes.v = ["DDR4", "DDR5"]; }, /AM5 processors do not use DDR4/],
    ["board-am5-msi", (e) => { e.specs.memoryType.v = "DDR4"; }, /AM5 boards use DDR5/],
    ["board-am4-gb", (e) => { e.specs.maxMemoryGB.v = 256; }, /maximum memory exceeds slots × per-slot maximum/],
    ["board-am4-gb", (e) => { e.specs.secondaryCpuPower = { v: "optional", src: "s1" }; }, /only one CPU power connector/],
    ["board-am5-msi", (e) => { e.specs.secondaryCpuPower = { v: "not-applicable", src: "s1" }; }, /more than one CPU power connector/],
    ["psu-850-native", (e) => { e.specs.pcieCableRuns = { v: [{ connectorsPerCable: 2, count: 1 }], src: "s1" }; }, /do not add up to pcieConnectors/],
    ["psu-650-legacy", (e) => { e.specs.pcieDaisyChain = { v: { position: "supported", wording: "x" }, src: "s1" }; e.verification.unknownFields = e.verification.unknownFields.filter((x) => x !== "specs.pcieDaisyChain"); }, /no cable carries more than one connector/],
    ["ram-ddr4-2x16", (e) => { e.specs.totalGB.v = 64; }, /totalGB is not moduleCount × capacityPerModuleGB/],
    ["ram-ddr4-2x16", (e) => { e.specs.profiles.v = []; }, /no XMP\/EXPO profile/],
    ["ram-ddr5-2x16", (e) => { e.specs.ratedSpeedMTs.v = 3200; e.specs.jedecSpeedMTs.v = 3200; }, /DDR5 rated speed below 4000/],
    ["gpu-long-12v", (e) => { e.specs.thicknessMm.v = 30; }, /thickness 30 mm differs from slot width 3.5/],
    ["gpu-long-12v", (e) => { e.specs.psuGuidance.v.watts = 300; }, /PSU guidance is below the card's own board power/],
    ["gpu-short-8pin", (e) => { e.specs.includedAdapters.v = [{ from: "8-pin PCIe", fromCount: 2, to: "12V-2x6" }]; }, /includes a 12V-2x6 adapter but the card has no 12V-2x6 connector/],
    ["psu-sfx-600", (e) => { e.specs.lengthMm.v = 130; }, /SFX units are 100 mm long/]
  ];
  for (const [slug, mutate, re] of cases) {
    const host = slug.startsWith("board") ? "www.msi.com" : "www.amd.com";
    const e = realistic(f(slug), { manufacturer: host.includes("msi") ? "MSI" : "AMD", host });
    mutate(e);
    expectError(e, re);
  }
});

test("model names must not repeat the manufacturer (labels are \"manufacturer model\")", () => {
  const e = realistic(f("cpu-am4-a"));
  e.model = "AMD Ryzen 5 Test";
  assert.match(validateEntry(e, { today: FIXTURE_TODAY, manufacturerDomains: DOMAINS }).warnings.join("\n"), /repeats the manufacturer name/);
  e.model = "Ryzen 5 Test";
  assert.deepEqual(validateEntry(e, { today: FIXTURE_TODAY, manufacturerDomains: DOMAINS }).warnings, []);
});

test("D1/D3: guidance and official cables must come from the part's own maker", () => {
  const D = { ...DOMAINS, NVIDIA: ["nvidia.com"] };
  const addSource = (e, publisher, host) => { e.sources.push({ id: "s9", type: "manufacturer-spec", publisher, title: "Other maker page", url: `https://${host}/x`, accessed: e.sources[0].accessed }); };
  const gpu = realistic(f("gpu-long-12v"), { manufacturer: "MSI", host: "www.msi.com" });
  assert.deepEqual(validateEntry(gpu, { today: FIXTURE_TODAY, manufacturerDomains: D }).errors, []);
  addSource(gpu, "NVIDIA", "www.nvidia.com");
  gpu.specs.psuGuidance.src = "s9";
  assert.match(validateEntry(gpu, { today: FIXTURE_TODAY, manufacturerDomains: D }).errors.join("\n"), /psuGuidance must cite MSI's own documentation for this model \(cites NVIDIA\)/);
  const card = realistic(f("gpu-separate-cables"), { manufacturer: "MSI", host: "www.msi.com" });
  assert.match(validateEntry(card, { today: FIXTURE_TODAY, manufacturerDomains: D }).errors.join("\n"), /chipVendorPsuReference must cite the GPU chip vendor/);
  addSource(card, "NVIDIA", "www.nvidia.com");
  card.specs.chipVendorPsuReference.src = "s9";
  assert.deepEqual(validateEntry(card, { today: FIXTURE_TODAY, manufacturerDomains: D }).errors, []);
  const psu = realistic(f("psu-750-official-cable"), { manufacturer: "MSI", host: "www.msi.com" });
  assert.deepEqual(validateEntry(psu, { today: FIXTURE_TODAY, manufacturerDomains: D }).errors, []);
  addSource(psu, "AMD", "www.amd.com");
  psu.specs.officialCables.src = "s9";
  assert.match(validateEntry(psu, { today: FIXTURE_TODAY, manufacturerDomains: D }).errors.join("\n"), /officialCables must cite MSI's own documentation/);
});

test("conflicting data across entries and BIOS formats in support lists", () => {
  const catalog = { meta: { schemaVersion: 1, manufacturerDomains: DOMAINS }, cpu: [], motherboard: [], gpu: [], memory: [], psu: [] };
  const cpu = realistic(f("cpu-am5-a"));
  const board = realistic(f("board-am4-gb"), { manufacturer: "MSI", host: "www.msi.com" });
  board.cpuSupport.entries = [{ cpuId: cpu.id, minBios: "F60", notes: null }, { cpuId: "test-missing-cpu", minBios: "initial", notes: null }];
  catalog.cpu.push(cpu);
  catalog.motherboard.push(board, clone(board));
  const r = validateCatalog(catalog, { today: FIXTURE_TODAY });
  assert.ok(r.errors.some((e) => /lists test-cpu-am5-a as supported but the sockets differ \(AM4 vs AM5\)/.test(e)), r.errors.join("\n"));
  assert.ok(r.errors.some((e) => /references unknown CPU test-missing-cpu/.test(e)));
  assert.ok(r.errors.some((e) => /duplicate id/.test(e)));

  const badBios = realistic(f("board-am4-gb"), { manufacturer: "MSI", host: "www.msi.com" });
  badBios.cpuSupport.entries[1].minBios = "7C91vAA";
  expectError(badBios, /minBios "7C91vAA" does not parse as a gigabyte version/);

  // Rows that disagree must be recorded as unknown with the reason; a reason needs an unknown minimum.
  const rows = (entry) => { const b = realistic(f("board-am4-gb"), { manufacturer: "MSI", host: "www.msi.com" }); Object.assign(b.cpuSupport.entries[0], entry); return b; };
  expectError(rows({ minBios: "F60", listedAs: ["F60", "F62"] }), /listedAs has different values, so minBios must be null/);
  expectError(rows({ minBios: null, listedAs: ["F60", "F60"], minBiosIssue: "conflicting-rows" }), /conflicting-rows needs listedAs with at least two different values/);
  expectError(rows({ minBios: "F60", minBiosIssue: "unclear-value" }), /minBiosIssue is only valid when minBios is null/);
  expectError(rows({ minBios: null, minBiosIssue: "guess" }), /minBiosIssue must be one of/);
  expectError(rows({ listedAs: [] }), /listedAs must be a non-empty list/);
  expectError(rows({ bogus: 1 }), /unknown key "bogus"/);
  assert.deepEqual(errorsOf(rows({ minBios: null, listedAs: ["F60", "F62"], minBiosIssue: "conflicting-rows" })), []);
});

test("meta: domain lists must be plain manufacturer domains", () => {
  const catalog = { meta: { schemaVersion: 1, manufacturerDomains: { AMD: ["https://amd.com"], Fake: ["example.com"] } }, cpu: [], motherboard: [], gpu: [], memory: [], psu: [] };
  const r = validateCatalog(catalog, { today: FIXTURE_TODAY });
  assert.ok(r.errors.some((e) => /manufacturerDomains\.AMD/.test(e)));
  assert.ok(r.errors.some((e) => /manufacturerDomains\.Fake/.test(e)));
});

test("fixture helper refuses unknown fields", () => {
  assert.throws(() => syn("cpu", "x", { bogus: 1 }), /unknown field bogus/);
});

test("the generated schema reference is up to date", () => {
  const out = execFileSync(process.execPath, ["tools/schema-doc.js", "--check"], { encoding: "utf8" });
  assert.match(out, /up to date/);
});
