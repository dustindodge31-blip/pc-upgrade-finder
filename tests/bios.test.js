// BIOS version parsing and comparison: compare only when reliable, never guess.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareBios, parseBios } from "../public/assets/js/finder/bios.js";

const cmp = (scheme, installed, min, ctx) => compareBios(scheme, installed, min, ctx);
const older = (r) => r.comparable && r.cmp < 0;
const sameOrNewer = (r) => r.comparable && r.cmp >= 0;

test("ASUS: numeric comparison, not text comparison", () => {
  assert.ok(sameOrNewer(cmp("asus", "1813", "1813")));
  assert.ok(sameOrNewer(cmp("asus", "3001", "1813")));
  assert.ok(older(cmp("asus", "999", "1001")), "999 is older than 1001 even though '9' > '1' as text");
  assert.ok(sameOrNewer(cmp("asus", "BIOS 2401", "1813")), "a 'BIOS' prefix is tolerated");
  assert.ok(sameOrNewer(cmp("asus", "  Version 2401 ", "1813")));
});

test("ASUS: malformed or foreign formats are not comparable", () => {
  for (const v of ["18.13", "F31", "7C91vAA", "", "12345", "abc"]) assert.equal(cmp("asus", v, "1813").comparable, false, v);
  assert.match(cmp("asus", "F31", "1813").reason, /looks like a GIGABYTE version/);
});

test("GIGABYTE: number then letter suffix", () => {
  assert.ok(older(cmp("gigabyte", "F31", "F31a")));
  assert.ok(sameOrNewer(cmp("gigabyte", "F31b", "F31a")));
  assert.ok(sameOrNewer(cmp("gigabyte", "f32", "F31c")), "case-insensitive");
  assert.ok(older(cmp("gigabyte", "F9", "F10")), "F9 is older than F10");
  assert.ok(sameOrNewer(cmp("gigabyte", "F60", "F60")));
  for (const v of ["31", "FA", "F31ab", "F-31"]) assert.equal(cmp("gigabyte", v, "F31").comparable, false, v);
});

test("MSI: same series compares; different series, betas and other boards don't", () => {
  const ctx = { boardCode: "7Z99" };
  assert.ok(sameOrNewer(cmp("msi", "7Z99vAC", "7Z99vAB", ctx)));
  assert.ok(older(cmp("msi", "7Z99vAA", "7Z99vAB", ctx)));
  assert.ok(sameOrNewer(cmp("msi", "7z99vab", "7Z99vAB", ctx)), "case-insensitive");
  assert.ok(older(cmp("msi", "7Z99v12", "7Z99v15", ctx)));
  // Different major characters: release order not reliably derivable
  assert.equal(cmp("msi", "7Z99v1C", "7Z99vAB", ctx).comparable, false);
  // Digit vs letter minor
  assert.equal(cmp("msi", "7Z99vA9", "7Z99vAB", ctx).comparable, false);
  // Beta (trailing digit)
  const beta = cmp("msi", "7Z99vAB1", "7Z99vAB", ctx);
  assert.equal(beta.comparable, false);
  assert.match(beta.reason, /beta/);
  // Another board's BIOS
  const other = cmp("msi", "7C91vAC", "7Z99vAB", ctx);
  assert.equal(other.comparable, false);
  assert.match(other.reason, /board code 7C91/);
  // Version without the board code can't be tied to the board
  assert.equal(cmp("msi", "AC", "7Z99vAB", ctx).comparable, false);
});

test("ASRock: decimal versions; L-prefixed betas aren't compared", () => {
  assert.ok(sameOrNewer(cmp("asrock", "3.40", "3.40")));
  assert.ok(sameOrNewer(cmp("asrock", "3.4", "3.40")), "3.4 and 3.40 are the same release");
  assert.ok(older(cmp("asrock", "3.30", "3.40")));
  assert.ok(sameOrNewer(cmp("asrock", "P10.08", "9.90")), "10.08 is newer than 9.90");
  assert.ok(sameOrNewer(cmp("asrock", "P3.50", "3.40")));
  const beta = cmp("asrock", "L3.51", "3.40");
  assert.equal(beta.comparable, false);
  assert.match(beta.reason, /beta/);
  assert.equal(cmp("asrock", "3.405", "3.40").comparable, false);
});

test("Unknown scheme, missing input or unreadable minimum are never compared", () => {
  assert.equal(cmp(undefined, "1813", "1813").comparable, false);
  assert.equal(cmp("acme", "1813", "1813").comparable, false);
  assert.equal(cmp("asus", "", "1813").comparable, false);
  assert.equal(cmp("asus", null, "1813").comparable, false);
  const badMin = cmp("asus", "1813", "F31");
  assert.equal(badMin.comparable, false);
  assert.match(badMin.reason, /required version/);
});

test("parseBios returns a display form", () => {
  assert.equal(parseBios("gigabyte", "f31A").display, "F31a");
  assert.equal(parseBios("asrock", "P3.4").display, "3.40");
  assert.equal(parseBios("msi", "7z99vab", { boardCode: "7Z99" }).display, "7Z99vAB");
});
