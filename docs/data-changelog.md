# Catalog data changelog

Changes to `public/data/catalog/`. Each release of catalog data needs approval (see `docs/catalog-source-report.md`).

## 0.1.10 (2026-12-24): Seasonic FOCUS GX PCIe connector counts

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **FOCUS GX-650 and GX-850 (follow-up to 0.1.3, publication review issue 9b).**
  - The FOCUS GX datasheet (FOCUS-GX-FX.pdf) was rendered and its connector table read on the page. Each value is printed on the model's own row.
  - GX-650: PCI-E (8P / 6P) "4 (2 cables)". GX-850: "6 (3 cables)". EPS is 2 on both, unchanged.
  - The PCIe connector counts (4 and 6) are now recorded.
  - The cable counts are in the notes. The cable arrangement (`pcieCableRuns`) stays unknown because the datasheet doesn't say how the connectors are split across the cables.
  - Daisy-chain guidance stays unknown.
  - Effect: cards with one PCIe input can now be confirmed on these units. Cards with two or more PCIe inputs stay Needs Verification.
  - The datasheet covers the original FOCUS GX series, not the separate FOCUS GX ATX 3.1 units.
  - Datasheet re-read and `verifiedOn` set to 2026-12-24. The product page (the source for form factor and modularity) now returns HTTP 403, so its 2026-12-21 reading stands.
- No other entries changed.

## 0.1.9 (2026-12-24): expansion batch 5, DDR4 memory kits and older power supplies

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **Added memory (10 Kingston FURY Beast DDR4 kits, all 2 modules):**
  - FURY Beast: KF432C16BBK2/16, KF432C16BBK2/32, KF432C16BBK2/64, KF432C16BB1K2/32, KF436C17BBK2/16, KF436C18BBK2/32.
  - FURY Beast RGB: KF432C16BBAK2/16, KF432C16BBAK2/32, KF436C17BBAK2/16, KF436C18BBAK2/32.
  - Sources: each part's Kingston datasheet (speed, timings, voltage, JEDEC default, height) and its Kingston part page ("Non-ECC Unbuffered DIMM (Kit of 2)").
  - Rated speeds are XMP Profile #1 (Intel XMP 2.0). The JEDEC default is DDR4-2400 on every kit.
- **Added power supplies (16 Seasonic units):**
  - FOCUS GM-650/750/850; FOCUS PLUS Gold SSR-650FX/750FX/850FX; CORE GM-650; CORE GC-650; S12III SSR-550GB3/650GB3; G12 GM-650/750; G12 GC-650/750; B12 BC-650/750.
  - Sources: each series' Seasonic datasheet (connector table, wattage, efficiency, dimensions) and product page (form factor, modularity).
  - Connector counts were read on the rendered datasheet page, with each value on the model's own row. The text extraction alone does not keep the table rows reliably aligned.
- **Left unknown:**
  - ATX version: not stated, only "ATX 12 V".
  - PCIe daisy-chain guidance and how PCIe connectors are split across cables. Where a datasheet gives a cable count ("4 (2 cables)"), the split is not stated.
  - Length for S12III, G12 GM, G12 GC and B12 BC: the datasheets give 150 mm (L) x 140 mm (W), while the product pages give 140 mm (L) x 150 mm (W), and the G12/B12 datasheets also say "140 mm deep".
- The FOCUS GX-650/850 entries are unchanged.
- No other entries changed.

## 0.1.8 (2026-12-24): B450 maximum memory correction

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **PRIME B450-PLUS and TUF B450-PLUS GAMING (review correction).**
  - ASUS's current US spec pages state "4 x DIMM, Max. 128GB". 0.1.7 had used only the 2018 user guides (E14214, E14220), which give 64 GB, because the global spec pages are stubs.
  - Maximum memory is now 128 GB, citing the US spec page (new source s4). The guides' 64 GB is kept as a document conflict (`documentConflicts`).
  - Totals above 64 GB and up to 128 GB return Needs Verification ("documents disagree"), never Incompatible or Compatible.
- No other values changed.

