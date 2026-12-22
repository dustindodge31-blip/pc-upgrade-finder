# Hardware data schema reference

Schema version 1. **Generated from `public/assets/js/finder/schema.js` by `node tools/schema-doc.js`. Don't edit by hand.**

## Rules for every catalog entry

- Each spec value is `{ "v": value, "src": "<source id>" }`, or `null` when unknown. Unknown is never filled with a default or typical value.
- `verification.unknownFields` must list exactly the fields that are `null`. `status` is `verified` only when every spec is known, and `partial` otherwise.
- Source types: `manufacturer-spec`, `cpu-support-list`, `manual-pdf`, `datasheet`. URLs must be https, on a domain approved for that manufacturer in `public/data/catalog/meta.json`.
- Source URLs are references for people. The site never requests them.
- Re-verification: every 12 months; motherboard CPU support lists every 6 months while the board receives BIOS updates. Open `verification.flags` fail validation until resolved.
- Fields marked **identity** must be known for an entry to be listed.
- Synthetic or test data (`synthetic: true`, test domains) is rejected.

Envelope: `id`, `kind`, `manufacturer`, `model`, `partNumbers`, `revision`, `series`, `specs`, `appearance` (optional), `sources`, `verification`, and `cpuSupport` (motherboards only).

Motherboard `cpuSupport`: `{ src, listCheckedOn, entries: [{ cpuId, minBios, notes, listedAs?, minBiosIssue? }] }`. `minBios` is a version in the board's BIOS format, `"initial"` (supported from the first BIOS), or `null` (unknown). `listedAs` holds the raw value of each row the maker's list shows for the CPU. `minBiosIssue` explains an unknown minimum: `"unclear-value"` (the list shows a value it doesn't define, such as "all") or `"conflicting-rows"` (rows give different versions; no conclusive BIOS result is given). `cpuSupport` is `null` when the list couldn't be read.

## cpu

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `socket` | Socket | "AM4" \| "AM5" | **identity** |
| `memoryTypes` | Supported memory types | list of ("DDR4" \| "DDR5") |  |
| `officialMemorySpeedMTs` | Official max memory speed (MT/s) | integer 1600–12000 |  |
| `cores` | Cores | integer 1–256 |  |
| `threads` | Threads | integer 1–512 |  |
| `baseClockGHz` | Base clock (GHz) | number 0.5–8 |  |
| `boostClockGHz` | Max boost clock (GHz) | number 0.5–8 |  |
| `l3CacheMB` | L3 cache (MB) | integer 1–1024 |  |
| `defaultTdpW` | Default TDP (W) | integer 10–500 |  |
| `integratedGraphics` | Integrated graphics | true \| false |  |
| `pcieGeneration` | CPU PCIe generation | "3.0" \| "4.0" \| "5.0" |  |
| `boxedCooler` | Boxed cooler (model, or "none") | text |  |
| `launchDate` | Launch date | YYYY-MM |  |

## motherboard

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `socket` | Socket | "AM4" \| "AM5" | **identity** |
| `chipset` | Chipset | text |  |
| `formFactor` | Form factor | "E-ATX" \| "ATX" \| "Micro-ATX" \| "Mini-ITX" |  |
| `memoryType` | Memory type | "DDR4" \| "DDR5" |  |
| `memoryModuleType` | Memory module type | "UDIMM" |  |
| `memorySlots` | Memory slots | integer 1–8 |  |
| `maxMemoryGB` | Maximum memory (GB) | integer 4–1024 |  |
| `maxMemoryPerSlotGB` | Maximum per slot (GB) | integer 1–256 |  |
| `eccSupport` | ECC support | "non-ecc-only" \| "ecc-unbuffered" |  |
| `cpuPowerConnectors` | CPU power connectors | { eps8: integer 0–4, eps4: integer 0–4 } |  |
| `secondaryCpuPower` | Second CPU power connector (per board maker) | "optional" \| "required" \| "not-applicable" |  |
| `primaryPcieSlot` | Primary graphics slot | { gen: "3.0" \| "4.0" \| "5.0", lanes: 1 \| 4 \| 8 \| 16 } |  |
| `biosFlashback` | BIOS update without CPU (Flashback) | true \| false |  |
| `biosVendorScheme` | BIOS version format | "asus" \| "msi" \| "gigabyte" \| "asrock" |  |
| `biosBoardCode` | BIOS board code | text |  |
| `stillReceivingBiosUpdates` | Still receiving BIOS updates | true \| false |  |

## gpu

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `gpuChip` | GPU | text | **identity** |
| `memoryGB` | Video memory (GB) | integer 1–128 |  |
| `memoryType` | Video memory type | text |  |
| `lengthMm` | Length (mm) | number 50–500 |  |
| `heightMm` | Height (mm) | number 30–250 |  |
| `thicknessMm` | Thickness (mm) | number 10–120 |  |
| `slotWidth` | Slot width | number 1–5 |  |
| `powerConnectors` | Power connectors | list of ({ type: "6-pin PCIe" \| "8-pin PCIe" \| "12V-2x6", count: integer 1–4 }) |  |
| `includedAdapters` | Included power adapters | list of ({ from: "8-pin PCIe", fromCount: integer 1–4, to: "12V-2x6", makerWording?: text, connectorsDocumented?: true \| false }) |  |
| `required12v2x6RatingW` | Required 12V-2x6 cable rating (W) | 150 \| 300 \| 450 \| 600 |  |
| `boardPowerW` | Board power (W) | integer 10–1000 |  |
| `psuGuidance` | Manufacturer PSU guidance | { watts: integer 200–2000, kind: "recommended" \| "minimum-required", wording: text, appliesTo: "this-model" } |  |
| `pcieCableGuidance` | PCIe cable guidance (per card maker) | { position: "separate-cables-required" \| "daisy-chain-allowed", wording: text } |  |
| `chipVendorPsuReference` | GPU chip vendor's reference PSU figure (informational) | { watts: integer 200–2000, wording: text } |  |
| `pcieInterface` | PCIe interface | { gen: "3.0" \| "4.0" \| "5.0", lanes: 1 \| 4 \| 8 \| 16 } |  |
| `coolerDesign` | Cooler design | text |  |
| `fanCount` | Fans | integer 0–4 |  |

## memory

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `type` | Memory type | "DDR4" \| "DDR5" | **identity** |
| `moduleType` | Module type | "UDIMM" \| "SO-DIMM" \| "RDIMM" \| "LRDIMM" |  |
| `ecc` | ECC | true \| false |  |
| `moduleCount` | Modules in kit | integer 1–8 |  |
| `capacityPerModuleGB` | Capacity per module (GB) | integer 1–256 |  |
| `totalGB` | Kit capacity (GB) | integer 1–1024 |  |
| `ratedSpeedMTs` | Rated speed (MT/s) | integer 1600–12000 |  |
| `profiles` | Overclocking profiles | list of ("XMP 2.0" \| "XMP 3.0" \| "EXPO") |  |
| `jedecSpeedMTs` | JEDEC default speed (MT/s) | integer 1600–12000 |  |
| `timings` | Timings | text |  |
| `voltage` | Voltage (V) | number 1–2 |  |
| `heightMm` | Module height (mm) | number 20–80 |  |

## psu

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `wattage` | Wattage (W) | integer 200–3000 |  |
| `formFactor` | Form factor | "ATX" \| "SFX" \| "SFX-L" |  |
| `atxVersion` | ATX version | "2.x" \| "3.0" \| "3.1" |  |
| `epsConnectors` | CPU (EPS) connectors | integer 0–6 |  |
| `pcieConnectors` | PCIe 8-pin (6+2) connectors | integer 0–16 |  |
| `pcieCableRuns` | PCIe cable runs (connectors per cable × cables) | list of ({ connectorsPerCable: integer 1–3, count: integer 1–16 }) |  |
| `pcieDaisyChain` | Daisy-chained PCIe cable guidance (per PSU maker) | { position: "supported" \| "separate-cables-recommended", wording: text } |  |
| `cable12v2x6` | Native 12V-2x6 / 12VHPWR cables | list of ({ count: integer 1–4, ratedW?: 150 \| 300 \| 450 \| 600 }) |  |
| `officialCables` | Official additional cables | list of ({ provides: "12V-2x6" \| "8-pin EPS", ratedW?: 150 \| 300 \| 450 \| 600, availability: "included" \| "sold-separately", name: text }) |  |
| `modular` | Modular | "full" \| "semi" \| "none" |  |
| `lengthMm` | Length (mm) | number 80–250 |  |
| `efficiencyRating` | Efficiency rating (informational) | text |  |

## case (visitor-entered only in Phase 2)

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `maxGpuLengthMm` | Maximum graphics card length (mm) | number 100–600 |  |
| `maxGpuThicknessMm` | Maximum graphics card thickness (mm) | number 10–150 |  |
| `maxGpuSlots` | Expansion slots available for the graphics card | number 1–8 |  |
| `supportedFormFactors` | Supported motherboard sizes | list of ("E-ATX" \| "ATX" \| "Micro-ATX" \| "Mini-ITX") |  |
| `maxCpuCoolerHeightMm` | Maximum CPU cooler height (mm) | number 20–250 |  |
| `psuFormFactors` | Supported PSU sizes | list of ("ATX" \| "SFX" \| "SFX-L") |  |

## cooler (visitor-entered only in Phase 2)

| Field | Label | Allowed values | Notes |
|---|---|---|---|
| `boxed` | Using the CPU's boxed cooler | true \| false |  |
| `heightMm` | Cooler height (mm) | number 20–250 |  |
| `sockets` | Supported sockets | list of ("AM4" \| "AM5") |  |

## appearance (optional, any catalog kind)

| Field | Label | Allowed values |
|---|---|---|
| `finish` | Finish | list of ("black" \| "white" \| "silver" \| "other") |
| `rgb` | RGB lighting | true \| false |

## BIOS version formats

| Scheme | Manufacturer | Example |
|---|---|---|
| `asus` | ASUS | 3607 |
| `gigabyte` | GIGABYTE | F31 or F31a |
| `msi` | MSI | 7C91vAA |
| `asrock` | ASRock | 3.40 |

Versions are compared only when both parse unambiguously under the board's scheme and belong to the same board; otherwise the BIOS check returns Needs Verification.
