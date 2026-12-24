# Hardware catalog: source and validation report

Stage 3 of Phase 2, with the follow-ups from the Stage 3 and Stage 5 reviews and the final catalog safety corrections. Catalog version 0.1.3, researched and verified on 2026-12-21.

**Status: approved as the initial development dataset (2026-12-21). Not yet approved for public release.** The review-ready report with exact model names, source URLs, unresolved issues and verification status is [publication-review.md](publication-review.md) (Stage 6A). Nothing has been pushed or deployed.

### Decisions from the Stage 3 review

| # | Decision | How it is applied in 0.1.3 |
|---|---|---|
| 1 | NVIDIA "Required System Power" is manufacturer guidance based on a specified configuration | Recorded as `recommended`. Below it: Needs Verification, never an automatic Incompatible (item 8) |
| 2 | Accept the ASUS "1 to 3" / "1 to 2" adapter interpretation if the exact adapter and its connections are documented; daisy-chained cables are not assumed safe or sufficient | Each adapter now carries the maker's exact wording (`includedAdapters[].makerWording`), which results quote. The adapter's 8-pin plugs must be fed by separate PCIe cables unless a maker explicitly allows a daisy-chained cable (item 10) |
| 3 | Unknown minimum BIOS stays Needs Verification. Confirm the column of "all"; investigate duplicate rows; no conclusive result for unresolved conflicts | "all" confirmed in the "Validated since BIOS" column. Support entries record the raw values (`listedAs`) and why the minimum is unknown (`minBiosIssue`). Contradictory rows never give a conclusive BIOS result, whatever BIOS is installed (items 1, 2) |
| 4 | Use Sapphire's "H" as thickness only if confirmed against the exact product's dimensions | Not confirmable from Sapphire's documentation, so thickness is unknown. The same rule is applied to every card whose maker doesn't label its axes (item 9) |
| 5 | Five power supplies are acceptable for V1; do not invent a sixth | Unchanged: 5 |
| 6 | An ASUS-only motherboard catalog is acceptable for development; the UI must say so | The finder states the catalog's coverage next to the motherboard choice and in its coverage panel |
| 7 | (Stage 5 review) Don't treat inferred dimensions on the four ASUS/PowerColor cards as confirmed lengths | Length is unknown for those cards; the published unlabeled dimensions are quoted in their notes. The case-length check returns Needs Verification for them (item 15) |
| 8 | (Final safety corrections, issue 6) Results that rely on the ambiguous ASUS "1 to 3" / "1 to 2" adapters return Needs Verification, saying which plugs need confirming; no adapter or daisy-chained arrangement is assumed safe without maker documentation | The two ASUS adapters are marked `connectorsDocumented: false` (the three NVIDIA adapters, whose plugs NVIDIA names, are `true`). A card power check that needs such an adapter is Needs Verification and asks the visitor to confirm the plug types and count with ASUS and not to use a daisy-chained cable (item 10) |
| 9 | (Issue 8) A conclusion that relies on manufacturer data past its re-verification date is Needs Verification, shows the dates and can't produce a Compatible verdict; current conflicts are preserved | The engine marks each check that uses an overdue catalog part (section 9). The part summary shows "Due for re-check since …". A conflict from current parts is unchanged |
| 10 | (Issue 9a) PRIME A620M-A and TUF B650-PLUS WIFI: above 128 GB is Needs Verification while the spec page and manual disagree; not rejected without evidence | Both values are recorded (`documentConflicts`); totals above 128 GB and up to the spec-page maximum are Needs Verification and quote both documents (item 3) |
| 11 | (Issue 9b) Confirm the Seasonic connector counts with another official Seasonic source, or mark them unknown | No second Seasonic source could be read, so the PCIe connector counts and cable layout are **unknown** and every check that depends on them is Needs Verification (item 14) |

## 1. Summary

| Kind | Target | In catalog | Fully verified | Partial |
|---|---|---|---|---|
| Processors (AMD AM4/AM5) | about 8 | 8 (3 AM4, 5 AM5) | 7 | 1 |
| Motherboards | 8 | 8 (3 AM4, 5 AM5) | 0 | 8 |
| Graphics cards (exact models) | 10 | 10 (4 AMD-based, 6 NVIDIA-based) | 0 | 10 |
| Memory kits | 6 | 6 (2 DDR4, 4 DDR5) | 1 | 5 |
| Power supplies | 6 | **5** | 0 | 5 |

"Partial" means at least one value is recorded as unknown because the manufacturer's documentation doesn't state it. No value was estimated, inferred from other models, or taken from retailers, reviews or third-party databases.

The power supply target was missed on purpose. Three more candidates were researched, and each was rejected because the manufacturer's own documents disagree or are ambiguous about the cables (section 6).

## 2. Method

- **Sources.** Only official manufacturer product pages, support pages (CPU support lists), user manuals and datasheets were used, from the publishers and domains in `public/data/catalog/meta.json`.
- **Retrieval.** Every source was retrieved on 2026-12-21. Pages were read as text and PDFs were converted with `pdftotext`. Every value was copied from the retrieved text, not from search-result summaries.
- **Provenance.** Each value cites the exact source it came from, as `{ v, src }`. Each entry's `verification.notes` quotes the wording behind any value that needed interpretation.
- **Unknowns.** A value is left out (`null`) when the source doesn't state it. A value is also left out when it would have to come from a different model, a series-wide statement that doesn't identify the part, or product photos.
- **No circumvention.** Where a site refused automated requests, no attempt was made to get around its protection. Those manufacturers are left out (section 4).
- **Validation.** `node tools/validate-data.js` checks the catalog against the schema, the approved domains, the date and re-verification rules, and internal consistency. `tests/catalog.test.js` runs real-hardware scenarios against it.

### Approved domains (decision D4)

No domains had to be added. Every source sits on a domain already approved for its publisher, or a subdomain of one:

| Publisher | Hosts used |
|---|---|
| AMD | www.amd.com |
| ASUS | www.asus.com, rog.asus.com, dlcdnets.asus.com (manual PDFs) |
| NVIDIA | www.nvidia.com |
| Sapphire | www.sapphiretech.com |
| PowerColor | www.powercolor.com |
| G.SKILL | www.gskill.com |
| Corsair | www.corsair.com |
| Seasonic | seasonic.com (product pages and datasheet PDFs) |

## 3. Decisions D1–D3 as implemented

### D1: power supply wattage

- No system power estimate or headroom constant is calculated.
- Only the card maker's own figure for the exact model (`psuGuidance`) can confirm or rule out wattage. The validator rejects a `psuGuidance` that cites another publisher.
- A GPU chip vendor's reference-design figure (`chipVendorPsuReference`) is shown as reference only, and never confirms compatibility. It must cite AMD or NVIDIA.
- Two ASUS GeForce cards carry NVIDIA's reference figure for comparison.

### D2: additional CPU power connectors

`motherboard.secondaryCpuPower` records what the board maker documents:

| Value | When the power supply has fewer CPU cables than the board has connectors |
|---|---|
| `optional` | Compatible: one primary connector is enough |
| `required` | Incompatible |
| `null` (unclear or silent) | Needs Verification |
| `not-applicable` | Single-connector boards |

The three boards with two connectors take their wording from the ASUS manuals. For example: "Ensure to connect the 8-pin power plug, or connect both the 8-pin and 4-pin power plugs."

### D3: PCIe power cables

- **Separate counts.** A power supply records physical PCIe connectors (`pcieConnectors`) and independent cable runs (`pcieCableRuns`, connectors per cable × cables) separately. A daisy-chained cable never counts as two cables.
- **When a daisy-chained cable is accepted.** Only when the power supply maker (`pcieDaisyChain`) or the card maker (`pcieCableGuidance`) explicitly allows it, and neither forbids or discourages it.
- **Otherwise.** The result is Needs Verification. It becomes Incompatible only when the card maker requires separate cables that the power supply can't provide.
- **Other cables.** Official extra cables must cite the power supply's own maker. Cables from other models or makers are never counted, and every result on a modular unit says so.

### Further engine and schema changes in Stage 3

- A native 12V-2x6 cable's `ratedW` may be left out when the maker doesn't document it. Such a cable never confirms compatibility: the result is Needs Verification.
- The validator now warns when a model name repeats the manufacturer (labels read "manufacturer model").
- 0.1.1: CPU support entries gain `listedAs` and `minBiosIssue`; contradictory rows give Needs Verification with an explanation. Included adapters gain `makerWording`.

## 4. Documentation that could not be accessed

| Manufacturer | What happened | Effect |
|---|---|---|
| MSI | Every page, including the support pages, returned HTTP 403 "Access Denied" (bot protection). Download links redirect. | No MSI boards or cards |
| GIGABYTE | Product and spec pages returned HTTP 403. Guessed manual URLs on download.gigabyte.com returned 404. | No GIGABYTE boards or cards |
| ASRock | www.asrock.com returns a bot-check page (Incapsula) instead of content. Manual PDFs on download.asrock.com are reachable, but the CPU support lists are not. | No ASRock boards: without the support list no BIOS minimums could be recorded |
| ZOTAC | HTTP 468 (request blocked) | No ZOTAC cards |
| be quiet! | Product pages load, but the specifications are rendered by scripts and aren't in the page. | No be quiet! power supplies |
| AMD | Product pages for Ryzen 5 5600, 5600G, 5600GT, 5500, Ryzen 7 5700X and 5700X3D return 404. AMD's desktop listing no longer links them. | Those processors left out. No AM4 processor with integrated graphics is in the catalog. |

Because of these gaps, **all eight motherboards are ASUS**. Only the ASUS BIOS version format is exercised by real data; the MSI, GIGABYTE and ASRock formats are covered by synthetic tests only.

## 5. Questionable or conflicting specifications

Each item records what was done and why.

1. **ASUS "Validated since BIOS: all".** Re-checked on 2026-12-21 against the saved support pages: each list has the columns "CPU", "Validated since PCB", "Validated since BIOS" and "Note", and "all" appears in the **"Validated since BIOS"** column (the PCB column also shows "all"/"ALL" on every row). ASUS uses "all" even for processors released about two years after the board launched, such as Ryzen 9000 on the 2022 TUF GAMING B650-PLUS WIFI. That can't mean the board's first BIOS, so "all" is recorded as an unknown minimum (`minBiosIssue: "unclear-value"`). The BIOS check returns Needs Verification and explains that the maker doesn't define the value. This affects 18 of the 34 support-list entries. **Unresolved:** only ASUS can say what "all" means.
2. **Ryzen 7 9800X3D listed twice by ASUS.** All eight lists were checked for duplicate rows of catalog processors; only the 9800X3D is duplicated, on four AM5 boards. The two rows differ only in the core-count text ("8" vs "8.0"), not in model, PCB or note.
   - TUF GAMING B650-PLUS WIFI: "all" and "2613". ROG STRIX B650E-I GAMING WIFI: "all" and "2611". These rows **contradict** each other. They are recorded as `minBiosIssue: "conflicting-rows"` with both values in `listedAs`. The BIOS check returns Needs Verification for every installed version, even one above both values, and tells the visitor to confirm with ASUS. **Unresolved.**
   - PRIME A620M-A: both rows "2613"; PRIME X870-P WIFI: both rows "all". These agree, so the single value is used (2613; "all" stays unknown as in item 1).
3. **Maximum memory: manual vs current spec page.** PRIME A620M-A: 128 GB in the manual, 192 GB on the spec page. TUF GAMING B650-PLUS WIFI: 128 GB vs 256 GB. The current spec page is recorded and the conflict is noted. Higher capacities were probably added by later BIOS updates, but neither document says so. **0.1.3 (review decision 10):** the manual's value is now recorded too, as a `documentConflicts` entry citing the manual (E21802, E21902). Up to 128 GB is Compatible, because both documents allow it. Above 128 GB and up to the spec page's value the result is Needs Verification: it quotes both documents and asks the visitor to confirm with ASUS. It is not called a conflict, because the current spec page allows it. Above the spec page's value it is still Incompatible. **Unresolved:** only ASUS can say which document is current (for example, from which BIOS version the higher capacity applies).
4. **PRIME B450M-A II manual is out of date.** The manual (E17196) lists only 1st–3rd Gen Ryzen. The current spec page and CPU support list add Ryzen 5000, which is the entry's main upgrade scenario. The support list is used for processor support, and the manual for board details.
5. **ROG STRIX B650E-I chipset.** The ROG spec page says "AMD B650"; the product name says B650E. The page's wording is recorded.
6. **NVIDIA RTX 5090 adapter.** The spec table says "4x PCIe 8-pin cables (adapter in box)". The same page's preparation section says "3x PCIe 8-pin cables ... supports 3x or 4x". Four is recorded, which is the stricter figure.
7. **NVIDIA RTX 5080 page.** The preparation section refers to an "RTX 5090 Power Connector Adapter" and its clearance text matches the 5090 page; it appears to be copied. The 5080 spec table is used.
8. **NVIDIA "Required System Power".** NVIDIA footnotes these figures: "Minimum is based on a PC configured with a Ryzen 9 9950X processor ... Power requirements can be different depending on system configuration." Because the figure depends on the configuration, it is recorded as a recommendation. Below it, the result is Needs Verification, not Incompatible. **Approved** (review decision 1).
9. **Graphics card dimension labels (changed in 0.1.1).** Sapphire publishes "320(L) X 120.25(W) X 61.6 (H) mm" and doesn't define "W" or "H"; a re-check of all three Sapphire pages found no definition or diagram text. Matching "H" to the stated slot width is an inference, not a confirmation, so under review decision 4 **thickness and height are now unknown** for the Sapphire cards. The same rule is applied to every card: a dimension is recorded in a field only when the maker's own label means that field.
   - ASUS ("329 x 140 x 62.5 mm") and PowerColor ("340mm*132mm*69mm") don't label their axes: height and thickness are unknown.
   - NVIDIA labels its second dimension "Width": it is no longer recorded as height. NVIDIA doesn't state thickness in mm.
   - Every card keeps its stated slot width ("3 slot", "2.5 Slot", "2-Slot"), which the thickness check uses. A case limit given only in millimetres therefore returns Needs Verification for these cards.
10. **ASUS GPU adapters.** The TUF RTX 5070 Ti lists "1 x Adpater Cable (1 to 3)" [sic] and the Prime RTX 5070 lists "1 x Adapter Cable (1 to 2)", without naming connector types. Each card's only power input is "1 x 16-pin", so they are recorded as three- and two-PCIe-8-pin to 16-pin adapters. **This interpretation needs approval.** The alternative is to record box contents as unknown, which makes these cards Incompatible with power supplies that have no native 12V-2x6 cable. **Approved** (review decision 2), on the condition that the exact adapter is documented: each entry stores the maker's wording ("1 x Adpater Cable (1 to 3)", "1 x Adapter Cable (1 to 2)"; NVIDIA: "N x PCIe 8-pin cables (adapter in box)"), and every result that relies on an adapter quotes it. The adapter's plugs count as satisfied only on separate PCIe cables, unless a maker explicitly allows a daisy-chained cable. **0.1.3 (review decision 8):** the plug types and count are still not documented by ASUS, so the two adapters are marked `connectorsDocumented: false`. A card power check that would rely on one returns Needs Verification, never Compatible. The result quotes ASUS's wording, explains why the adapter would be needed (no native 12V-2x6 cable, an unrated one, or one rated too low), and asks the visitor to confirm with ASUS that the adapter takes N PCIe 8-pin (6+2-pin) plugs, outputs one 12V-2x6 plug, and whether each plug needs its own cable. It also warns against daisy-chained cables unless a maker allows them. A power supply with a native 12V-2x6 cable rated high enough doesn't need the adapter, so that result is unaffected. Real shortages (too few PCIe connectors) are still Incompatible. **Unresolved:** ASUS's manual or support would have to name the adapter's plugs.
11. **Connector naming.** ASUS writes "16-pin", NVIDIA "PCIe Gen 5 cable", and Corsair's SF750 table "12VHPWR (12+4) pin" while its feature text says "12V-2x6". All are recorded as the 12V-2x6 connector family, and a native cable's rating is only used where it is stated.
12. **Corsair RM1000x efficiency.** The spec table says Cybenetics Gold, but the marketing text mentions "Platinum/Titanium efficiency". The spec table is recorded; efficiency is informational only.
13. **Corsair 12V-2x6 cable ratings.** The RM850x and SF750 pages don't state the rating of the included cable. The "600W 12V-2x6 cable" shown on the RM850x page is a separately sold accessory and isn't counted. Only the RM1000x states one ("rated for 600W").
14. **Seasonic connector table (changed in 0.1.3, review decision 11).** The original FOCUS GX datasheet's PDF layout misaligns the table columns. 0.1.2 read it in raw text order and paired GX-650 with "4 (2 cables)" and GX-850 with "6 (3 cables)". Re-checking the saved text shows the PCI-E values ("6 (3 cables)", "6 (3 cables)", "4 (2 cables)", "4 (2 cables)", "2 (1 cables)") are **not printed on the model rows**; only the EPS value "2" is on each model's own row. The pairing was therefore an inference from their order. A second official Seasonic source was sought: the FOCUS GX product page shows cables in tabs rendered by scripts and now returns HTTP 403 (bot protection, not bypassed), and the full datasheet is too large to fetch again. Because the counts can't be confirmed, **`pcieConnectors` and `pcieCableRuns` are unknown** for both units. The EPS count (2) stays, because it is on the models' own rows. Every card power check on these units is now Needs Verification (data missing), never Compatible or Incompatible on these counts. **Unresolved:** a second official Seasonic document (manual, cable list, or a readable product page) would restore the values.
15. **Graphics card length from unlabeled dimensions (resolved in 0.1.2 by review decision 7).** ASUS and PowerColor list three unlabeled values: ASUS TUF RTX 5070 Ti "329 x 140 x 62.5 mm", ASUS Prime RTX 5070 "304 x 126 x 50 mm", ASUS Dual RTX 5060 "228 x 123 x 50 mm", PowerColor Red Devil "340mm*132mm*69mm" ("352mm*149mm*69mm with bracket"). 0.1.1 recorded the first value as length. In 0.1.2 length is **unknown** for these four cards, because neither maker says which value is the length. The values are quoted in each entry's notes so visitors can compare them with their case, and the case-length check returns Needs Verification. Slot width is still used for the thickness check. Still unresolved: a labeled length from ASUS or PowerColor would let these cards be checked conclusively.