## 0.1.7 (2026-12-24): expansion batch 4, ASUS AM4 motherboards

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **Added (11 boards):** PRIME A520M-K, PRIME B450-PLUS, TUF B450-PLUS GAMING, ROG STRIX B450-F GAMING, PRIME B550-PLUS, PRIME B550M-A, TUF GAMING B550M-PLUS, ROG STRIX B550-F GAMING, ROG STRIX X470-F GAMING, PRIME X570-P, TUF GAMING X570-PLUS.
  - Each uses its own ASUS tech-spec page, English user guide and CPU support list, read on 2026-12-24.
  - Only the base model is covered; the WI-FI variants have their own pages and lists.
- **CPU support.**
  - Every AM4 processor in the catalog was matched by exact model against each board's own list. Nothing is carried over between similar boards.
  - The minimum BIOS is recorded as ASUS lists it. All matched rows apply to all PCB revisions ("ALL").
  - Processors a board's list doesn't include get no row (Needs Verification):
    - the B550 and A520 boards: the Ryzen 2000 series;
    - PRIME B550-PLUS, PRIME B550M-A and ROG STRIX B550-F GAMING: the 3200G;
    - ROG STRIX B550-F GAMING: also the 3400G.
  - TUF GAMING B550M-PLUS shows "ALL" in the BIOS column for the 3200G and 3400G; this is recorded as an unclear value, never as the initial BIOS.
- **Documents.**
  - ASUS's current spec pages for PRIME B450-PLUS, TUF B450-PLUS GAMING and TUF GAMING X570-PLUS list only CPU, chipset, storage, OS and form factor. Memory, power and slot values for these come from their user guides, which predate later CPU support.
  - ROG STRIX B450-F GAMING: the spec page gives 128 GB maximum memory and the 2018 user guide gives 64 GB. Both are recorded (`documentConflicts`), so totals above 64 GB return Needs Verification.
  - PRIME X570-P, TUF GAMING X570-PLUS and ROG STRIX B550-F GAMING have an 8-pin plus an optional 4-pin CPU power connector, per their manuals.
  - ECC is unknown wherever ASUS says support "varies by CPU". ROG STRIX B450-F GAMING is "Non-ECC" only.
  - BIOS FlashBack is recorded only where documented (ROG STRIX B550-F GAMING, TUF GAMING B550M-PLUS); elsewhere it is unknown.
- No schema, rule or domain changes.

## 0.1.6 (2026-12-24): expansion batch 3, graphics cards for existing PCs

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **Added (25 graphics cards).** Every value was checked on 2026-12-24 against the card maker's own page.
  - **NVIDIA Founders Edition (7):** RTX 3060 Ti, 3070, 3070 Ti, 3080, 4060 Ti, 4070, 4070 SUPER, from NVIDIA's family spec tables (per column).
  - **Sapphire PULSE (15):** RX 5500 XT 8G, 5600 XT, 5700 XT, 6600, 6600 XT, 6650 XT, 6700 XT, 6750 XT, 6800, 6800 XT, 7600, 7600 XT, 7700 XT, 7800 XT, 7900 GRE. Each uses the page's first SKU.
  - **ASUS Dual (3):** DUAL-RTX2060-6G-EVO, Dual GeForce RTX 3060 V2 OC Edition, Dual GeForce RTX 4060 OC Edition. NVIDIA's own RTX 20 pages now redirect to a series overview.
- **Dimensions.**
  - Length is recorded only where the maker labels it: NVIDIA "Length", and Sapphire "(L)" on RX 6000/7000.
  - Length, height and thickness are unknown for the Sapphire RX 5000 cards and all ASUS cards, whose dimensions have no axis labels. The case-length check returns Needs Verification for them.
  - NVIDIA's "Width" and Sapphire's undefined "W"/"H" are not recorded as height or thickness. Slot width is recorded for every card.
- **Power.**
  - RTX 30 Founders Editions have a 12-pin socket, which the catalog has no type for. Their power connectors and adapter are unknown, so the power-connector check returns Needs Verification.
  - RTX 40 Founders Editions use the 12V-2x6 family, with NVIDIA's documented 8-pin adapter.
  - NVIDIA "Required System Power" and ASUS "Recommended PSU" are recommendations. Sapphire's "Minimum … Watt Power Supply" is a minimum; where Sapphire gives both, the minimum is recorded with the full wording.
- **Values NVIDIA lists as alternatives without saying which the Founders Edition has are unknown:**
  - memory type: 3060 Ti, 4070;
  - memory size: 3080, 4060 Ti;
  - board power: 3080, 4060 Ti.
