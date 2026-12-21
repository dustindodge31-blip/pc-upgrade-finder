# PSU estimate methodology: proposal for approval

**Status:** decided at the stage 3 approval (decision D1), 2026-12-21. V1 calculates **no** system power estimate and uses no headroom constants. GPU vendor reference figures are shown for information only (`gpu.chipVendorPsuReference`) and never establish compatibility for a different manufacturer's card. Published ratings are listed side by side, never summed. See section 5.1 of [phase-2-technical-plan.md](phase-2-technical-plan.md). The rest of this document is kept as the record of the proposal.

## Where this applies

Rule 13 (power supply wattage) already handles the case where the card maker publishes a power supply figure for the **exact card model**:

| Situation | Result (implemented) |
|---|---|
| PSU ≥ the card maker's figure | Compatible |
| PSU below a **recommended** figure | Needs Verification |
| PSU below a figure the maker states as a **minimum requirement** | Incompatible |

This proposal covers only the remaining cases:

- there's no card maker figure for the exact card;
- the build has no graphics card;
- the card was entered by the visitor without a figure.

Today those cases return **Needs Verification**, with no estimate. The message says the tool doesn't estimate total system power yet. The published CPU TDP and card board power are listed separately as reference values, explicitly not added together.

## Principles (from your requirements)

1. **An estimate never produces Compatible or Incompatible.** Estimates always return Needs Verification.
2. **No arbitrary headroom formula.** Every number shown must come from a manufacturer, or be visibly labeled as an editorial assumption with its reasoning.
3. **TDP isn't consumption.** CPU TDP and graphics card board power are design ratings, not measurements of what a particular system draws. They must never be presented as a system's maximum consumption.
4. **Every input is cited and every assumption is listed** on the page.

## What the published figures can and can't tell us

| Figure | Published by | What it is | Limitation |
|---|---|---|---|
| CPU default TDP | AMD | A thermal design rating | Not the processor's maximum electrical draw. AMD desktop processors can draw more than TDP under their default power limits. |
| CPU package power limit (PPT) | AMD, in some materials | The processor's default socket power limit | Only usable if AMD documents it for the specific processor. To be confirmed during catalog research (stage 3); not used unless sourced. |
| Graphics card board power (TBP/TGP) | Card maker, GPU vendor | Rated power for the card | Short spikes (transients) can exceed it; partner cards differ from the reference design. |
| Recommended / required system power | Card maker, GPU vendor | The maker's guidance for a typical system | Assumes a "typical" CPU and system. The GPU vendor's figure is for its own reference card, not partner models. |
| Rest of the system (board, memory, drives, fans, USB) | Nobody, as a system total | — | **No manufacturer publishes this.** Any number would be an editorial assumption. |

Two things follow from this:
- **Any full estimate needs an invented constant.** No manufacturer publishes a power figure for the rest of the system, so a complete total requires an allowance someone has to make up, and usually a headroom factor too.
- **Transients matter.** ATX 3.x power supplies are specified to handle short power excursions in a defined way and ATX 2.x units aren't, but that can't be turned into a reliable wattage number for one particular build.

## Options

### Option A: GPU vendor reference figure, labeled (recommended)

When the card maker publishes nothing for the exact card, show the **GPU vendor's** published recommended (or required) system power for that GPU's **reference specification**.

| Aspect | Detail |
|---|---|
| Example message | "NVIDIA lists 750 W for its reference specification of this GPU. Your card's maker doesn't publish a figure, and partner cards can need more." |
| Data | A new optional GPU field, `vendorReferencePsu`: `{ watts, kind, wording, src }`. It must cite the GPU vendor's own page (NVIDIA or AMD) and is shown as "reference specification", never as "this card". |
| Result | Always Needs Verification, even when the PSU is far above the figure, because the figure isn't for this exact card. |
| Constants | **None.** |

### Option B: published ratings listed side by side, not summed (recommended, alongside A)

Show the power supply wattage next to the CPU's default TDP and the card's board power, each with its source. Spell out what they don't cover: the rest of the system, short spikes, and the fact that TDP isn't consumption.

| Aspect | Detail |
|---|---|
| Arithmetic | **No sum.** A total of two ratings looks like a requirement, and it isn't one. |
| Result | Always Needs Verification. |
| Constants | **None.** |
| Status | This is close to what's implemented today. Option B would only refine the wording and layout. |

### Option C: full system estimate (not recommended now)

The calculation would be:

> CPU power limit (AMD PPT, where AMD documents it) + card board power + rest-of-system allowance, compared with the PSU, possibly with a headroom factor.

| Constant | Status | Notes |
|---|---|---|
| CPU figure | Possibly sourced | Usable only where AMD documents PPT for the specific processor; otherwise TDP, labeled as such. |
| Rest-of-system allowance | **Editorial** | No manufacturer source. It would need to be stated, for example "an allowance of N W for the motherboard, memory, storage and fans", with reasoning. |
| Headroom / transient factor | **Editorial** | No manufacturer source for a single factor. It would be arbitrary, which you've ruled out. |

Even with clear labels, Option C produces a single number that visitors will read as "the wattage you need". Since at least one of its inputs can't be sourced, I don't recommend it for the first release. If evidence-based figures become available later (for example, independent measured data with a stated method), we can reconsider it.

## Recommendation

| Item | Proposal |
|---|---|
| Methodology | **Options A + B.** No calculated estimate in the first release. |
| Constants | **None.** |
| New data | Optional `gpu.vendorReferencePsu`, cited to the GPU vendor (NVIDIA or AMD), with the vendor's exact wording. |
| Results | Always **Needs Verification** when the exact card's maker publishes no figure. |
| Wording rules | Never say "your system needs X W" or "estimated consumption". Always say whose figure it is, which product it applies to, and what it excludes. |
| Where shown | Rule 13's evidence panel, under "Reference figures (not for your exact card)". |

## Questions for you

1. Do you approve Options A + B, with no calculated estimate in the first release?
2. Should a GPU vendor reference figure ever count as **Compatible** when the PSU is far above it? I recommend **no**. It isn't a figure for the exact card, and "Compatible" is reserved for conclusive manufacturer evidence.
3. If you'd prefer Option C anyway, a rest-of-system allowance would have to be accepted as a labeled editorial assumption. I'd document the proposed value and its reasoning separately for your approval before implementing anything.