## 6. Rejected candidates

| Candidate | Reason |
|---|---|
| Corsair RM750e (CP-9020295-NA) | Corsair's product page, RMe 2025 manual and RMe series guide give three different PCIe cable sets. |
| Corsair RM750x 2024 (CP-9020285-NA) | The product page lists a "PCIe 12V-2x6 to Dual 8-Pin" cable that Corsair's RMx ATX 3.1 cable guide doesn't list. It isn't documented whether that cable and the native 12V-2x6 cable can be used together. |
| Seasonic FOCUS GX ATX 3.1 (v5) | The datasheet lists cable counts but not connectors per cable, and doesn't make clear what its "12V-2x6 to 2 x 8P" cable is. |
| be quiet! Pure Power 12 M | Specifications not readable (section 4). |
| AMD Ryzen 5 5600 / 5600G / Ryzen 7 5700X3D | No AMD product page (section 4). The 5600X, 5800X3D and 5900X were used instead. |
| G.SKILL F5-6000J3036G32GX2-TZ5NRW as a white kit | Included, but its finish is unknown: the page says the series comes in "matte black or white" and doesn't state this part's colour. |
| MSI, GIGABYTE, ASRock and ZOTAC products | Documentation not accessible (section 4). |

## 7. Missing data and coverage limits

- **Motherboards.**
  - Per-slot memory maximums aren't stated anywhere and are unknown on all boards.
  - "Still receiving BIOS updates" is unknown on all boards (it would be a forecast). All boards therefore use the 6-month re-verification window.
  - ECC support on the AM4 boards is described as "varies by CPU" and recorded as unknown.
- **Processors.**
  - Ryzen 5 8600G: launch month unknown (AMD gives only "Q1 2024"); boxed cooler not stated.
  - The 7600's and 8600G's PCIe 4.0/5.0 and x8/x4 slot behaviour is described in the board notes only. The PCIe-link check is informational.
- **Graphics cards.**
  - NVIDIA and ASUS don't state the PCIe lane count, so the PCIe-link check doesn't run for those cards.
  - Board power is unstated for PowerColor and ASUS cards. Thickness in mm and height are unknown for every card (item 9); slot width is known for all ten.
  - Length is unknown for the PowerColor and three ASUS cards (item 15), so their case-length check is always Needs Verification.
  - No card in the catalog documents a requirement for separate PCIe cables (`pcieCableGuidance`). No power supply documents daisy-chain guidance (`pcieDaisyChain`). Those D3 paths are covered by synthetic tests only.
  - The two ASUS adapters' plugs aren't documented (item 10), so those cards' power checks that need the adapter are always Needs Verification.
- **Memory.** Module heights aren't on the G.SKILL specification pages, except the Flare X5 (33 mm, from the page's series description).
- **Power supplies.**
  - The Corsair RMx pages don't state the form factor.
  - The SF750 page gives no dimensions.
  - The original FOCUS GX datasheet doesn't state an ATX version.
  - Seasonic FOCUS GX PCIe connector counts and cable layout are unknown (item 14). With no daisy-chained cable layout on any real unit, the D3 cable-run paths are now exercised by synthetic tests only.
  - Official extra cables (`officialCables`) were not researched and are unknown for every unit.
- **Appearance.** Finish is recorded only where the product name states it (two white graphics cards). No memory kit or power supply has a documented colour.

## 8. Validation results (2026-12-21)

| Check | Result |
|---|---|
| `node tools/validate-data.js` | 37 entries, 0 errors, 0 warnings |
| `node --test "tests/**/*.test.js"` | 187 tests pass, including the real-catalog tests in `tests/catalog.test.js` and the safety sweeps in `tests/release-audit.test.js` |
| `node tools/schema-doc.js --check` | up to date |
| `node tools/source-report.js --check` | up to date |
| `node tools/release-check.js` | passes |
| `node tools/browser-smoke.js` | passes (Stage 6A changed the homepage text by design; see the release checklist for the new comparison baseline) |

The real-hardware scenarios in `tests/catalog.test.js` include:

- Ryzen 7 5800X3D on PRIME B450M-A II with BIOS 2409: "Incompatible · BIOS update required" (minimum 3211; the board has BIOS FlashBack).
- AM4 to AM5 swaps, covering socket and DDR4/DDR5 conflicts.
- A four-module DDR4 kit on a two-slot Mini-ITX board.
- Display output with and without integrated graphics.
- D2 on the three dual-connector ASUS boards.
- D3 (0.1.3): Seasonic PCIe counts are unknown, so no card power check on those units is conclusive; the PowerColor card on the SF750 (2 connectors) is still Incompatible.
- The ASUS adapters (0.1.3): Needs Verification on every power supply where the adapter would be needed, with the plug-confirmation action.
- Maximum memory on the two ASUS boards whose documents disagree (0.1.3): 128 GB Compatible, above 128 GB Needs Verification, above the spec-page maximum Incompatible.
- 12V-2x6 cards against documented and undocumented cable ratings.
- D1 with stated minimums (Sapphire, PowerColor), NVIDIA's configuration-dependent figures, and a partner card next to NVIDIA's reference figure.
- The 9800X3D's contradictory ASUS rows: Needs Verification with no BIOS, an old BIOS, and a BIOS newer than both listed values.
- Thickness by slot width on the Sapphire PULSE RX 9070 XT (3 slots fit 3, not 2; a millimetre-only case limit can't be compared).

## 9. Re-verification

| Entries | Re-verify by |
|---|---|
| Motherboards and their CPU support lists (6-month window) | 2027-06-21 |
| All other entries (12-month window) | 2027-12-21 |

The validator reports entries due within two months as warnings, and overdue entries as errors.

**At runtime (0.1.3, review decision 9).** Validation only protects a release; a published site keeps running after these dates. So the engine also compares each catalog part's re-verification date (`reverifyDueOn`: the specs' window, or six months after the CPU support list was checked, whichever is first) with the visitor's date:

- From the due date on, every Compatible or Incompatible result that uses an overdue part becomes **Needs Verification** (reason "outdated"). The message says what the data would show ("On the data we have, it would pass / would show a conflict / would need a BIOS update"), the note gives each part's checked and due dates, and the action points to the manufacturer's pages.
- Needs Verification results that use an overdue part keep their reason and gain the same note.
- A check whose parts are all current is untouched, so a conflict between current parts is preserved and still makes the verdict Incompatible.
- An overdue part can therefore never contribute to a Compatible verdict. Upgrade plans are not built on a conflict that is only outdated, and plan labels follow the verdict.
- The part summary shows "Due for re-check since <date>".

Controlled-date tests are in `tests/reverification.test.js` (synthetic) and `tests/release-audit.test.js` (the real catalog at 2027-06-21 and 2027-12-21).

## 10. Per-entry sources (generated)

<!-- GENERATED:START (tools/source-report.js) -->

Generated from `public/data/catalog/` (catalog version 0.1.10). Validation as of 2026-12-24: **127 entries, 0 errors, 0 warnings.**

| Kind | Entries | Fully verified | Partial | Unknown values |
|---|---|---|---|---|
| Processors | 36 | 26 | 10 | 13 |
| Motherboards | 19 | 0 | 19 | 79 |
| Graphics cards | 35 | 0 | 35 | 289 |
| Memory kits | 16 | 11 | 5 | 6 |
| Power supplies | 21 | 0 | 21 | 89 |

### Processors

#### AMD Ryzen 5 5600X (`amd-ryzen-5-5600x`)

Part numbers: `100-100000065BOX`, `100-000000065`, `100-100000065MPK`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 5600X product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-5-5600x.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists "Discrete Graphics Card Required". Memory: "Up to 3200 MT/s".

#### AMD Ryzen 7 5800X3D (`amd-ryzen-7-5800x3d`)

Part numbers: `100-100000651POF`, `100-000000651`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 5800X3D product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-7-5800x3d.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed: DDR4-3200 with 2 modules (1R or 2R); 4×1R DDR4-2933; 4×2R DDR4-2667. Thermal solution: "Not Included".

#### AMD Ryzen 9 5900X (`amd-ryzen-9-5900x`)

Part numbers: `100-100000061WOF`, `100-000000061`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 9 5900X product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-9-5900x.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists "Discrete Graphics Card Required" and thermal solution "Not Included".

#### AMD Ryzen 5 7600 (`amd-ryzen-5-7600`)

Part numbers: `100-100001015BOX`, `100-000001015`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 7600 product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-5-7600.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed: DDR5-5200 with 2 modules; DDR5-3600 with 4 modules. Graphics: AMD Radeon Graphics.

#### AMD Ryzen 7 7800X3D (`amd-ryzen-7-7800x3d`)

Part numbers: `100-100000910WOF`, `100-000000910`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 7800X3D product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-7-7800x3d.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed: DDR5-5200 with 2 modules; DDR5-3600 with 4 modules.

#### AMD Ryzen 5 8600G (`amd-ryzen-5-8600g`)

Part numbers: `100-100001237BOX`, `100-000001237`, `100-100001237MPK`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 8600G product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/8000-series/amd-ryzen-5-8600g.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration |

Unknown: `boxedCooler`, `launchDate`.

Notes: AMD gives the launch date only as "Q1 2024" (no month), and the page lists no thermal solution, so both are unknown. Graphics: AMD Radeon 760M. cTDP 45-65 W.

#### AMD Ryzen 7 9700X (`amd-ryzen-7-9700x`)

Part numbers: `100-100001404WOF`, `100-000001404`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 9700X product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9700x.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed: DDR5-5600 with 2 modules; DDR5-3600 with 4 modules.

#### AMD Ryzen 7 9800X3D (`amd-ryzen-7-9800x3d`)

Part numbers: `100-100001084WOF`, `100-000001084`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 9800X3D product specifications](https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9800x3d.html) | manufacturer-spec | AMD | 2026-12-21 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed: DDR5-5600 with 2 modules; DDR5-3600 with 4 modules. AMD recommends a liquid cooler.

#### AMD Ryzen 5 3600 (`amd-ryzen-5-3600`)

Part numbers: `100-100000031BOX`, `100-000000031`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 3600 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-5-3600.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists discrete graphics required. PCIe 4.0 x16 is CPU capability; actual operation depends on board.

#### AMD Ryzen 5 5600 (`amd-ryzen-5-5600`)

Part numbers: `100-100000927BOX`, `100-000000927`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 5600 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-5-5600.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists discrete graphics required. Memory up to DDR4-3200 with two modules; slower specifications with four modules.

#### AMD Ryzen 7 5700X (`amd-ryzen-7-5700x`)

Part numbers: `100-100000926WOF`, `100-100000926WOZ`, `100-000000926`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 5700X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-7-5700x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists no cooler in the box and requires discrete graphics; official DDR4 speed varies with module configuration.

#### AMD Ryzen 5 2600 (`amd-ryzen-5-2600`)

Part numbers: `YD2600BBAFBOX`, `YD2600BBM6IAF`, `YD2600BBAFMPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 2600 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-2000-series/amd-ryzen-5-2600.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 5 2600X (`amd-ryzen-5-2600x`)

Part numbers: `YD260XBCAFBOX`, `YD260XBCM6IAF`, `YD260XBCAFMPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 2600X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-2000-series/amd-ryzen-5-2600x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 7 2700 (`amd-ryzen-7-2700`)

Part numbers: `YD2700BBAFBOX`, `YD2700BBM88AF`, `YD2700BBAFMPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 2700 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-2000-series/amd-ryzen-7-2700.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 7 2700X (`amd-ryzen-7-2700x`)

Part numbers: `YD270XBGAFBOX`, `YD270XBGM88AF`, `YD270XBGAFMPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 2700X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-2000-series/amd-ryzen-7-2700x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 3 2200G (`amd-ryzen-3-2200g`)

Part numbers: `YD2200C5FBBOX`, `YD2200C5M4MFB`, `YD2200C5FBMPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 3 2200G general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-2000-series/amd-ryzen-3-2200g.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Graphics: Radeon Vega 8 Graphics. cTDP 46-65 W.

#### AMD Ryzen 5 2400G (`amd-ryzen-5-2400g`)

Part numbers: `YD2400C5FBBOX`, `YD2400C5M4MFB`, `YD2400C5FBMPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 2400G general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-2000-series/amd-ryzen-5-2400g.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Graphics: Radeon RX Vega 11 Graphics. cTDP 46-65 W.

#### AMD Ryzen 3 3100 (`amd-ryzen-3-3100`)

Part numbers: `100-100000284BOX`, `100-000000284`, `100-100000284MPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 3 3100 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-3-3100.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 3 3300X (`amd-ryzen-3-3300x`)

Part numbers: `100-100000159BOX`, `100-000000159`, `100-100000159MPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 3 3300X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-3-3300x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration |

Unknown: `boxedCooler`, `launchDate`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown. The AMD page gives no launch date, so it is unknown.

#### AMD Ryzen 3 3200G (`amd-ryzen-3-3200g`)

Part numbers: `YD3200C5FHBOX`, `YD3200C5M4MFH`, `YD3200C5FHMPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 3 3200G general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-3-3200g.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Graphics: Radeon Vega 8 Graphics. cTDP 45-65 W.

#### AMD Ryzen 5 3400G (`amd-ryzen-5-3400g`)

Part numbers: `YD3400C5FHSBX`, `YD3400C5M4MFH`, `YD3400C5FHSPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 3400G general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-5-3400g.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `officialMemorySpeedMTs`, `boxedCooler`.

Notes: Max memory speed by configuration: 2x1R DDR4-2933, 2x2R DDR4-2667, 4x1R DDR4-2133, 4x2R DDR4-1866. AMD gives no single memory speed (it differs between 2x1R and 2x2R), so the official speed is unknown. Graphics: Radeon RX Vega 11 Graphics. The AMD page lists no thermal solution, so the boxed cooler is unknown. cTDP 45-65 W. AMD marks some product IDs with a footnote asterisk; the asterisk is not part of the ID.

#### AMD Ryzen 5 3600X (`amd-ryzen-5-3600x`)

Part numbers: `100-100000022BOX`, `100-000000022`, `100-100000022MPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 3600X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-5-3600x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 7 3700X (`amd-ryzen-7-3700x`)

Part numbers: `100-100000071BOX`, `100-000000071`, `100-100000071MPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 3700X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-7-3700x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 7 3800X (`amd-ryzen-7-3800x`)

