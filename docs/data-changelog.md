# Catalog data changelog

Changes to `public/data/catalog/`. Each release of catalog data needs approval (see `docs/catalog-source-report.md`).

## 0.1.0 (2026-12-21): initial researched catalog, awaiting approval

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