- No schema, rule or domain changes. MSI cards are still held back.

## 0.1.5 (2026-12-24): expansion batch 2, AM4 processors and ASUS AM4 support rows

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **Added (25):** AMD Ryzen 5 2600, 2600X, Ryzen 7 2700, 2700X, Ryzen 3 2200G, Ryzen 5 2400G, Ryzen 3 3100, 3300X, 3200G, Ryzen 5 3400G, 3600X, Ryzen 7 3700X, 3800X, Ryzen 9 3900X, 3950X, Ryzen 5 4500, 5500, 5600G, 5600GT, 5600X3D, Ryzen 7 5700, 5700G, 5700X3D, 5800X, Ryzen 9 5950X.
  - Each value was checked on 2026-12-24 against AMD's support/downloads page for that processor.
  - Fields that AMD's page doesn't give are null and listed as unknown, so those entries are `partial`:
    - boxed cooler: 2600X, 2700, 2700X, 3300X, 3400G, 3600X, 3700X, 3800X, 3900X;
    - launch date: 3300X;
    - official memory speed: 3400G (AMD gives DDR4-2933 for 2x1R but DDR4-2667 for 2x2R).
  - Trailing footnote asterisks on AMD product IDs (3400G, 5700) are not part of the ID and were dropped.
- **ASUS AM4 CPU support rows.** The PRIME B450M-A II, TUF GAMING B550-PLUS and ROG STRIX B550-I GAMING lists were re-read on 2026-12-24.
  - The existing 5600X, 5800X3D and 5900X rows still match.
  - Rows were added for the batch 1 and batch 2 processors, with the minimum BIOS ASUS shows ("Validated since BIOS").
  - Processors ASUS doesn't list for a board get no row, and their support-list and BIOS checks stay Needs Verification:
    - both B550 boards: the Ryzen 2000 processors;
    - TUF GAMING B550-PLUS: 3200G and 3400G.
- No schema, rule or domain changes. MSI entries are still held back.

## 0.1.4 (2026-12-24): expansion batch 1, AM4 processors

Approved for public release on 2026-12-24, as part of catalog 0.1.10.

- **Added (3):** AMD Ryzen 5 3600, Ryzen 5 5600, Ryzen 7 5700X (`amd-ryzen-5-3600`, `amd-ryzen-5-5600`, `amd-ryzen-7-5700x`).
  - Every value was checked on 2026-12-24 against AMD's page for that processor (amd.com support/downloads pages, which carry the full specifications): cores, threads, clocks, L3, TDP, socket, DDR4-3200, PCIe 4.0, no integrated graphics, boxed cooler and part numbers.
  - The ASUS AM4 boards' CPU support lists don't yet have rows for these processors. Their support-list and BIOS checks are therefore Needs Verification ("not on our copy of the list"), never Compatible.
- **Held back (3):** MSI MAG B550 TOMAHAWK, MSI GeForce RTX 3050 VENTUS 2X 8G and 8G OC, from the batch script.
  - msi.com refused the requests (HTTP 403), so no value could be checked.
  - The script also maps MSI's unlabelled card dimensions to length, height and thickness, which review decision 7 doesn't allow.
- Tests now take the catalog's date and entry counts from the catalog instead of fixed Stage 3 values.

## 0.1.3 (2026-12-21): final catalog safety corrections

Publication review issues 6, 8, 9a and 9b. Not yet approved for public release.

- **ASUS graphics card adapters (issue 6).** `includedAdapters[]` gains `connectorsDocumented`. The ASUS TUF RTX 5070 Ti OC ("1 x Adpater Cable (1 to 3)") and ASUS Prime RTX 5070 ("1 x Adapter Cable (1 to 2)") are `false`, because ASUS doesn't name the plugs; the three NVIDIA Founders Edition adapters are `true`. Card power checks that need an undocumented adapter return Needs Verification and say which plugs to confirm.
- **Maximum memory (issue 9a).** New entry-level `documentConflicts` records a value from a second official source that disagrees. PRIME A620M-A: manual E21802 gives 128 GB (spec page 192 GB). TUF GAMING B650-PLUS WIFI: manual E21902 gives 128 GB (spec page 256 GB). Totals above 128 GB and up to the spec-page value return Needs Verification.
- **Seasonic FOCUS GX-650 and GX-850 (issue 9b).** `pcieConnectors` and `pcieCableRuns` removed (now unknown): the datasheet doesn't print the PCI-E values on the model rows, and no second Seasonic source could be read. EPS connectors (2) kept. Notes explain why.
- **Re-verification at runtime (issue 8).** No data change; the engine now uses each entry's re-verification date (see the source report, section 9).
- No entries added or removed; no domains added.