Part numbers: `100-100000025BOX`, `100-000000025`, `100-100000025MPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 3800X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-7-3800x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 9 3900X (`amd-ryzen-9-3900x`)

Part numbers: `100-100000023BOX`, `100-000000023`, `100-100000023MPK`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 9 3900X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-9-3900x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, launchDate |

Unknown: `boxedCooler`.

Notes: AMD lists "Discrete Graphics Card Required". The AMD page lists no thermal solution, so the boxed cooler is unknown.

#### AMD Ryzen 9 3950X (`amd-ryzen-9-3950x`)

Part numbers: `100-100000051WOF`, `100-000000051`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 9 3950X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-3000-series/amd-ryzen-9-3950x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. AMD lists "Discrete Graphics Card Required". AMD: cooler not included, liquid cooling recommended.

#### AMD Ryzen 5 4500 (`amd-ryzen-5-4500`)

Part numbers: `100-100000644BOX`, `100-000000644`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 4500 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-4000-series/amd-ryzen-5-4500.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 5 5500 (`amd-ryzen-5-5500`)

Part numbers: `100-100000457BOX`, `100-000000457`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 5500 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-5-5500.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 5 5600G (`amd-ryzen-5-5600g`)

Part numbers: `100-100000252BOX`, `100-000000252`, `100-100000252MPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 5600G general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-5-5600g.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Graphics: Radeon Graphics. cTDP 45-65 W.

#### AMD Ryzen 5 5600GT (`amd-ryzen-5-5600gt`)

Part numbers: `100-100001488BOX`, `100-000001488`, `100-100001488MPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 5600GT general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-5-5600gt.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. Graphics: Radeon Graphics. cTDP 45-65 W.

#### AMD Ryzen 5 5600X3D (`amd-ryzen-5-5600x3d`)

Part numbers: `100-100001176WOF`, `100-000001176`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 5 5600X3D general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-5-5600x3d.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 7 5700 (`amd-ryzen-7-5700`)

Part numbers: `100-100000743SBX`, `100-000000743`, `100-100000743SPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 5700 general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-7-5700.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. AMD lists "Discrete Graphics Card Required". cTDP 45-65 W. AMD marks some product IDs with a footnote asterisk; the asterisk is not part of the ID.

#### AMD Ryzen 7 5700G (`amd-ryzen-7-5700g`)

Part numbers: `100-100000263BOX`, `100-000000263`, `100-100000263MPK`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 5700G general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-7-5700g.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Graphics: Radeon Graphics. cTDP 45-65 W.

#### AMD Ryzen 7 5700X3D (`amd-ryzen-7-5700x3d`)

Part numbers: `100-100001503WOF`, `100-000001503`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 5700X3D general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-7-5700x3d.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: Max memory speed by configuration: 2x1R DDR4-3200, 2x2R DDR4-3200, 4x1R DDR4-2933, 4x2R DDR4-2667. AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 7 5800X (`amd-ryzen-7-5800x`)

Part numbers: `100-100000063WOF`, `100-000000063`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 7 5800X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-7-5800x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists "Discrete Graphics Card Required".

#### AMD Ryzen 9 5950X (`amd-ryzen-9-5950x`)

Part numbers: `100-100000059WOF`, `100-000000059`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [AMD Ryzen 9 5950X general specifications](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-9-5950x.html) | manufacturer-spec | AMD | 2026-12-24 | socket, memoryTypes, officialMemorySpeedMTs, cores, threads, baseClockGHz, boostClockGHz, l3CacheMB, defaultTdpW, integratedGraphics, pcieGeneration, boxedCooler, launchDate |

Unknown: none.

Notes: AMD lists "Discrete Graphics Card Required".

### Motherboards

#### ASUS PRIME B450M-A II (`asus-prime-b450m-a-ii`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME B450M-A II tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-b450m-a-ii/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | chipset |
| [PRIME B450M-A II user guide (E17196)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/PRIME_B450M-A_II/E17196_PRIME_B450M-A_II_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-21 | socket, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot, biosFlashback |
| [ASUS PRIME B450M-A II CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-b450m-a-ii/helpdesk_cpu/?model2Name=PRIME-B450M-A-II) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 2409 |  |
| `amd-ryzen-7-5800x3d` | 3211 |  |
| `amd-ryzen-9-5900x` | 2409 |  |
| `amd-ryzen-5-3600` | 0310 |  |
| `amd-ryzen-5-5600` | 3211 |  |
| `amd-ryzen-7-5700x` | 3211 |  |
| `amd-ryzen-5-2600` | 0310 |  |
| `amd-ryzen-5-2600x` | 0310 |  |
| `amd-ryzen-7-2700` | 0310 |  |
| `amd-ryzen-7-2700x` | 0310 |  |
| `amd-ryzen-3-2200g` | 0310 |  |
| `amd-ryzen-5-2400g` | 0310 |  |
| `amd-ryzen-3-3100` | 0310 |  |
| `amd-ryzen-3-3300x` | 0310 |  |
| `amd-ryzen-3-3200g` | 0310 |  |
| `amd-ryzen-5-3400g` | 0310 |  |
| `amd-ryzen-5-3600x` | 0310 |  |
| `amd-ryzen-7-3700x` | 0310 |  |
| `amd-ryzen-7-3800x` | 0310 |  |
| `amd-ryzen-9-3900x` | 0310 |  |
| `amd-ryzen-9-3950x` | 0310 |  |
| `amd-ryzen-5-4500` | 3211 |  |
| `amd-ryzen-5-5500` | 3211 |  |
| `amd-ryzen-5-5600g` | 2409 |  |
| `amd-ryzen-5-5600gt` | 3802 |  |
| `amd-ryzen-5-5600x3d` | 3802 |  |
| `amd-ryzen-7-5700` | 3211 |  |
| `amd-ryzen-7-5700g` | 2409 |  |
| `amd-ryzen-7-5700x3d` | 3802 |  |
| `amd-ryzen-7-5800x` | 2409 |  |
| `amd-ryzen-9-5950x` | 2409 |  |

Notes: The manual (E17196) predates Ryzen 5000 support and lists only 1st-3rd Gen Ryzen; the current spec page and CPU support list add Ryzen 5000 Series. Manual: "mATX Form Factor", "Ensure to connect the 8-pin power plug.", "*ECC memory (ECC mode) support varies by CPU" (ECC recorded as unknown). CPU support list re-read on 2026-12-24; other values as verified on 2026-12-21.

#### ASUS TUF GAMING B550-PLUS (`asus-tuf-gaming-b550-plus`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS TUF GAMING B550-PLUS tech specs](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b550-plus/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot, biosFlashback |
| [TUF GAMING B550-PLUS user guide (E16576)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/TUF_GAMING_B550-PLUS/E16576_TUF_GAMING_B550-PLUS_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-21 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS TUF GAMING B550-PLUS CPU support list](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b550-plus/helpdesk_cpu/?model2Name=TUF-GAMING-B550-PLUS) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1004 |  |
| `amd-ryzen-7-5800x3d` | 2423 |  |
| `amd-ryzen-9-5900x` | 1004 |  |
| `amd-ryzen-5-3600` | 0242 |  |
| `amd-ryzen-5-5600` | 2423 |  |
| `amd-ryzen-7-5700x` | 2423 |  |
| `amd-ryzen-3-3100` | 0242 |  |
| `amd-ryzen-3-3300x` | 0242 |  |
| `amd-ryzen-5-3600x` | 0242 |  |
| `amd-ryzen-7-3700x` | 0242 |  |
| `amd-ryzen-7-3800x` | 0242 |  |
| `amd-ryzen-9-3900x` | 0242 |  |
| `amd-ryzen-9-3950x` | 0242 |  |
| `amd-ryzen-5-4500` | 2423 |  |
| `amd-ryzen-5-5500` | 2423 |  |
| `amd-ryzen-5-5600g` | 1401 |  |
| `amd-ryzen-5-5600gt` | 2803 |  |
| `amd-ryzen-5-5600x3d` | 2803 |  |
| `amd-ryzen-7-5700` | 2423 |  |
| `amd-ryzen-7-5700g` | 1401 |  |
| `amd-ryzen-7-5700x3d` | 2803 |  |
| `amd-ryzen-7-5800x` | 1004 |  |
| `amd-ryzen-9-5950x` | 1004 |  |

Notes: Spec page: "ECC Memory (ECC mode) support varies by CPU" (ECC recorded as unknown). PCIe 4.0 x16 applies to Ryzen 5000/3000 processors. Manual: "Ensure to connect the 8-pin power plug." CPU support list re-read on 2026-12-24; other values as verified on 2026-12-21.

#### ASUS ROG STRIX B550-I GAMING (`asus-rog-strix-b550-i-gaming`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS ROG STRIX B550-I GAMING tech specs](https://rog.asus.com/motherboards/rog-strix/rog-strix-b550-i-gaming-model/spec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot, biosFlashback |
| [ASUS ROG STRIX B550-I GAMING CPU support list](https://www.asus.com/supportonly/rog%20strix%20b550-i%20gaming/helpdesk_cpu/) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1202 |  |
| `amd-ryzen-7-5800x3d` | 2603 |  |
| `amd-ryzen-9-5900x` | 1202 |  |
| `amd-ryzen-5-3600` | 0205 |  |
| `amd-ryzen-5-5600` | 2603 |  |
| `amd-ryzen-7-5700x` | 2603 |  |
| `amd-ryzen-3-3100` | 0205 |  |
| `amd-ryzen-3-3300x` | 0205 |  |
| `amd-ryzen-3-3200g` | 2003 |  |
| `amd-ryzen-5-3400g` | 2003 |  |
| `amd-ryzen-5-3600x` | 0205 |  |
| `amd-ryzen-7-3700x` | 0205 |  |
| `amd-ryzen-7-3800x` | 0205 |  |
| `amd-ryzen-9-3900x` | 0205 |  |
| `amd-ryzen-9-3950x` | 0205 |  |
| `amd-ryzen-5-4500` | 2603 |  |
| `amd-ryzen-5-5500` | 2603 |  |
| `amd-ryzen-5-5600g` | 2403 |  |
| `amd-ryzen-5-5600gt` | 3402 |  |
| `amd-ryzen-5-5600x3d` | 3002 |  |
| `amd-ryzen-7-5700` | 2603 |  |
| `amd-ryzen-7-5700g` | 2403 |  |
| `amd-ryzen-7-5700x3d` | 3402 |  |
| `amd-ryzen-7-5800x` | 1202 |  |
| `amd-ryzen-9-5950x` | 1202 |  |

Notes: Spec page: "ECC Memory (ECC mode) support varies by CPU" (ECC recorded as unknown). PCIe 4.0 x16 applies to Ryzen 5000/3000 processors; 3.0 with Ryzen 4000 G-Series. CPU support list re-read on 2026-12-24; other values as verified on 2026-12-21.

#### ASUS PRIME A620M-A (`asus-prime-a620m-a`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-06-21 (6-month window). CPU support list checked 2026-12-21; re-check by 2027-06-21.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME A620M-A tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-a620m-a/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, eccSupport, cpuPowerConnectors, primaryPcieSlot, biosFlashback |
| [PRIME A620M-A user guide (E21802)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM5/PRIME_A620M-A/E21802_PRIME_A620M-A_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-21 | secondaryCpuPower |
| [ASUS PRIME A620M-A CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-a620m-a/helpdesk_cpu/?model2Name=PRIME-A620M-A) | cpu-support-list | ASUS | 2026-12-21 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-7600` | 0602 |  |
| `amd-ryzen-5-8600g` | 1807 |  |
| `amd-ryzen-7-7800x3d` | 0404 |  |
| `amd-ryzen-7-9700x` | 2613 |  |
| `amd-ryzen-7-9800x3d` | 2613 | ASUS lists this processor 2 times; every row gives 2613. |

Notes: Maximum memory: the current spec page states 192 GB; the user guide (E21802) states 128 GB. Both values are recorded (catalog 0.1.3): totals above 128 GB return Needs Verification while the two documents disagree. Spec page: "ECC and Non-ECC, Un-buffered Memory". Manual: "Ensure to connect the 8-pin power plug." PCIe 4.0 x16 mode applies to Ryzen 9000/7000; x8/x4 with Ryzen 8000.

#### ASUS TUF GAMING B650-PLUS WIFI (`asus-tuf-gaming-b650-plus-wifi`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-06-21 (6-month window). CPU support list checked 2026-12-21; re-check by 2027-06-21.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS TUF GAMING B650-PLUS WIFI tech specs](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b650-plus-wifi/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, eccSupport, cpuPowerConnectors, primaryPcieSlot, biosFlashback |
| [TUF GAMING B650-PLUS WIFI user guide (E21902)](https://dlcdnets.asus.com/pub/ASUS/mb/Socket%20AM5/TUF%20GAMING%20B650-PLUS%20WIFI/E21902_TUF_GAMING_B650-PLUS_WIFI_UM_V3_WEB.pdf) | manual-pdf | ASUS | 2026-12-21 | secondaryCpuPower |
| [ASUS TUF GAMING B650-PLUS WIFI CPU support list](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b650-plus-wifi/helpdesk_cpu/?model2Name=TUF-GAMING-B650-PLUS-WIFI) | cpu-support-list | ASUS | 2026-12-21 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-7600` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-5-8600g` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-7800x3d` | 1409 |  |
| `amd-ryzen-7-9700x` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-9800x3d` | unknown | ASUS lists this processor 2 times with different "Validated since BIOS" values ("all" and 2613). The rows can't be reconciled from the page, so the minimum version is recorded as unknown and no conclusive BIOS result is given. |

Notes: Manual: "Ensure to connect the 8-pin power plug, or connect both the 8-pin and 4-pin power plugs." (the 4-pin connector is optional). Maximum memory: spec page 256 GB, user guide 128 GB. Both values are recorded (catalog 0.1.3): totals above 128 GB return Needs Verification while the two documents disagree. The primary slot is listed as "PCIe 4.0/3.0 x16" for Ryzen 9000/7000; with Ryzen 8000 it runs x8/x4.

#### ASUS ROG STRIX B650E-I GAMING WIFI (`asus-rog-strix-b650e-i-gaming-wifi`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-06-21 (6-month window). CPU support list checked 2026-12-21; re-check by 2027-06-21.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS ROG STRIX B650E-I GAMING WIFI tech specs](https://rog.asus.com/motherboards/rog-strix/rog-strix-b650e-i-gaming-wifi-model/spec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, eccSupport, cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot, biosFlashback |
| [ASUS ROG STRIX B650E-I GAMING WIFI CPU support list](https://www.asus.com/supportonly/rog%20strix%20b650e-i%20gaming%20wifi/helpdesk_cpu/) | cpu-support-list | ASUS | 2026-12-21 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-7600` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-5-8600g` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-7800x3d` | 1409 |  |
| `amd-ryzen-7-9700x` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-9800x3d` | unknown | ASUS lists this processor 2 times with different "Validated since BIOS" values ("all" and 2611). The rows can't be reconciled from the page, so the minimum version is recorded as unknown and no conclusive BIOS result is given. |

Notes: The ROG spec page lists the chipset as "AMD B650" (the product name says B650E). PCIe 5.0 x16 applies to Ryzen 9000/7000.

#### ASUS TUF GAMING B850-PLUS WIFI (`asus-tuf-gaming-b850-plus-wifi`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-06-21 (6-month window). CPU support list checked 2026-12-21; re-check by 2027-06-21.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS TUF GAMING B850-PLUS WIFI tech specs](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b850-plus-wifi/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, eccSupport, cpuPowerConnectors, primaryPcieSlot, biosFlashback |
| [TUF GAMING B850-PLUS WIFI user guide (E25809)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM5/TUF_GAMING_B850-PLUS_WIFI/E25809_TUF_GAMING_B850-PLUS_WIFI_UM_V2_WEB.pdf) | manual-pdf | ASUS | 2026-12-21 | secondaryCpuPower |
| [ASUS TUF GAMING B850-PLUS WIFI CPU support list](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b850-plus-wifi/helpdesk_cpu/?model2Name=TUF-GAMING-B850-PLUS-WIFI) | cpu-support-list | ASUS | 2026-12-21 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-7600` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-5-8600g` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-7800x3d` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-9700x` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-9800x3d` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |

Notes: Manual: "CAUTION! Ensure to connect the 8-pin power plug, or connect both the 8-pin power plugs." (the second connector is optional).

#### ASUS PRIME X870-P WIFI (`asus-prime-x870-p-wifi`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-06-21 (6-month window). CPU support list checked 2026-12-21; re-check by 2027-06-21.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME X870-P WIFI tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-x870-p-wifi/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, eccSupport, cpuPowerConnectors, primaryPcieSlot, biosFlashback |
| [PRIME X870-P WIFI user guide (E25813)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM5/PRIME_X870-P_WIFI/E25813_PRIME_X870-P_WIFI_EM_V2_WEB.pdf) | manual-pdf | ASUS | 2026-12-21 | secondaryCpuPower |
| [ASUS PRIME X870-P WIFI CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-x870-p-wifi/helpdesk_cpu/?model2Name=PRIME-X870-P-WIFI) | cpu-support-list | ASUS | 2026-12-21 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-7600` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-5-8600g` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-7800x3d` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-9700x` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. |
| `amd-ryzen-7-9800x3d` | unknown | ASUS shows "all" in the "Validated since BIOS" column for this processor. ASUS does not define "all", and on some boards uses it for processors released after the board launched, so it is not treated as the initial BIOS: the minimum version is unknown. ASUS lists this processor 2 times; every row gives "all". |

Notes: Manual: "CAUTION! Ensure to connect the 8-pin power plug, or connect both the 8-pin power plugs." (the second connector is optional).

#### ASUS PRIME A520M-K (`asus-prime-a520m-k`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME A520M-K tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-a520m-k/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot |
| [PRIME A520M-K user guide (E16800)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/PRIME_A520M-K/E16800_PRIME_A520M-K_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS PRIME A520M-K CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-a520m-k/helpdesk_cpu/?model2Name=PRIME-A520M-K) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1004 |  |
| `amd-ryzen-7-5800x3d` | 2423 |  |
| `amd-ryzen-9-5900x` | 1004 |  |
| `amd-ryzen-5-3600` | 0403 |  |
| `amd-ryzen-5-5600` | 2423 |  |
| `amd-ryzen-7-5700x` | 2423 |  |
| `amd-ryzen-3-3100` | 0305 |  |
| `amd-ryzen-3-3300x` | 0305 |  |
| `amd-ryzen-3-3200g` | 2803 |  |
| `amd-ryzen-5-3400g` | 2803 |  |
| `amd-ryzen-5-3600x` | 0403 |  |
| `amd-ryzen-7-3700x` | 0403 |  |
| `amd-ryzen-7-3800x` | 0403 |  |
| `amd-ryzen-9-3900x` | 0403 |  |
| `amd-ryzen-9-3950x` | 0403 |  |
| `amd-ryzen-5-4500` | 2423 |  |
| `amd-ryzen-5-5500` | 2423 |  |
| `amd-ryzen-5-5600g` | 1401 |  |
| `amd-ryzen-5-5600gt` | 2803 |  |
| `amd-ryzen-5-5600x3d` | 2803 |  |
| `amd-ryzen-7-5700` | 2423 |  |
| `amd-ryzen-7-5700g` | 1401 |  |
| `amd-ryzen-7-5700x3d` | 2803 |  |
| `amd-ryzen-7-5800x` | 1004 |  |
| `amd-ryzen-9-5950x` | 1004 |  |

Notes: Spec page: "*ECC memory(ECC mode) support varies by CPU." (ECC recorded as unknown). Manual: "Ensure to connect the 8-pin power plug." The spec page and manual don't mention BIOS FlashBack, so it is unknown.

#### ASUS PRIME B450-PLUS (`asus-prime-b450-plus`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME B450-PLUS tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-b450-plus/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor |
| [PRIME B450-PLUS user guide (E14214)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/PRIME_B450-PLUS/E14214_PRIME_B450-PLUS_UM_WEB_060418.pdf) | manual-pdf | ASUS | 2026-12-24 | memoryType, memoryModuleType, memorySlots, cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot |
| [ASUS PRIME B450-PLUS CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-b450-plus/helpdesk_cpu/?model2Name=PRIME-B450-PLUS) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |
| [ASUS PRIME B450-PLUS tech specs (ASUS US site)](https://www.asus.com/us/motherboards-components/motherboards/prime/prime-b450-plus/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | maxMemoryGB |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 2409 |  |
| `amd-ryzen-7-5800x3d` | 3211 |  |
| `amd-ryzen-9-5900x` | 2409 |  |
| `amd-ryzen-5-3600` | 1201 |  |
| `amd-ryzen-5-5600` | 3211 |  |
| `amd-ryzen-7-5700x` | 3211 |  |
| `amd-ryzen-5-2600` | 0318 |  |
| `amd-ryzen-5-2600x` | 0318 |  |
| `amd-ryzen-7-2700` | 0318 |  |
| `amd-ryzen-7-2700x` | 0318 |  |
| `amd-ryzen-3-2200g` | 0318 |  |
| `amd-ryzen-5-2400g` | 0318 |  |
| `amd-ryzen-3-3100` | 1607 |  |
| `amd-ryzen-3-3300x` | 1607 |  |
| `amd-ryzen-3-3200g` | 1201 |  |
| `amd-ryzen-5-3400g` | 1201 |  |
| `amd-ryzen-5-3600x` | 1201 |  |
| `amd-ryzen-7-3700x` | 1201 |  |
| `amd-ryzen-7-3800x` | 1201 |  |
| `amd-ryzen-9-3900x` | 1201 |  |
| `amd-ryzen-9-3950x` | 1201 |  |
| `amd-ryzen-5-4500` | 3211 |  |
| `amd-ryzen-5-5500` | 3211 |  |
| `amd-ryzen-5-5600g` | 2409 |  |
| `amd-ryzen-5-5600gt` | 3802 |  |
| `amd-ryzen-5-5600x3d` | 3802 |  |
| `amd-ryzen-7-5700` | 3211 |  |
| `amd-ryzen-7-5700g` | 2409 |  |
| `amd-ryzen-7-5700x3d` | 3802 |  |
| `amd-ryzen-7-5800x` | 2409 |  |
| `amd-ryzen-9-5950x` | 2409 |  |

Notes: ASUS's current global tech-spec page for this board lists only CPU, chipset, storage, OS and form factor; memory, power and slot values are from the 2018 user guide (E14214), which predates Ryzen 3000/5000 support (the CPU support list adds them). Maximum memory: the current ASUS US spec page states "4 x DIMM, Max. 128GB"; the 2018 user guide (E14214) states 64 GB. Both values are recorded: totals above 64 GB return Needs Verification while the two documents disagree. Manual: "** ECC memory(ECC mode) support varies by CPU." (ECC recorded as unknown). Manual: "DO NOT forget to connect the 8-pin EATX +12V power plug." The manual doesn't mention BIOS FlashBack, so it is unknown.

#### ASUS PRIME B550-PLUS (`asus-prime-b550-plus`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME B550-PLUS tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-b550-plus/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot |
| [PRIME B550-PLUS user guide (E16536)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/PRIME_B550-PLUS/E16536_PRIME_B550-PLUS_UM_WEB_051420.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS PRIME B550-PLUS CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-b550-plus/helpdesk_cpu/?model2Name=PRIME-B550-PLUS) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1004 |  |
| `amd-ryzen-7-5800x3d` | 2423 |  |
| `amd-ryzen-9-5900x` | 1004 |  |
| `amd-ryzen-5-3600` | 0320 |  |
| `amd-ryzen-5-5600` | 2423 |  |
| `amd-ryzen-7-5700x` | 2423 |  |
| `amd-ryzen-3-3100` | 0320 |  |
| `amd-ryzen-3-3300x` | 0320 |  |
| `amd-ryzen-5-3400g` | 1804 |  |
| `amd-ryzen-5-3600x` | 0320 |  |
| `amd-ryzen-7-3700x` | 0320 |  |
| `amd-ryzen-7-3800x` | 0320 |  |
| `amd-ryzen-9-3900x` | 0320 |  |
| `amd-ryzen-9-3950x` | 0320 |  |
| `amd-ryzen-5-4500` | 2423 |  |
| `amd-ryzen-5-5500` | 2423 |  |
| `amd-ryzen-5-5600g` | 1401 |  |
| `amd-ryzen-5-5600gt` | 2803 |  |
| `amd-ryzen-5-5600x3d` | 2803 |  |
| `amd-ryzen-7-5700` | 2423 |  |
| `amd-ryzen-7-5700g` | 1401 |  |
| `amd-ryzen-7-5700x3d` | 2803 |  |
| `amd-ryzen-7-5800x` | 1004 |  |
| `amd-ryzen-9-5950x` | 1004 |  |

Notes: Spec page lists "ECC and non-ECC, Un-buffered Memory"; the manual says "*ECC Memory (ECC mode) support varies by CPU." (ECC recorded as unknown). PCIe 4.0 x16 applies to Ryzen 5000/3000 processors; 3.0 x16 with Ryzen 4000 G-Series. Manual: "Ensure to connect the 8-pin power plug." The spec page and manual don't mention BIOS FlashBack, so it is unknown.

#### ASUS PRIME B550M-A (`asus-prime-b550m-a`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME B550M-A tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-b550m-a/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot |
| [PRIME B550M-A user guide (E16550)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/PRIME_B550M-A/E16550_PRIME_B550M-A_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS PRIME B550M-A CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-b550m-a/helpdesk_cpu/?model2Name=PRIME-B550M-A) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1212 |  |
| `amd-ryzen-7-5800x3d` | 2423 |  |
| `amd-ryzen-9-5900x` | 1212 |  |
| `amd-ryzen-5-3600` | 0307 |  |
| `amd-ryzen-5-5600` | 2423 |  |
| `amd-ryzen-7-5700x` | 2423 |  |
| `amd-ryzen-3-3100` | 0307 |  |
| `amd-ryzen-3-3300x` | 0307 |  |
| `amd-ryzen-5-3400g` | 3636 |  |
| `amd-ryzen-5-3600x` | 0307 |  |
| `amd-ryzen-7-3700x` | 0307 |  |
| `amd-ryzen-7-3800x` | 0307 |  |
| `amd-ryzen-9-3900x` | 0307 |  |
| `amd-ryzen-9-3950x` | 0307 |  |
| `amd-ryzen-5-4500` | 2423 |  |
| `amd-ryzen-5-5500` | 2423 |  |
| `amd-ryzen-5-5600g` | 1401 |  |
| `amd-ryzen-5-5600gt` | 2803 |  |
| `amd-ryzen-5-5600x3d` | 2803 |  |
| `amd-ryzen-7-5700` | 2423 |  |
| `amd-ryzen-7-5700g` | 1401 |  |
| `amd-ryzen-7-5700x3d` | 2803 |  |
| `amd-ryzen-7-5800x` | 1212 |  |
| `amd-ryzen-9-5950x` | 1212 |  |

Notes: This entry is the PRIME B550M-A, not the PRIME B550M-A (WI-FI) or other variants. Spec page: "ECC Memory (ECC mode) support varies by CPU." (ECC recorded as unknown). PCIe 4.0 x16 applies to Ryzen 5000/3000 processors; 3.0 x16 with Ryzen 5000 G/4000 G-Series. Manual: "Ensure to connect the 8-pin power plug." The spec page and manual don't mention BIOS FlashBack, so it is unknown.

#### ASUS PRIME X570-P (`asus-prime-x570-p`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS PRIME X570-P tech specs](https://www.asus.com/motherboards-components/motherboards/prime/prime-x570-p/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot |
| [PRIME X570-P user guide (E17441)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/PRIME_X570-P/E17441_PRIME_X570-P_UM_v3_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS PRIME X570-P CPU support list](https://www.asus.com/motherboards-components/motherboards/prime/prime-x570-p/helpdesk_cpu/?model2Name=PRIME-X570-P) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 2606 |  |
| `amd-ryzen-7-5800x3d` | 4021 |  |
| `amd-ryzen-9-5900x` | 2606 |  |
| `amd-ryzen-5-3600` | 0704 |  |
| `amd-ryzen-5-5600` | 4021 |  |
| `amd-ryzen-7-5700x` | 4021 |  |
| `amd-ryzen-5-2600` | 0704 |  |
| `amd-ryzen-5-2600x` | 0704 |  |
| `amd-ryzen-7-2700` | 0704 |  |
| `amd-ryzen-7-2700x` | 0704 |  |
| `amd-ryzen-3-2200g` | 1404 |  |
| `amd-ryzen-5-2400g` | 1404 |  |
| `amd-ryzen-3-3100` | 0602 |  |
| `amd-ryzen-3-3300x` | 0602 |  |
| `amd-ryzen-3-3200g` | 0704 |  |
| `amd-ryzen-5-3400g` | 0704 |  |
| `amd-ryzen-5-3600x` | 0704 |  |
| `amd-ryzen-7-3700x` | 0706 |  |
| `amd-ryzen-7-3800x` | 0706 |  |
| `amd-ryzen-9-3900x` | 0602 |  |
| `amd-ryzen-9-3950x` | 0602 |  |
| `amd-ryzen-5-4500` | 4021 |  |
| `amd-ryzen-5-5500` | 4021 |  |
| `amd-ryzen-5-5600g` | 3001 |  |
| `amd-ryzen-5-5600gt` | 4403 |  |
| `amd-ryzen-5-5600x3d` | 4403 |  |
| `amd-ryzen-7-5700` | 4021 |  |
| `amd-ryzen-7-5700g` | 3001 |  |
| `amd-ryzen-7-5700x3d` | 4403 |  |
| `amd-ryzen-7-5800x` | 2606 |  |
| `amd-ryzen-9-5950x` | 2606 |  |

Notes: Spec page: "ECC Memory (ECC mode) support varies by CPU." (ECC recorded as unknown) and "* The maximum memory capacity supported vary depending on the CPU you installed." PCIe 4.0 x16 applies to Ryzen 5000/3000 processors; other processors run the slot at PCIe 3.0. Manual: "Ensure to connect the 8-pin power plug, or both the 8-pin and 4-pin power plugs." (the 4-pin connector is optional). The spec page and manual don't mention BIOS FlashBack, so it is unknown.

#### ASUS ROG STRIX B450-F GAMING (`asus-rog-strix-b450-f-gaming`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS ROG STRIX B450-F GAMING tech specs](https://rog.asus.com/motherboards/rog-strix/rog-strix-b450-f-gaming-model/spec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, eccSupport |
| [ROG STRIX B450-F GAMING user guide (E14401)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/ROG_STRIX_B450_F_GAMING/E14401_ROG_STRIX_B450-F_GAMING_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot |
| [ASUS ROG STRIX B450-F GAMING CPU support list](https://www.asus.com/supportonly/rog%20strix%20b450-f%20gaming/helpdesk_cpu/) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 4007 |  |
| `amd-ryzen-7-5800x3d` | 4801 |  |
| `amd-ryzen-9-5900x` | 4007 |  |
| `amd-ryzen-5-3600` | 2301 |  |
| `amd-ryzen-5-5600` | 4801 |  |
| `amd-ryzen-7-5700x` | 4801 |  |
| `amd-ryzen-5-2600` | 0207 |  |
| `amd-ryzen-5-2600x` | 0207 |  |
| `amd-ryzen-7-2700` | 0207 |  |
| `amd-ryzen-7-2700x` | 0207 |  |
| `amd-ryzen-3-2200g` | 0207 |  |
| `amd-ryzen-5-2400g` | 0207 |  |
| `amd-ryzen-3-3100` | 3003 |  |
| `amd-ryzen-3-3300x` | 3003 |  |
| `amd-ryzen-3-3200g` | 2605 |  |
| `amd-ryzen-5-3400g` | 2605 |  |
| `amd-ryzen-5-3600x` | 2301 |  |
| `amd-ryzen-7-3700x` | 2301 |  |
| `amd-ryzen-7-3800x` | 2301 |  |
| `amd-ryzen-9-3900x` | 2301 |  |
| `amd-ryzen-9-3950x` | 2704 |  |
| `amd-ryzen-5-4500` | 4801 |  |
| `amd-ryzen-5-5500` | 4801 |  |
| `amd-ryzen-5-5600g` | 4402 |  |
| `amd-ryzen-5-5600gt` | 5302 |  |
| `amd-ryzen-5-5600x3d` | 5102 |  |
| `amd-ryzen-7-5700` | 4801 |  |
| `amd-ryzen-7-5700g` | 4402 |  |
| `amd-ryzen-7-5700x3d` | 5302 |  |
| `amd-ryzen-7-5800x` | 4007 |  |
| `amd-ryzen-9-5950x` | 4007 |  |

Notes: Maximum memory: the current spec page states 128 GB; the 2018 user guide (E14401) states 64 GB. Both values are recorded: totals above 64 GB return Needs Verification while the two documents disagree. Spec page and manual: non-ECC memory only ("Non-ECC, Un-buffered Memory"). Manual: "Ensure to connect the 8-pin power plug." The spec page and manual don't mention BIOS FlashBack, so it is unknown.

#### ASUS ROG STRIX B550-F GAMING (`asus-rog-strix-b550-f-gaming`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS ROG STRIX B550-F GAMING tech specs](https://rog.asus.com/motherboards/rog-strix/rog-strix-b550-f-gaming-model/spec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, formFactor, memoryModuleType, memorySlots, maxMemoryGB, cpuPowerConnectors, primaryPcieSlot, biosFlashback |
| [ROG STRIX B550-F GAMING user guide (E16609)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/ROG_STRIX_B550-F_GAMING/E16609_ROG_STRIX_B550-F_GAMING_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | chipset, memoryType, secondaryCpuPower |
| [ASUS ROG STRIX B550-F GAMING CPU support list](https://www.asus.com/supportonly/rog%20strix%20b550-f%20gaming/helpdesk_cpu/) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1004 |  |
| `amd-ryzen-7-5800x3d` | 2423 |  |
| `amd-ryzen-9-5900x` | 1004 |  |
| `amd-ryzen-5-3600` | 0315 |  |
| `amd-ryzen-5-5600` | 2423 |  |
| `amd-ryzen-7-5700x` | 2423 |  |
| `amd-ryzen-3-3100` | 0315 |  |
| `amd-ryzen-3-3300x` | 0315 |  |
| `amd-ryzen-5-3600x` | 0315 |  |
| `amd-ryzen-7-3700x` | 0315 |  |
| `amd-ryzen-7-3800x` | 0315 |  |
| `amd-ryzen-9-3900x` | 0315 |  |
| `amd-ryzen-9-3950x` | 0315 |  |
| `amd-ryzen-5-4500` | 2423 |  |
| `amd-ryzen-5-5500` | 2423 |  |
| `amd-ryzen-5-5600g` | 1401 |  |
| `amd-ryzen-5-5600gt` | 2803 |  |
| `amd-ryzen-5-5600x3d` | 2803 |  |
| `amd-ryzen-7-5700` | 2423 |  |
| `amd-ryzen-7-5700g` | 1401 |  |
| `amd-ryzen-7-5700x3d` | 2803 |  |
| `amd-ryzen-7-5800x` | 1004 |  |
| `amd-ryzen-9-5950x` | 1004 |  |

Notes: This entry is the ROG STRIX B550-F GAMING, not the ROG STRIX B550-F GAMING (WI-FI) or WIFI II, which have their own CPU support lists. Spec page: "*ECC memory(ECC mode) support varies by CPU." (ECC recorded as unknown). The spec page does not repeat the chipset or memory type in its memory section; both are from the user guide. Manual: "Ensure to connect the 8-pin power plug, or connect both the 8-pin and 4-pin power plugs." (the 4-pin connector is optional). The manual also says to connect both "when running CrossFireX mode", and an installation figure caption reads "Ensure to connect the 8-pin or 4-pin power plug." PCIe 4.0 x16 applies to Ryzen 5000 and 3000 Series and 5000/4000 G-Series processors as listed on the spec page.

#### ASUS ROG STRIX X470-F GAMING (`asus-rog-strix-x470-f-gaming`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS ROG STRIX X470-F GAMING tech specs](https://rog.asus.com/motherboards/rog-strix/rog-strix-x470-f-gaming-model/spec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot |
| [ROG STRIX X470-F GAMING user guide (E14093)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/ROG_STRIX-X470-F-GAMING/E14093_ROG_STRIX_X470-F_GAMING_UM_V2_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS ROG STRIX X470-F GAMING CPU support list](https://www.asus.com/supportonly/rog%20strix%20x470-f%20gaming/helpdesk_cpu/) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 5809 |  |
| `amd-ryzen-7-5800x3d` | 5861 |  |
| `amd-ryzen-9-5900x` | 5809 |  |
| `amd-ryzen-5-3600` | 4804 |  |
| `amd-ryzen-5-5600` | 5861 |  |
| `amd-ryzen-7-5700x` | 5861 |  |
| `amd-ryzen-5-2600` | 0225 |  |
| `amd-ryzen-5-2600x` | 0225 |  |
| `amd-ryzen-7-2700` | 0225 |  |
| `amd-ryzen-7-2700x` | 0225 |  |
| `amd-ryzen-3-2200g` | 0220 |  |
| `amd-ryzen-5-2400g` | 0220 |  |
| `amd-ryzen-3-3100` | 5007 |  |
| `amd-ryzen-3-3300x` | 5007 |  |
| `amd-ryzen-3-3200g` | 4804 |  |
| `amd-ryzen-5-3400g` | 4804 |  |
| `amd-ryzen-5-3600x` | 4804 |  |
| `amd-ryzen-7-3700x` | 4804 |  |
| `amd-ryzen-7-3800x` | 4804 |  |
| `amd-ryzen-9-3900x` | 4804 |  |
| `amd-ryzen-9-3950x` | 4804 |  |
| `amd-ryzen-5-4500` | 5861 |  |
| `amd-ryzen-5-5500` | 5861 |  |
| `amd-ryzen-5-5600g` | 5809 |  |
| `amd-ryzen-5-5600gt` | 6042 |  |
| `amd-ryzen-5-5600x3d` | 6042 |  |
| `amd-ryzen-7-5700` | 5861 |  |
| `amd-ryzen-7-5700g` | 5809 |  |
| `amd-ryzen-7-5700x3d` | 6042 |  |
| `amd-ryzen-7-5800x` | 5809 |  |
| `amd-ryzen-9-5950x` | 5809 |  |

Notes: Spec page and user guide (E14093) both give 64 GB maximum memory. Neither document states ECC support, so it is unknown. Manual: "Ensure to connect the 8-pin power plug." The spec page and manual don't mention BIOS FlashBack, so it is unknown.

#### ASUS TUF B450-PLUS GAMING (`asus-tuf-b450-plus-gaming`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS TUF B450-PLUS GAMING tech specs](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-b450-plus-gaming/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor |
| [TUF B450-PLUS GAMING user guide (E14220)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/TUF_B450M-PLUS_GAMING/E14220_TUF_B450-PLUS_GAMING_UM_WEB_060418.pdf) | manual-pdf | ASUS | 2026-12-24 | memoryType, memoryModuleType, memorySlots, cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot |
| [ASUS TUF B450-PLUS GAMING CPU support list](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-b450-plus-gaming/helpdesk_cpu/?model2Name=TUF-B450-PLUS-GAMING) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |
| [ASUS TUF B450-PLUS GAMING tech specs (ASUS US site)](https://www.asus.com/us/motherboards-components/motherboards/tuf-gaming/tuf-b450-plus-gaming/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | maxMemoryGB |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 2409 |  |
| `amd-ryzen-7-5800x3d` | 3211 |  |
| `amd-ryzen-9-5900x` | 2409 |  |
| `amd-ryzen-5-3600` | 1201 |  |
| `amd-ryzen-5-5600` | 3211 |  |
| `amd-ryzen-7-5700x` | 3211 |  |
| `amd-ryzen-5-2600` | 0221 |  |
| `amd-ryzen-5-2600x` | 0221 |  |
| `amd-ryzen-7-2700` | 0221 |  |
| `amd-ryzen-7-2700x` | 0221 |  |
| `amd-ryzen-3-2200g` | 0221 |  |
| `amd-ryzen-5-2400g` | 0221 |  |
| `amd-ryzen-3-3100` | 1607 |  |
| `amd-ryzen-3-3300x` | 1607 |  |
| `amd-ryzen-3-3200g` | 1201 |  |
| `amd-ryzen-5-3400g` | 1201 |  |
| `amd-ryzen-5-3600x` | 1201 |  |
| `amd-ryzen-7-3700x` | 1201 |  |
| `amd-ryzen-7-3800x` | 1201 |  |
| `amd-ryzen-9-3900x` | 1201 |  |
| `amd-ryzen-9-3950x` | 1201 |  |
| `amd-ryzen-5-4500` | 3211 |  |
| `amd-ryzen-5-5500` | 3211 |  |
| `amd-ryzen-5-5600g` | 2409 |  |
| `amd-ryzen-5-5600gt` | 3802 |  |
| `amd-ryzen-5-5600x3d` | 3802 |  |
| `amd-ryzen-7-5700` | 3211 |  |
| `amd-ryzen-7-5700g` | 2409 |  |
| `amd-ryzen-7-5700x3d` | 3802 |  |
| `amd-ryzen-7-5800x` | 2409 |  |
| `amd-ryzen-9-5950x` | 2409 |  |

Notes: ASUS's current global tech-spec page for this board lists only CPU, chipset, storage, OS and form factor; memory, power and slot values are from the 2018 user guide (E14220), which predates Ryzen 3000/5000 support (the CPU support list adds them). Maximum memory: the current ASUS US spec page states "4 x DIMM, Max. 128GB"; the 2018 user guide (E14220) states 64 GB. Both values are recorded: totals above 64 GB return Needs Verification while the two documents disagree. ASUS serves this board's user guide from a folder named TUF_B450M-PLUS_GAMING; the document itself is the TUF B450-PLUS GAMING guide. Manual: "** ECC memory(ECC mode) support varies by CPU." (ECC recorded as unknown). Manual: "DO NOT forget to connect the 8-pin EATX +12V power plug." The manual doesn't mention BIOS FlashBack, so it is unknown.

#### ASUS TUF GAMING B550M-PLUS (`asus-tuf-gaming-b550m-plus`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS TUF GAMING B550M-PLUS tech specs](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b550m-plus/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor, memoryType, memoryModuleType, memorySlots, maxMemoryGB, primaryPcieSlot, biosFlashback |
| [TUF GAMING B550M-PLUS user guide (E17265)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/TUF_GAMING_B550M-PLUS/E17265_TUF_GAMING_B550M-PLUS_UM_v2_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | cpuPowerConnectors, secondaryCpuPower |
| [ASUS TUF GAMING B550M-PLUS CPU support list](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-b550m-plus/helpdesk_cpu/?model2Name=TUF-GAMING-B550M-PLUS) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 1004 |  |
| `amd-ryzen-7-5800x3d` | 2423 |  |
| `amd-ryzen-9-5900x` | 1004 |  |
| `amd-ryzen-5-3600` | 0318 |  |
| `amd-ryzen-5-5600` | 2423 |  |
| `amd-ryzen-7-5700x` | 2423 |  |
| `amd-ryzen-3-3100` | 0318 |  |
| `amd-ryzen-3-3300x` | 0318 |  |
| `amd-ryzen-3-3200g` | unknown | ASUS shows "ALL" in the BIOS column for this processor; the minimum version is unknown. |
| `amd-ryzen-5-3400g` | unknown | ASUS shows "ALL" in the BIOS column for this processor; the minimum version is unknown. |
| `amd-ryzen-5-3600x` | 0318 |  |
| `amd-ryzen-7-3700x` | 0318 |  |
| `amd-ryzen-7-3800x` | 0318 |  |
| `amd-ryzen-9-3900x` | 0318 |  |
| `amd-ryzen-9-3950x` | 0318 |  |
| `amd-ryzen-5-4500` | 2423 |  |
| `amd-ryzen-5-5500` | 2423 |  |
| `amd-ryzen-5-5600g` | 1401 |  |
| `amd-ryzen-5-5600gt` | 2803 |  |
| `amd-ryzen-5-5600x3d` | 2803 |  |
| `amd-ryzen-7-5700` | 2423 |  |
| `amd-ryzen-7-5700g` | 1401 |  |
| `amd-ryzen-7-5700x3d` | 2803 |  |
| `amd-ryzen-7-5800x` | 1004 |  |
| `amd-ryzen-9-5950x` | 1004 |  |

Notes: This entry is the TUF GAMING B550M-PLUS, not the TUF GAMING B550M-PLUS (WI-FI) or WIFI II. Spec page: "ECC Memory (ECC mode) support varies by CPU." (ECC recorded as unknown). PCIe 4.0 x16 applies to Ryzen 5000/3000 processors; 3.0 x16 with Ryzen 5000 G/4000 G-Series. Manual: "Ensure to connect the 8-pin power plug."

#### ASUS TUF GAMING X570-PLUS (`asus-tuf-gaming-x570-plus`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-06-24 (6-month window). CPU support list checked 2026-12-24; re-check by 2027-06-24.

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [ASUS TUF GAMING X570-PLUS tech specs](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-x570-plus/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | socket, chipset, formFactor |
| [TUF GAMING X570-PLUS user guide (E15235)](https://dlcdnets.asus.com/pub/ASUS/mb/SocketAM4/TUF_GAMING_X570-PLUS/E15235_TUF_GAMING_X570-PLUS_UM_WEB.pdf) | manual-pdf | ASUS | 2026-12-24 | memoryType, memoryModuleType, memorySlots, maxMemoryGB, cpuPowerConnectors, secondaryCpuPower, primaryPcieSlot |
| [ASUS TUF GAMING X570-PLUS CPU support list](https://www.asus.com/motherboards-components/motherboards/tuf-gaming/tuf-gaming-x570-plus/helpdesk_cpu/?model2Name=TUF-GAMING-X570-PLUS) | cpu-support-list | ASUS | 2026-12-24 | biosVendorScheme, cpuSupport |

Unknown: `maxMemoryPerSlotGB`, `eccSupport`, `biosFlashback`, `biosBoardCode`, `stillReceivingBiosUpdates`.

| Processor | Minimum BIOS | Note |
|---|---|---|
| `amd-ryzen-5-5600x` | 2607 |  |
| `amd-ryzen-7-5800x3d` | 4021 |  |
| `amd-ryzen-9-5900x` | 2607 |  |
| `amd-ryzen-5-3600` | 0704 |  |
| `amd-ryzen-5-5600` | 4021 |  |
| `amd-ryzen-7-5700x` | 4021 |  |
| `amd-ryzen-5-2600` | 0704 |  |
| `amd-ryzen-5-2600x` | 0704 |  |
| `amd-ryzen-7-2700` | 0704 |  |
| `amd-ryzen-7-2700x` | 0704 |  |
| `amd-ryzen-3-2200g` | 1404 |  |
| `amd-ryzen-5-2400g` | 1404 |  |
| `amd-ryzen-3-3100` | 0602 |  |
| `amd-ryzen-3-3300x` | 0602 |  |
| `amd-ryzen-3-3200g` | 0704 |  |
| `amd-ryzen-5-3400g` | 0704 |  |
| `amd-ryzen-5-3600x` | 0704 |  |
| `amd-ryzen-7-3700x` | 0704 |  |
| `amd-ryzen-7-3800x` | 0704 |  |
| `amd-ryzen-9-3900x` | 0602 |  |
| `amd-ryzen-9-3950x` | 0602 |  |
| `amd-ryzen-5-4500` | 4021 |  |
| `amd-ryzen-5-5500` | 4021 |  |
| `amd-ryzen-5-5600g` | 3001 |  |
| `amd-ryzen-5-5600gt` | 4403 |  |
| `amd-ryzen-5-5600x3d` | 4403 |  |
| `amd-ryzen-7-5700` | 4021 |  |
| `amd-ryzen-7-5700g` | 3001 |  |
| `amd-ryzen-7-5700x3d` | 4403 |  |
| `amd-ryzen-7-5800x` | 2607 |  |
| `amd-ryzen-9-5950x` | 2607 |  |

Notes: This entry is the TUF GAMING X570-PLUS, not the TUF GAMING X570-PLUS (WI-FI). ASUS's current tech-spec page lists only CPU, chipset, storage, OS and form factor; the other values are from the 2019 user guide (E15235), which predates Ryzen 5000 support (the CPU support list adds it). Manual: "ECC Memory (ECC mode) support varies by CPU." (ECC recorded as unknown). The primary slot is listed as "PCIe 4.0/3.0 x16" for 3rd Gen Ryzen; 2nd Gen Ryzen runs it at PCIe 3.0 x16. Manual: "Ensure to connect the 8-pin power plug, or both the 8-pin and 4-pin power plugs." (the 4-pin connector is optional). The manual doesn't mention BIOS FlashBack, so it is unknown.

### Graphics cards

#### Sapphire PULSE AMD Radeon RX 9070 XT 16GB (`sapphire-pulse-rx-9070-xt`)

Part numbers: `11348-03-20G`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 9070 XT specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-9070-xt-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-21 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Dimensions as published: "320(L)X 120.25(W)X 61.6 (H)mm". Form factor: "3 slot, ATX". Sapphire does not define its "W" and "H" axes (a 2026-12-21 re-check found no definition or diagram text on the page), so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Accessories bundled: L-Shape Support Bracket (no power adapter). Board power is "Typical Board Power". Fan count not stated.

#### Sapphire PURE AMD Radeon RX 9070 XT OC 16GB (`sapphire-pure-rx-9070-xt-oc`)

Part numbers: `11348-02-20G`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PURE AMD Radeon RX 9070 XT OC specifications](https://www.sapphiretech.com/en/consumer/pure-radeon-rx-9070-xt-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-21 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, boardPowerW, psuGuidance, pcieInterface, coolerDesign, appearance.rgb |

Unknown: `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`, `appearance.finish`.

Notes: Dimensions as published: "320(L)X 120.25(W)X 61.6 (H)mm" Form factor: "3 slot, ATX". Sapphire does not define its "W" and "H" axes (a 2026-12-21 re-check found no definition or diagram text on the page), so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Accessories bundled: L-Shape Support Bracket, 3pin 5V ARGB Cable (no power adapter). RGB: ARGB LED SAPPHIRE logo. The page text does not state the colour, so finish is unknown.

#### Sapphire PULSE AMD Radeon RX 9060 XT OC 16GB (`sapphire-pulse-rx-9060-xt-oc-16gb`)

Part numbers: `11350-03-20G`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 9060 XT OC 16GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-9060-xt-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-21 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Dimensions as published: "240(L) X 111.25(W) X 46.08(H)mm" Form factor: "2.3 slot, ATX". Sapphire does not define its "W" and "H" axes (a 2026-12-21 re-check found no definition or diagram text on the page), so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. The page lists no bundled accessories, so box contents are unknown.

#### PowerColor Red Devil Spectral White AMD Radeon RX 9070 XT 16GB GDDR6 (`powercolor-red-devil-spectral-white-rx-9070-xt`)

Part numbers: `RX9070XT 16G-E/OC/WHITE`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [Red Devil Spectral White AMD Radeon RX 9070 XT 16GB GDDR6 specifications](https://www.powercolor.com/product-detail231.htm) | manufacturer-spec | PowerColor | 2026-12-21 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, includedAdapters, psuGuidance, pcieInterface, appearance.finish, appearance.rgb |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `coolerDesign`, `fanCount`.

Notes: Board dimensions: "340mm*132mm*69mm" (352mm*149mm*69mm with bracket), with no axis labels. Because PowerColor doesn't say which value is the length, length, height and thickness are all recorded as unknown (catalog 0.1.2), so the case-length check returns Needs Verification. The first value is probably the length, but that is not confirmed. Slot: "3". Extension power connector: "Three 8-pin PCI Express Power connectors". Accessories: graphics card keycap and graphics card holder (no power adapter). Board power is not stated. Finish is taken from the product name ("Spectral White").

#### NVIDIA GeForce RTX 5090 Founders Edition (`nvidia-geforce-rtx-5090-founders-edition`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 5090 specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/) | manufacturer-spec | NVIDIA | 2026-12-21 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, required12v2x6RatingW, boardPowerW, psuGuidance |

Unknown: `heightMm`, `thicknessMm`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: Power connectors as published: "4x PCIe 8-pin cables (adapter in box) OR 1x 600 W PCIe Gen 5 cable". The same page's preparation section says "3x PCIe 8-pin cables ... Graphics card supports 3x or 4x PCIe 8-pin cables"; the spec table's four inputs are recorded. NVIDIA's "Required System Power" is footnoted as based on a Ryzen 9 9950X system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Board power is NVIDIA's "Total Graphics Power". PCIe lane count is not stated. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated.

#### NVIDIA GeForce RTX 5080 Founders Edition (`nvidia-geforce-rtx-5080-founders-edition`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 5080 specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5080/) | manufacturer-spec | NVIDIA | 2026-12-21 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, required12v2x6RatingW, boardPowerW, psuGuidance |

Unknown: `heightMm`, `thicknessMm`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: Power connectors as published: "3x PCIe 8-pin cables (adapter in box) OR 1x 450 W or greater PCIe Gen 5 cable". The page's preparation section refers to an "RTX 5090 Power Connector Adapter", apparently copied from the RTX 5090 page; the spec table is recorded. Required System Power is recorded as a recommendation (see the footnote). NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated.

#### NVIDIA GeForce RTX 5070 Founders Edition (`nvidia-geforce-rtx-5070-founders-edition`)

Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 5070 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/) | manufacturer-spec | NVIDIA | 2026-12-21 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, required12v2x6RatingW, boardPowerW, psuGuidance |

Unknown: `heightMm`, `thicknessMm`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the RTX 5070 column of the RTX 5070 Family table (the RTX 5070 Ti column has no Founders Edition). Power connectors as published: "2x PCIe 8-pin cables (adapter in box) OR 300 W or greater PCIe Gen 5 cable". NVIDIA describes the card's connection as a "PCIe Gen 5 cable"; it is recorded as the 12V-2x6 connector family. NVIDIA gives the dimensions for this Founders Edition column. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated.

#### ASUS TUF Gaming GeForce RTX 5070 Ti 16GB GDDR7 OC Edition (`asus-tuf-gaming-geforce-rtx-5070-ti-oc`)

Part numbers: `TUF-RTX5070TI-O16G-GAMING`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [TUF-RTX5070TI-O16G-GAMING tech specs](https://www.asus.com/motherboards-components/graphics-cards/tuf-gaming/tuf-rtx5070ti-o16g-gaming/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, includedAdapters, psuGuidance, appearance.rgb |
| [GeForce RTX 5070 Family specifications (NVIDIA reference figures)](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/) | manufacturer-spec | NVIDIA | 2026-12-21 | chipVendorPsuReference |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `pcieInterface`, `coolerDesign`, `fanCount`, `appearance.finish`.

Notes: Power connectors: "1 x 16-pin" (recorded as 12V-2x6). Accessories include "1 x Adpater Cable (1 to 3)" [sic]; with a single 16-pin input it is recorded as a three-input adapter to 16-pin, but ASUS does not name the connector types, so it is marked as not documented (catalog 0.1.3): power-connector results that rely on it return Needs Verification. Board power and PCIe lane count are not stated. AURA SYNC: ARGB. ASUS lists "Dimensions" as "329 x 140 x 62.5 mm" without axis labels. Because ASUS doesn't say which value is the length, length, height and thickness are all recorded as unknown (catalog 0.1.2), so the case-length check returns Needs Verification. The stated slot width is used for thickness checks.

#### ASUS Prime GeForce RTX 5070 12GB GDDR7 (`asus-prime-geforce-rtx-5070`)

Part numbers: `PRIME-RTX5070-12G`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PRIME-RTX5070-12G tech specs](https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rtx5070-12g/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, includedAdapters, psuGuidance |
| [GeForce RTX 5070 Family specifications (NVIDIA reference figures)](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/) | manufacturer-spec | NVIDIA | 2026-12-21 | chipVendorPsuReference |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: Power connectors: "1 x 16-pin" (recorded as 12V-2x6). Accessories include "1 x Adapter Cable (1 to 2)", recorded as a two-input adapter to 16-pin, but ASUS does not name the connector types, so it is marked as not documented (catalog 0.1.3): power-connector results that rely on it return Needs Verification. Board power and PCIe lane count are not stated. ASUS lists "Dimensions" as "304 x 126 x 50 mm" without axis labels. Because ASUS doesn't say which value is the length, length, height and thickness are all recorded as unknown (catalog 0.1.2), so the case-length check returns Needs Verification. The stated slot width is used for thickness checks.

#### ASUS Dual GeForce RTX 5060 White Edition 8GB GDDR7 (`asus-dual-geforce-rtx-5060-white`)

Part numbers: `DUAL-RTX5060-8G-WHITE`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [DUAL-RTX5060-8G-WHITE tech specs](https://www.asus.com/motherboards-components/graphics-cards/dual/dual-rtx5060-8g-white/techspec/) | manufacturer-spec | ASUS | 2026-12-21 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, includedAdapters, psuGuidance, appearance.finish |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`, `appearance.rgb`.

Notes: Accessories: Speedsetup Manual, Thank You Card (no power adapter). Board power and PCIe lane count are not stated. Finish is taken from the product name ("White Edition"). ASUS lists "Dimensions" as "228 x 123 x 50 mm" without axis labels. Because ASUS doesn't say which value is the length, length, height and thickness are all recorded as unknown (catalog 0.1.2), so the case-length check returns Needs Verification. The stated slot width is used for thickness checks.

#### NVIDIA GeForce RTX 3060 Ti Founders Edition (`nvidia-geforce-rtx-3060-ti-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 3060 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3060-3060ti/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryGB, lengthMm, slotWidth, boardPowerW, psuGuidance |

Unknown: `memoryType`, `heightMm`, `thicknessMm`, `powerConnectors`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 3060 Ti column of NVIDIA's GeForce RTX 3060 Family table. NVIDIA lists memory type as "GDDR6 / GDDR6X" without saying which the Founders Edition has, so it is unknown. NVIDIA gives the dimensions for this Founders Edition column: length 9.5" (242 mm), width 4.4" (112 mm), 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "1x PCIe 8-pin (adapter to 1x 12-pin included)". The card's own socket is a 12-pin connector, which the catalog has no type for, so power connectors and the adapter are recorded as unknown; the power-connector check returns Needs Verification. PCIe lane count is not stated.

#### NVIDIA GeForce RTX 3070 Founders Edition (`nvidia-geforce-rtx-3070-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 3070 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3070-3070ti/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, boardPowerW, psuGuidance |

Unknown: `heightMm`, `thicknessMm`, `powerConnectors`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 3070 column of NVIDIA's GeForce RTX 3070 Family table. NVIDIA gives the dimensions for this Founders Edition column: length 9.5" (242 mm), width 4.4" (112 mm), 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "1x PCIe 8-pin (adapter to 1x 12-pin included)". The card's own socket is a 12-pin connector, which the catalog has no type for, so power connectors and the adapter are recorded as unknown; the power-connector check returns Needs Verification. PCIe lane count is not stated.

#### NVIDIA GeForce RTX 3070 Ti Founders Edition (`nvidia-geforce-rtx-3070-ti-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 3070 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3070-3070ti/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, boardPowerW, psuGuidance |

Unknown: `heightMm`, `thicknessMm`, `powerConnectors`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 3070 Ti column of NVIDIA's GeForce RTX 3070 Family table. NVIDIA gives the dimensions for this Founders Edition column: length 10.5" (267 mm), width 4.4" (112 mm), 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "2x PCIe 8-pin (adapter to 1x 12-pin included)". The card's own socket is a 12-pin connector, which the catalog has no type for, so power connectors and the adapter are recorded as unknown; the power-connector check returns Needs Verification. PCIe lane count is not stated.

#### NVIDIA GeForce RTX 3080 Founders Edition (`nvidia-geforce-rtx-3080-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 3080 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3080-3080ti/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryType, lengthMm, slotWidth, psuGuidance |

Unknown: `memoryGB`, `heightMm`, `thicknessMm`, `powerConnectors`, `includedAdapters`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 3080 column of NVIDIA's GeForce RTX 3080 Family table. NVIDIA lists memory size as "12 GB / 10 GB" without saying which the Founders Edition has, so it is unknown. NVIDIA gives the dimensions for this Founders Edition column: length 11.2" (285 mm), width 4.4" (112 mm), 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA lists graphics card power as "350 / 320" without saying which applies to the Founders Edition, so board power is unknown. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "2x PCIe 8-pin (adapter to 1x 12-pin included)". The card's own socket is a 12-pin connector, which the catalog has no type for, so power connectors and the adapter are recorded as unknown; the power-connector check returns Needs Verification. PCIe lane count is not stated.

#### NVIDIA GeForce RTX 4060 Ti Founders Edition (`nvidia-geforce-rtx-4060-ti-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 4060 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4060-4060ti/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, required12v2x6RatingW, psuGuidance |

Unknown: `memoryGB`, `heightMm`, `thicknessMm`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 4060 Ti column of NVIDIA's GeForce RTX 4060 Family table. NVIDIA lists memory size as "16 GB or 8 GB" without saying which the Founders Edition has, so it is unknown. NVIDIA gives the dimensions for this Founders Edition column: length 244 mm, width 112 mm, 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA lists graphics card power as "165 or 160" without saying which applies to the Founders Edition, so board power is unknown. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "1x PCIe 8-pin cables (adapter in box) OR 300 W or greater PCIe Gen 5 cable Certain manufacturer models may use 1x PCIe 8-pin cable.". NVIDIA describes the card's connection as a "PCIe Gen 5 cable"; it is recorded as the 12V-2x6 connector family. "Certain manufacturer models" wording applies to partner cards, not this Founders Edition. PCIe lane count is not stated.

#### NVIDIA GeForce RTX 4070 Founders Edition (`nvidia-geforce-rtx-4070-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 4070 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4070-family/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryGB, lengthMm, slotWidth, powerConnectors, includedAdapters, required12v2x6RatingW, boardPowerW, psuGuidance |

Unknown: `memoryType`, `heightMm`, `thicknessMm`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 4070 column of NVIDIA's GeForce RTX 4070 Family table. NVIDIA lists memory type as "GDDR6 / GDDR6X" without saying which the Founders Edition has, so it is unknown. NVIDIA gives the dimensions for this Founders Edition column: length 244 mm, width 112 mm, 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "2x PCIe 8-pin cables (adapter in box) OR 300 W or greater PCIe Gen 5 cable.  Certain manufacturer models may use 1x PCIe 8-pin cable.". NVIDIA describes the card's connection as a "PCIe Gen 5 cable"; it is recorded as the 12V-2x6 connector family. "Certain manufacturer models" wording applies to partner cards, not this Founders Edition. PCIe lane count is not stated.

#### NVIDIA GeForce RTX 4070 SUPER Founders Edition (`nvidia-geforce-rtx-4070-super-founders-edition`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [GeForce RTX 4070 Family specifications](https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4070-family/) | manufacturer-spec | NVIDIA | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, includedAdapters, required12v2x6RatingW, boardPowerW, psuGuidance |

Unknown: `heightMm`, `thicknessMm`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: From the GeForce RTX 4070 SUPER column of NVIDIA's GeForce RTX 4070 Family table. NVIDIA gives the dimensions for this Founders Edition column: length 244 mm, width 112 mm, 2-Slot. NVIDIA labels the second dimension "Width"; it is not recorded as height. Thickness in mm is not stated. NVIDIA's "Required System Power" is footnoted as based on one test system and configuration-dependent, so it is recorded as a recommendation, not a minimum. Power connectors as published: "2x PCIe 8-pin cables (adapter in box) OR 300 W or greater PCIe Gen 5 cable.  Certain manufacturer models may use 1x PCIe 8-pin cable.". NVIDIA describes the card's connection as a "PCIe Gen 5 cable"; it is recorded as the 12V-2x6 connector family. "Certain manufacturer models" wording applies to partner cards, not this Founders Edition. PCIe lane count is not stated.

#### Sapphire PULSE RX 5500 XT 8G GDDR6 (`sapphire-pulse-rx-5500-xt-8g`)

Part numbers: `11295-01-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE RX 5500 XT 8G GDDR6 specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-5500-xt-8g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, boardPowerW, psuGuidance, coolerDesign |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11295-01-20G ("SAPPHIRE PULSE RX 5500 XT 8G GDDR6"). Dimensions as published: "233 x 121.8 x 39.6(mm)", with no axis labels. Because Sapphire doesn't say which value is the length, length, height and thickness are all recorded as unknown, so the case-length check returns Needs Verification. The stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "135W". Sapphire gives both a recommended (500 W) and a minimum (450 W) power supply; the minimum is recorded, with the full wording. Interface is given as "PCI-Express 4.0" with no lane count, so the PCIe interface is unknown. The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE RX 5600 XT 6G GDDR6 (`sapphire-pulse-rx-5600-xt`)

Part numbers: `11296-01-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE RX 5600 XT 6G GDDR6 specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-5600-xt-6g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, boardPowerW, psuGuidance, coolerDesign |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11296-01-20G ("SAPPHIRE PULSE RX 5600 XT 6G GDDR6"). Dimensions as published: "254 x 135 x 46.5(mm)", with no axis labels. Because Sapphire doesn't say which value is the length, length, height and thickness are all recorded as unknown, so the case-length check returns Needs Verification. The stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "160W". Sapphire gives both a recommended (500 W) and a minimum (450 W) power supply; the minimum is recorded, with the full wording. Interface is given as "PCI-Express 4.0" with no lane count, so the PCIe interface is unknown. The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE RX 5700 XT 8G GDDR6 (`sapphire-pulse-rx-5700-xt`)

Part numbers: `11293-01-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE RX 5700 XT 8G GDDR6 specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-5700-xt-8g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, boardPowerW, psuGuidance, coolerDesign |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11293-01-20G ("SAPPHIRE PULSE RX 5700 XT 8G GDDR6"). Dimensions as published: "254 x 135 x 46.5 (mm)", with no axis labels. Because Sapphire doesn't say which value is the length, length, height and thickness are all recorded as unknown, so the case-length check returns Needs Verification. The stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "241W". Sapphire gives both a recommended (650 W) and a minimum (600 W) power supply; the minimum is recorded, with the full wording. Interface is given as "PCI-Express 4.0" with no lane count, so the PCIe interface is unknown. The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6600 8GB (`sapphire-pulse-rx-6600`)

Part numbers: `11310-01-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6600 8GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6600-8g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11310-01-20G ("SAPPHIRE PULSE AMD Radeon RX 6600, 8GB, AMD RDNA 2"). The page also lists 11310-04-20G, which are not covered by this entry. Dimensions as published: "193(L)X 120.05(W)X 40.05(H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "140W (Board Power)". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6600 XT 8GB (`sapphire-pulse-rx-6600-xt`)

Part numbers: `11309-03-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6600 XT 8GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6600-xt-8g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11309-03-20G ("SAPPHIRE PULSE AMD Radeon RX 6600 XT, 8GB, AMD RDNA 2"). Dimensions as published: "240(L)X 119.85(W)X 44.75(H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "170W (Board Power)". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6650 XT 8GB (`sapphire-pulse-rx-6650-xt`)

Part numbers: `11319-03-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6650 XT 8GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6650-xt-8g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11319-03-20G ("SAPPHIRE PULSE AMD Radeon RX 6650 XT, 8GB, AMD RDNA 2"). The page also lists 11319-07-20G, which are not covered by this entry. Dimensions as published: "240(L)X 119.85(W)X 44.75(H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "176W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6700 XT 12GB (`sapphire-pulse-rx-6700-xt`)

Part numbers: `11306-02-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6700 XT 12GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6700-xt-12g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11306-02-20G ("SAPPHIRE PULSE AMD Radeon RX 6700 XT, 12GB, AMD RDNA 2"). The page also lists 11306-05-20G, 11306-09-20G, which are not covered by this entry. Dimensions as published: "260(L)X 119.85(W)X 49(H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "230W (Board Power)". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6750 XT 12GB (`sapphire-pulse-rx-6750-xt`)

Part numbers: `11318-03-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6750 XT 12GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6750-xt-12g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11318-03-20G ("SAPPHIRE PULSE AMD Radeon RX 6750 XT, 12GB, AMD RDNA 2"). Dimensions as published: "280(L)X 122.75(W)X 50.47(H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "250W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6800 16GB (`sapphire-pulse-rx-6800`)

Part numbers: `11305-02-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6800 16GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6800-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11305-02-20G ("SAPPHIRE PULSE AMD Radeon RX 6800 Gaming Graphics Card with 16GB GDDR6, AMD RDNA 2"). Dimensions as published: "303(L)X 127.3(W)X 53.8 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "280W". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 6800 XT 16GB (`sapphire-pulse-rx-6800-xt`)

Part numbers: `11304-03-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 6800 XT 16GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6800-xt-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11304-03-20G ("SAPPHIRE PULSE AMD Radeon RX 6800 XT Gaming Graphics Card with 16GB GDDR6, AMD RDNA 2"). Dimensions as published: "313(L)X 134.8(W)X 53.4 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "350W". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 7600 8GB (`sapphire-pulse-rx-7600`)

Part numbers: `11324-01-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 7600 8GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-7600-8g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11324-01-20G ("SAPPHIRE PULSE AMD Radeon RX 7600, 8GB, AMD RDNA 3 architecture"). Dimensions as published: "240(L)X 107.1(W)X 44.07 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "185W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 7600 XT 16GB (`sapphire-pulse-rx-7600-xt`)

Part numbers: `11339-04-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 7600 XT 16GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-7600-xt-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11339-04-20G ("SAPPHIRE PULSE AMD Radeon RX 7600 XT, 16GB, AMD RDNA 3 architecture"). Dimensions as published: "250(L)X 129.25(W)X 44.56 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "192W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 7700 XT 12GB (`sapphire-pulse-rx-7700-xt`)

Part numbers: `11335-04-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 7700 XT 12GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-7700-xt-12g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11335-04-20G ("SAPPHIRE PULSE AMD Radeon RX 7700 XT, 12GB, AMD RDNA 3"). Dimensions as published: "280(L)X 128.75(W)X 52.57 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "230W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 7800 XT 16GB (`sapphire-pulse-rx-7800-xt`)

Part numbers: `11330-02-20G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 7800 XT 16GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-7800-xt-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11330-02-20G ("SAPPHIRE PULSE AMD Radeon RX 7800 XT, 16GB, AMD RDNA 3"). Dimensions as published: "280(L)X 128.75(W)X 52.57 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "266W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### Sapphire PULSE AMD Radeon RX 7900 GRE 16GB (`sapphire-pulse-rx-7900-gre`)

Part numbers: `11325-04`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [PULSE AMD Radeon RX 7900 GRE 16GB specifications](https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-7900-gre-16g-gddr6) | manufacturer-spec | Sapphire | 2026-12-24 | gpuChip, memoryGB, memoryType, lengthMm, slotWidth, powerConnectors, boardPowerW, psuGuidance, pcieInterface, coolerDesign |

Unknown: `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `pcieCableGuidance`, `chipVendorPsuReference`, `fanCount`.

Notes: Specifications are from the page's first SKU, 11325-04 ("SAPPHIRE PULSE AMD Radeon RX 7900 GRE, 16GB, AMD RDNA 3"). Dimensions as published: "320(L)X 128.75(W)X 52.57 (H)mm". Sapphire labels length (L) but does not define its "W" and "H" axes, so height and thickness are recorded as unknown; the stated slot width is used for thickness checks. Board power is Sapphire's "Power Consumption" figure as published: "268W Total Board Power". The page lists no bundled accessories, so box contents (adapters) are unknown. Fan count not recorded.

#### ASUS DUAL-RTX2060-6G-EVO (`asus-dual-geforce-rtx-2060-evo`)

Part numbers: `DUAL-RTX2060-6G-EVO`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [DUAL-RTX2060-6G-EVO tech specs](https://www.asus.com/motherboards-components/graphics-cards/dual/dual-rtx2060-6g-evo/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, psuGuidance |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `includedAdapters`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: Accessories are listed only as "Yes x 1, Yes x 1", so box contents (adapters) are unknown. Board power and PCIe lane count are not stated. ASUS lists "Dimensions" as "9.53 " x 5.12 " x 2.09 " Inch / 24.2 x 13 x 5.3 Centimeter" without axis labels. Because ASUS doesn't say which value is the length, length, height and thickness are all recorded as unknown, so the case-length check returns Needs Verification. The stated slot width is used for thickness checks.

#### ASUS Dual GeForce RTX 3060 V2 OC Edition (`asus-dual-geforce-rtx-3060-v2-oc`)

Part numbers: `DUAL-RTX3060-O12G-V2`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [DUAL-RTX3060-O12G-V2 tech specs](https://www.asus.com/motherboards-components/graphics-cards/dual/dual-rtx3060-o12g-v2/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, includedAdapters, psuGuidance |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: Accessories: Speedsetup manual, Collection card (no power adapter). Board power and PCIe lane count are not stated. ASUS notes that its PSU recommendation "is based on a fully overclocked GPU and CPU system configuration". ASUS lists "Dimensions" as "7.87 " x 4.84 " x 1.496 " Inch / 20 x 12.3 x3.8 Centimeter" without axis labels. Because ASUS doesn't say which value is the length, length, height and thickness are all recorded as unknown, so the case-length check returns Needs Verification. The stated slot width is used for thickness checks.

#### ASUS Dual GeForce RTX 4060 OC Edition 8GB GDDR6 (`asus-dual-geforce-rtx-4060-oc`)

Part numbers: `DUAL-RTX4060-O8G`. 
Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [DUAL-RTX4060-O8G tech specs](https://www.asus.com/motherboards-components/graphics-cards/dual/dual-rtx4060-o8g/techspec/) | manufacturer-spec | ASUS | 2026-12-24 | gpuChip, memoryGB, memoryType, slotWidth, powerConnectors, includedAdapters, psuGuidance |

Unknown: `lengthMm`, `heightMm`, `thicknessMm`, `required12v2x6RatingW`, `boardPowerW`, `pcieCableGuidance`, `chipVendorPsuReference`, `pcieInterface`, `coolerDesign`, `fanCount`.

Notes: Accessories: Collection Card, Speedsetup Manual, Thank you Card (no power adapter). Board power and PCIe lane count are not stated. ASUS notes that its PSU recommendation "is based on a fully overclocked GPU and CPU system configuration". ASUS lists "Dimensions" as "227.2 x 123.24 x 49.6 mm" without axis labels. Because ASUS doesn't say which value is the length, length, height and thickness are all recorded as unknown, so the case-length check returns Needs Verification. The stated slot width is used for thickness checks.

### Memory kits

#### G.SKILL Ripjaws V F4-3600C16D-32GVKC (`gskill-f4-3600c16d-32gvkc`)

Part numbers: `F4-3600C16D-32GVKC`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [F4-3600C16D-32GVKC specification](https://www.gskill.com/specification/165/184/1562831784/F4-3600C16D-32GVKC-Specification) | manufacturer-spec | G.SKILL | 2026-12-21 | type, moduleType, ecc, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage |

Unknown: `heightMm`.

Notes: Tested speed "Up to 3600* MT/s" requires XMP; SPD default 2133 MT/s at 1.20V. Module height is not on the specification page.

#### G.SKILL Ripjaws V F4-3200C16Q-64GVK (`gskill-f4-3200c16q-64gvk`)

Part numbers: `F4-3200C16Q-64GVK`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [F4-3200C16Q-64GVK specification](https://www.gskill.com/specification/165/184/1536139226/F4-3200C16Q-64GVK-Specification) | manufacturer-spec | G.SKILL | 2026-12-21 | type, moduleType, ecc, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage |

Unknown: `heightMm`.

Notes: Four-module kit ("Dual/Quad Channel Kit"). SPD default 2133 MT/s at 1.20V. Module height is not on the specification page.

#### G.SKILL Flare X5 F5-6000J3038F16GX2-FX5 (`gskill-f5-6000j3038f16gx2-fx5`)

Part numbers: `F5-6000J3038F16GX2-FX5`. 
Status: **verified**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [F5-6000J3038F16GX2-FX5 specification](https://www.gskill.com/specification/165/396/1673491242/F5-6000J3038F16GX2-FX5-Specification) | manufacturer-spec | G.SKILL | 2026-12-21 | type, moduleType, ecc, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |

Unknown: none.

Notes: SPD default 4800 MT/s at 1.10V. Height from the page's series description: "a low-profile module height at 33mm". The series comes in "matte black or matte white"; this part's colour is not stated.

#### G.SKILL Trident Z5 Neo RGB F5-6000J3038F16GX2-TZ5NR (`gskill-f5-6000j3038f16gx2-tz5nr`)

Part numbers: `F5-6000J3038F16GX2-TZ5NR`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [F5-6000J3038F16GX2-TZ5NR specification](https://www.gskill.com/specification/165/390/1661410135/F5-6000J3038F16GX2-TZ5NR-Specification) | manufacturer-spec | G.SKILL | 2026-12-21 | type, moduleType, ecc, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, appearance.rgb |

Unknown: `heightMm`.

Notes: SPD default 4800 MT/s at 1.10V. RGB lighting per the series description. Module height is not on the specification page.

#### G.SKILL Trident Z5 Neo RGB F5-6000J3040G32GX2-TZ5NR (`gskill-f5-6000j3040g32gx2-tz5nr`)

Part numbers: `F5-6000J3040G32GX2-TZ5NR`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [F5-6000J3040G32GX2-TZ5NR specification](https://www.gskill.com/specification/165/390/1665020865/F5-6000J3040G32GX2-TZ5NR-Specification) | manufacturer-spec | G.SKILL | 2026-12-21 | type, moduleType, ecc, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, appearance.rgb |

Unknown: `heightMm`.

Notes: SPD default 4800 MT/s at 1.10V. RGB lighting per the series description. Module height is not on the specification page.

#### G.SKILL Trident Z5 Neo RGB F5-6000J3036G32GX2-TZ5NRW (`gskill-f5-6000j3036g32gx2-tz5nrw`)

Part numbers: `F5-6000J3036G32GX2-TZ5NRW`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [F5-6000J3036G32GX2-TZ5NRW specification](https://www.gskill.com/specification/165/390/1692584825/F5-6000J3036G32GX2-TZ5NRW-Specification) | manufacturer-spec | G.SKILL | 2026-12-21 | type, moduleType, ecc, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, appearance.rgb |

Unknown: `heightMm`, `appearance.finish`.

Notes: SPD default 4800 MT/s at 1.10V. The series is described as "a matte black or white body"; the pages do not state this part's colour, so finish is unknown even though the part number ends in W.

#### Kingston FURY Beast KF432C16BBK2/16 (`kingston-kf432c16bbk2-16`)

Part numbers: `KF432C16BBK2/16`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF432C16BBK2/16 datasheet](https://www.kingston.com/datasheets/KF432C16BBK2_16.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF432C16BBK2/16 part page](https://www.kingston.com/en/memory/search?partid=KF432C16BBK2/16) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 8GB DDR4-3200 CL16 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3200 CL16-18-18 @ 1.35V; XMP Profile #2 DDR4-3000 CL15-17-17 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.34" (34mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast KF432C16BBK2/32 (`kingston-kf432c16bbk2-32`)

Part numbers: `KF432C16BBK2/32`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF432C16BBK2/32 datasheet](https://www.kingston.com/datasheets/KF432C16BBK2_32.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF432C16BBK2/32 part page](https://www.kingston.com/en/memory/search?partid=KF432C16BBK2/32) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 16GB DDR4-3200 CL16 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3200 CL16-20-20 @ 1.35V; XMP Profile #2 DDR4-3000 CL16-19-19 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.34" (34mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast KF432C16BBK2/64 (`kingston-kf432c16bbk2-64`)

Part numbers: `KF432C16BBK2/64`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF432C16BBK2/64 datasheet](https://www.kingston.com/datasheets/KF432C16BBK2_64.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF432C16BBK2/64 part page](https://www.kingston.com/en/memory/search?partid=KF432C16BBK2/64) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 32GB DDR4-3200 CL16 288-pin DIMMs (2Rx8); XMP Profile #1 DDR4-3200 CL16-20-20 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.34" (34mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast KF432C16BB1K2/32 (`kingston-kf432c16bb1k2-32`)

Part numbers: `KF432C16BB1K2/32`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF432C16BB1K2/32 datasheet](https://www.kingston.com/datasheets/KF432C16BB1K2_32.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF432C16BB1K2/32 part page](https://www.kingston.com/en/memory/search?partid=KF432C16BB1K2/32) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 16GB DDR4-3200 CL16 288-pin DIMMs (2Rx8); XMP Profile #1 DDR4-3200 CL16-18-18 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.34" (34mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast KF436C17BBK2/16 (`kingston-kf436c17bbk2-16`)

Part numbers: `KF436C17BBK2/16`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF436C17BBK2/16 datasheet](https://www.kingston.com/datasheets/KF436C17BBK2_16.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF436C17BBK2/16 part page](https://www.kingston.com/en/memory/search?partid=KF436C17BBK2/16) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 8GB DDR4-3600 CL17 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3600 CL17-21-21 @ 1.35V; XMP Profile #2 DDR4-3000 CL15-17-17 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.34" (34mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast KF436C18BBK2/32 (`kingston-kf436c18bbk2-32`)

Part numbers: `KF436C18BBK2/32`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF436C18BBK2/32 datasheet](https://www.kingston.com/datasheets/KF436C18BBK2_32.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF436C18BBK2/32 part page](https://www.kingston.com/en/memory/search?partid=KF436C18BBK2/32) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 16GB DDR4-3600 CL18 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3600 CL18-22-22 @ 1.35V; XMP Profile #2 DDR4-3000 CL16-18-18 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.34" (34mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast RGB KF432C16BBAK2/16 (`kingston-kf432c16bbak2-16`)

Part numbers: `KF432C16BBAK2/16`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF432C16BBAK2/16 datasheet](https://www.kingston.com/datasheets/KF432C16BBAK2_16.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF432C16BBAK2/16 part page](https://www.kingston.com/en/memory/search?partid=KF432C16BBAK2/16) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 8GB DDR4-3200 CL16 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3200 CL16-18-18 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.62" (41.2mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast RGB KF432C16BBAK2/32 (`kingston-kf432c16bbak2-32`)

Part numbers: `KF432C16BBAK2/32`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF432C16BBAK2/32 datasheet](https://www.kingston.com/datasheets/KF432C16BBAK2_32.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF432C16BBAK2/32 part page](https://www.kingston.com/en/memory/search?partid=KF432C16BBAK2/32) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 16GB DDR4-3200 CL16 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3200 CL16-20-20 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.62" (41.2mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast RGB KF436C17BBAK2/16 (`kingston-kf436c17bbak2-16`)

Part numbers: `KF436C17BBAK2/16`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF436C17BBAK2/16 datasheet](https://www.kingston.com/datasheets/KF436C17BBAK2_16.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF436C17BBAK2/16 part page](https://www.kingston.com/en/memory/search?partid=KF436C17BBAK2/16) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 8GB DDR4-3600 CL17 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3600 CL17-21-21 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.62" (41.2mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

#### Kingston FURY Beast RGB KF436C18BBAK2/32 (`kingston-kf436c18bbak2-32`)

Part numbers: `KF436C18BBAK2/32`. 
Status: **verified**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [KF436C18BBAK2/32 datasheet](https://www.kingston.com/datasheets/KF436C18BBAK2_32.pdf) | datasheet | Kingston | 2026-12-24 | type, moduleCount, capacityPerModuleGB, totalGB, ratedSpeedMTs, profiles, jedecSpeedMTs, timings, voltage, heightMm |
| [KF436C18BBAK2/32 part page](https://www.kingston.com/en/memory/search?partid=KF436C18BBAK2/32) | manufacturer-spec | Kingston | 2026-12-24 | moduleType, ecc |

Unknown: none.

Notes: Datasheet: kit of two 16GB DDR4-3600 CL18 288-pin DIMMs (1Rx8); XMP Profile #1 DDR4-3600 CL18-22-22 @ 1.35V; Default (JEDEC) DDR4-2400 CL17-17-17 @ 1.2V, so the rated speed requires XMP. Height 1.62" (41.2mm) with heatsink. "Non-ECC Unbuffered DIMM (Kit of 2)" from the Kingston part page.

### Power supplies

#### Corsair RMx Series RM850x (ATX 3.1) (`corsair-rm850x-2024`)

Part numbers: `CP-9020270-NA`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [RMx Series RM850x Fully Modular Power Supply](https://www.corsair.com/us/en/p/psu/cp-9020270-na/rmx-series-rm850x-fully-modular-power-supply-cp-9020270-na) | manufacturer-spec | Corsair | 2026-12-21 | wattage, atxVersion, epsConnectors, pcieConnectors, pcieCableRuns, cable12v2x6, modular, lengthMm, efficiencyRating |

Unknown: `formFactor`, `pcieDaisyChain`, `officialCables`.

Notes: Cable listing: 2x EPS/ATX 12V 8-pin (4+4), 1x PCIe 12V-2x6 (12+4), 3x PCIe 8-pin (6+2), each one connector per cable. The included 12V-2x6 cable's power rating is not stated (the 600 W cable shown on the page is sold separately), so it is recorded without a rating. Dimensions "160x150x86" (160 mm recorded as length). The page does not state the form factor. Official extra cables were not researched.

#### Corsair RMx Series RM1000x (ATX 3.1) (`corsair-rm1000x-2024`)

Part numbers: `CP-9020271-NA`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [RMx Series RM1000x Fully Modular Power Supply](https://www.corsair.com/us/en/p/psu/cp-9020271-na/rmx-series-rm1000x-fully-modular-power-supply-cp-9020271-na) | manufacturer-spec | Corsair | 2026-12-21 | wattage, atxVersion, epsConnectors, pcieConnectors, pcieCableRuns, cable12v2x6, modular, lengthMm, efficiencyRating |

Unknown: `formFactor`, `pcieDaisyChain`, `officialCables`.

Notes: Cable listing: 2x EPS (4+4), 1x PCIe 12V-2x6 (12+4), 4x PCIe 8-pin (6+2), one connector per cable. FAQ: "The RM1000x includes a native 12V-2x6 (12+4-pin) cable rated for 600W". The page's marketing text also mentions "Platinum/Titanium efficiency", which contradicts the spec table's Cybenetics Gold; the spec table is recorded. Form factor not stated.

#### Corsair SF Series SF750 (ATX 3.1) (`corsair-sf750-2024`)

Part numbers: `CP-9020284-NA`. 
Status: **partial**. Verified 2026-12-21; re-verify by 2027-12-21 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [SF Series SF750 Fully Modular 80 PLUS Platinum SFX Power Supply](https://www.corsair.com/us/en/p/psu/cp-9020284-na/sf-series-sf750-fully-modular-80-plus-platinum-sfx-power-supply-cp-9020284-na) | manufacturer-spec | Corsair | 2026-12-21 | wattage, formFactor, atxVersion, epsConnectors, pcieConnectors, pcieCableRuns, cable12v2x6, modular, efficiencyRating |

Unknown: `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Cable listing: 2x EPS (4+4), 2x PCIe 8-pin (6+2), 1x "12VHPWR (12+4) pin", one connector per cable. The feature text calls it a "PCIe 5.1 12V-2x6 GPU cable"; its rating is not stated. Dimensions are not on the page.

#### Seasonic FOCUS GX-650 (`seasonic-focus-gx-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS GX datasheet (FOCUS-GX-FX.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-GX-FX.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS GX product page](https://seasonic.com/focus-gx/) | manufacturer-spec | Seasonic | 2026-12-21 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page (catalog 0.1.10) with each value on the FOCUS GX-650 row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E (8P / 6P): 4 (2 cables). The PCIe connector count is recorded. The datasheet gives 2 PCIe cables but not how the connectors are split across them, so the cable arrangement stays unknown, and so does whether both connectors of one PCIe cable may power one graphics card (neither the datasheet nor the multilingual manual says). Catalog 0.1.3 had left the PCIe count unknown because the datasheet's text extraction does not keep the PCI-E values on the model rows. This datasheet covers the original FOCUS GX series; the FOCUS GX ATX 3.1 units are separate products and are not covered by this entry. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H). The datasheet does not state an ATX version. Form factor "ATX/EPS" and modularity from the product page (read 2026-12-21; it now returns HTTP 403).

#### Seasonic FOCUS GX-850 (`seasonic-focus-gx-850`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS GX datasheet (FOCUS-GX-FX.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-GX-FX.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS GX product page](https://seasonic.com/focus-gx/) | manufacturer-spec | Seasonic | 2026-12-21 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page (catalog 0.1.10) with each value on the FOCUS GX-850 row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E (8P / 6P): 6 (3 cables). The PCIe connector count is recorded. The datasheet gives 3 PCIe cables but not how the connectors are split across them, so the cable arrangement stays unknown, and so does whether both connectors of one PCIe cable may power one graphics card (neither the datasheet nor the multilingual manual says). Catalog 0.1.3 had left the PCIe count unknown because the datasheet's text extraction does not keep the PCI-E values on the model rows. This datasheet covers the original FOCUS GX series; the FOCUS GX ATX 3.1 units are separate products and are not covered by this entry. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H). The datasheet does not state an ATX version. Form factor "ATX/EPS" and modularity from the product page (read 2026-12-21; it now returns HTTP 403).

#### Seasonic FOCUS GM-650 (`seasonic-focus-gm-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS GM datasheet (FOCUS-GM-FM.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-GM-FM.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS GM product page](https://seasonic.com/focus-gm/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the FOCUS GM-650 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Semi-Modular" from the product page.

#### Seasonic FOCUS GM-750 (`seasonic-focus-gm-750`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS GM datasheet (FOCUS-GM-FM.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-GM-FM.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS GM product page](https://seasonic.com/focus-gm/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the FOCUS GM-750 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Semi-Modular" from the product page.

#### Seasonic FOCUS GM-850 (`seasonic-focus-gm-850`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS GM datasheet (FOCUS-GM-FM.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-GM-FM.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS GM product page](https://seasonic.com/focus-gm/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the FOCUS GM-850 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 6 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Semi-Modular" from the product page.

#### Seasonic FOCUS PLUS Gold SSR-650FX (`seasonic-ssr-650fx`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS PLUS Gold (FX) datasheet (FOCUS-PLUS-Gold-FX.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-PLUS-Gold-FX.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS PLUS Gold (FX) product page](https://seasonic.com/focus-plus-gold/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the SSR-650FX row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (2 cables) (8P / 6P connectors). The datasheet states the number of PCIe cables but not how the connectors are split across them, so the cable arrangement is left unknown. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fully Modular" from the product page.

#### Seasonic FOCUS PLUS Gold SSR-750FX (`seasonic-ssr-750fx`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS PLUS Gold (FX) datasheet (FOCUS-PLUS-Gold-FX.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-PLUS-Gold-FX.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS PLUS Gold (FX) product page](https://seasonic.com/focus-plus-gold/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the SSR-750FX row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E column: 4 (2 cables) (8P / 6P connectors). The datasheet states the number of PCIe cables but not how the connectors are split across them, so the cable arrangement is left unknown. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fully Modular" from the product page.

#### Seasonic FOCUS PLUS Gold SSR-850FX (`seasonic-ssr-850fx`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [FOCUS PLUS Gold (FX) datasheet (FOCUS-PLUS-Gold-FX.pdf)](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-PLUS-Gold-FX.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [FOCUS PLUS Gold (FX) product page](https://seasonic.com/focus-plus-gold/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the SSR-850FX row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E column: 6 (3 cables) (8P / 6P connectors). The datasheet states the number of PCIe cables but not how the connectors are split across them, so the cable arrangement is left unknown. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fully Modular" from the product page.

#### Seasonic CORE GM-650 (`seasonic-core-gm-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [CORE GM datasheet (CORE-GM-LM.pdf)](https://seasonic.com/wp-content/uploads/2024/04/CORE-GM-LM.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [CORE GM product page](https://seasonic.com/core-gm/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the CORE GM-650 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (2 cables) (8P / 6P connectors). The datasheet states the number of PCIe cables but not how the connectors are split across them, so the cable arrangement is left unknown. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Semi-Modular" from the product page.

#### Seasonic CORE GC-650 (`seasonic-core-gc-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [CORE GC datasheet (CORE-GC-LC.pdf)](https://seasonic.com/wp-content/uploads/2024/04/CORE-GC-LC.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, lengthMm, efficiencyRating |
| [CORE GC product page](https://seasonic.com/core-gc/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`.

Notes: Datasheet connector table, read on the rendered page with each value on the CORE GC-650 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (2 cables) (8P / 6P connectors). The datasheet states the number of PCIe cables but not how the connectors are split across them, so the cable arrangement is left unknown. No 12V-2x6 cable or column is listed. Dimensions: 140 mm (L) x 150 mm (W) x 86 mm (H) on the datasheet and product page. Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

#### Seasonic S12III SSR-550GB3 (`seasonic-ssr-550gb3`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [S12III datasheet (S12III-GB3.pdf)](https://seasonic.com/wp-content/uploads/2024/04/S12III-GB3.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [S12III product page](https://seasonic.com/s12iii/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the SSR-550GB3 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 2 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" while the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

#### Seasonic S12III SSR-650GB3 (`seasonic-ssr-650gb3`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [S12III datasheet (S12III-GB3.pdf)](https://seasonic.com/wp-content/uploads/2024/04/S12III-GB3.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [S12III product page](https://seasonic.com/s12iii/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the SSR-650GB3 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" while the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

#### Seasonic G12 GM-650 (`seasonic-g12-gm-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [G12 GM datasheet (G12-GM.pdf)](https://seasonic.com/wp-content/uploads/2024/04/G12-GM.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [G12 GM product page](https://seasonic.com/g12-gm/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the G12 GM-650 row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E (attached) (8P / 6P) and PCI-E (modular) (8P / 6P) columns: 1 attached + 1 modular (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" but also "Compact ATX Size [140 mm deep]", and the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Semi-Modular" from the product page.

#### Seasonic G12 GM-750 (`seasonic-g12-gm-750`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [G12 GM datasheet (G12-GM.pdf)](https://seasonic.com/wp-content/uploads/2024/04/G12-GM.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [G12 GM product page](https://seasonic.com/g12-gm/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the G12 GM-750 row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E (attached) (8P / 6P) and PCI-E (modular) (8P / 6P) columns: 2 attached + 1 modular (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" but also "Compact ATX Size [140 mm deep]", and the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Semi-Modular" from the product page.

#### Seasonic G12 GC-650 (`seasonic-g12-gc-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [G12 GC datasheet (G12-GC.pdf)](https://seasonic.com/wp-content/uploads/2024/04/G12-GC.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [G12 GC product page](https://seasonic.com/g12-gc/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the G12 GC-650 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" but also "Compact ATX Size [140 mm deep]", and the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

#### Seasonic G12 GC-750 (`seasonic-g12-gc-750`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [G12 GC datasheet (G12-GC.pdf)](https://seasonic.com/wp-content/uploads/2024/04/G12-GC.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [G12 GC product page](https://seasonic.com/g12-gc/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the G12 GC-750 row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" but also "Compact ATX Size [140 mm deep]", and the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

#### Seasonic B12 BC-650 (`seasonic-b12-bc-650`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [B12 BC datasheet (B12-BC.pdf)](https://seasonic.com/wp-content/uploads/2024/04/B12-BC.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [B12 BC product page](https://seasonic.com/b12-bc/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the B12 BC-650 row: EPS 12V / ATX 12V (8P / 4P): 1; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" but also "Compact ATX Size [140 mm deep]", and the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

#### Seasonic B12 BC-750 (`seasonic-b12-bc-750`)

Status: **partial**. Verified 2026-12-24; re-verify by 2027-12-24 (12-month window).

| Source | Type | Publisher | Accessed | Cited for |
|---|---|---|---|---|
| [B12 BC datasheet (B12-BC.pdf)](https://seasonic.com/wp-content/uploads/2024/04/B12-BC.pdf) | datasheet | Seasonic | 2026-12-24 | wattage, epsConnectors, pcieConnectors, cable12v2x6, efficiencyRating |
| [B12 BC product page](https://seasonic.com/b12-bc/) | manufacturer-spec | Seasonic | 2026-12-24 | formFactor, modular |

Unknown: `atxVersion`, `pcieCableRuns`, `pcieDaisyChain`, `officialCables`, `lengthMm`.

Notes: Datasheet connector table, read on the rendered page with each value on the B12 BC-750 row: EPS 12V / ATX 12V (8P / 4P): 2; PCI-E column: 4 (8P / 6P connectors). No 12V-2x6 cable or column is listed. Length is unknown: the datasheet gives "Dimensions: 150 mm (L) x 140 mm (W) x 86 mm (H)" but also "Compact ATX Size [140 mm deep]", and the product page gives "140 mm (L) x 150 mm (W) x 86 mm (H)". Neither source states an ATX version (the product page says "ATX 12 V") or whether both connectors of one PCIe cable may power one graphics card. Form factor "ATX/EPS" and modularity "Fixed Cables" from the product page.

<!-- GENERATED:END -->