## 0.1.2 (2026-12-21): Stage 5 review follow-up

- **Graphics card length.** ASUS and PowerColor publish three unlabeled dimensions. 0.1.1 recorded the first value as length; under the Stage 5 review this inference is no longer treated as a confirmed length. Length is now unknown for the PowerColor Red Devil Spectral White RX 9070 XT, ASUS TUF GAMING RTX 5070 Ti OC, ASUS Prime RTX 5070 and ASUS Dual RTX 5060 White. Each entry's notes quote the published values. The case-length check returns Needs Verification for these cards.
- No entries added or removed; no schema changes; no domains added. Not yet approved for public release.

## 0.1.1 (2026-12-21): Stage 3 review follow-ups

0.1.0 was approved as the initial development dataset; this version applies the review decisions. Not yet approved for public release.

- **BIOS support lists.**
  - Confirmed that ASUS's "all" values are in the "Validated since BIOS" column.
  - Support entries now record the raw value of each list row (`listedAs`) and, when the minimum is unknown, why (`minBiosIssue`: `unclear-value` or `conflicting-rows`).
  - The Ryzen 7 9800X3D rows on the TUF GAMING B650-PLUS WIFI ("all" / "2613") and ROG STRIX B650E-I GAMING WIFI ("all" / "2611") are marked as conflicting. The BIOS check never gives a conclusive result for them and explains why.
- **Graphics card dimensions.** Thickness and height are recorded only where the maker labels that axis. Removed: thickness and height for the three Sapphire, three ASUS and one PowerColor card; height for the three NVIDIA Founders Editions ("Width"). Slot width and length are kept.
- **Adapters.** `includedAdapters[].makerWording` stores each adapter exactly as the card maker lists it, and results quote it.
- No entries added or removed; no domains added.

## 0.1.0 (2026-12-21): initial researched catalog (approved for development)

- First real entries, all verified against manufacturer documentation on 2026-12-21.
  - 8 AMD processors: Ryzen 5 5600X, Ryzen 7 5800X3D, Ryzen 9 5900X, Ryzen 5 7600, Ryzen 7 7800X3D, Ryzen 5 8600G, Ryzen 7 9700X, Ryzen 7 9800X3D.
  - 8 ASUS motherboards: PRIME B450M-A II, TUF GAMING B550-PLUS, ROG STRIX B550-I GAMING, PRIME A620M-A, TUF GAMING B650-PLUS WIFI, ROG STRIX B650E-I GAMING WIFI, TUF GAMING B850-PLUS WIFI, PRIME X870-P WIFI. All have CPU support lists with BIOS minimums where ASUS states one.
  - 10 graphics cards: Sapphire PULSE RX 9070 XT, Sapphire PURE RX 9070 XT OC, Sapphire PULSE RX 9060 XT OC 16GB, PowerColor Red Devil Spectral White RX 9070 XT, NVIDIA RTX 5090, 5080 and 5070 Founders Editions, ASUS TUF RTX 5070 Ti OC, ASUS Prime RTX 5070, ASUS Dual RTX 5060 White.
  - 6 G.SKILL memory kits: 2 DDR4 (including a 4-module kit) and 4 DDR5.
  - 5 power supplies: Corsair RM850x, RM1000x and SF750 (2024, ATX 3.1); Seasonic FOCUS GX-650 and GX-850.
- Schema changes:
  - `motherboard.secondaryCpuPower` (D2) replaces `secondaryEpsOptional`.
  - Power supply connectors are split into `epsConnectors`, `pcieConnectors`, `pcieCableRuns`, `pcieDaisyChain` and `cable12v2x6` (D3). `cable12v2x6[].ratedW` is optional when the rating isn't documented.
  - Added `gpu.pcieCableGuidance` (D3) and `gpu.chipVendorPsuReference` (D1, informational only).
- No manufacturer domains were added.
