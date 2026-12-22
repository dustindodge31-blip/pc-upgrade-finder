// Power rules: PSU wattage, graphics card power connectors, CPU power connectors.
//
// Electrical Incompatible results are only produced from reliable, applicable manufacturer specifications:
//  - a manufacturer-stated MINIMUM PSU requirement for the exact card model (rule 13)
//  - missing required power connectors with no verified official solution (rules 14, 15)
//  - a documented cable rating below the card's documented requirement (rule 14)
//  - a board maker's statement that both CPU power connectors are required (rule 15)
//  - a card maker's requirement for separate PCIe cables the PSU can't provide (rule 14)
// Decision D1: no system power estimate or headroom constant is calculated in V1. A GPU chip
// vendor's reference figure is informational only. Without the card maker's figure for the exact
// model, rule 13 returns Needs Verification.
import { STATUS, REASON, cell, val, evidence, missing, gather, result, needData } from "./util.js";

// 13 ────────────────────────────────────────────────────────────────────────
export const psuWattage = {
  id: "psu-wattage", title: "Power supply wattage", group: "power", critical: true, needs: ["psu", "gpu"],
  evaluate({ psu, gpu, cpu }) {
    const watts = cell(psu, "wattage");
    if (!watts) return needData([missing("psu", psu, "wattage")], [], "the power supply's capacity");
    const wEv = evidence("psu", psu, "wattage");
    const reference = [];
    if (cpu) reference.push(evidence("cpu", cpu, "defaultTdpW"));
    if (!gpu.none) reference.push(evidence("gpu", gpu, "boardPowerW"));
    // D1: the chip vendor's reference-design figure is shown for reference only. It describes the
    // vendor's own reference card, not this partner card, and never establishes compatibility.
    const chipRef = gpu.none ? null : cell(gpu, "chipVendorPsuReference");
    if (chipRef) reference.push(evidence("gpu", gpu, "chipVendorPsuReference", `${chipRef.v.watts} W (GPU chip vendor's reference figure): "${chipRef.v.wording}"`));
    const noFigure = (why) => result(STATUS.VERIFY, REASON.DATA_MISSING,
      `${why} This tool doesn't estimate total system power yet, so the ${watts.v} W power supply can't be confirmed as sufficient or insufficient.`, {
        evidence: [wEv, ...reference],
        missing: gpu.none ? [] : [missing("gpu", gpu, "psuGuidance")],
        notes: [
          ...(reference.filter(Boolean).length ? ["Published power figures are listed for reference only. TDP and board power aren't measurements of what your system draws, and they aren't added up here."] : []),
          ...(chipRef ? ["The GPU chip vendor's figure applies to its own reference design. Partner cards can differ, so it isn't used to confirm compatibility for this card."] : [])
        ],
        action: "Check the graphics card maker's recommended power supply for your exact card, or the system builder's guidance." });

    if (gpu.none) return noFigure("Without a graphics card there's no card maker's power supply recommendation to compare with.");
    const g = cell(gpu, "psuGuidance");
    if (!g) return noFigure(`No power supply figure from the card maker is recorded for ${gpu.label}.`);
    const gEv = evidence("gpu", gpu, "psuGuidance", `${g.v.watts} W (${g.v.kind === "minimum-required" ? "stated minimum requirement" : "recommended"}): "${g.v.wording}"`);
    if (watts.v >= g.v.watts)
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The ${watts.v} W power supply meets the card maker's ${g.v.kind === "minimum-required" ? "stated minimum" : "recommended"} ${g.v.watts} W for ${gpu.label}.`, {
        evidence: [wEv, gEv], notes: ["Card makers base this figure on a typical system; very power-hungry processors or many drives add load."] });
    if (g.v.kind === "minimum-required")
      return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The ${watts.v} W power supply is below the ${g.v.watts} W the card maker states as the minimum for ${gpu.label}.`, {
        evidence: [wEv, gEv], action: `Use a power supply of at least ${g.v.watts} W.` });
    return result(STATUS.VERIFY, REASON.DATA_MISSING, `The ${watts.v} W power supply is ${g.v.watts - watts.v} W below the card maker's recommended ${g.v.watts} W. That figure is a recommendation for a typical system, not a measured requirement, so this isn't treated as a conflict.`, {
      evidence: [wEv, gEv], action: `A ${g.v.watts} W or larger unit follows the manufacturer's recommendation. If you keep this one, check your processor's and other parts' power needs.` });
  }
};

// 14 ────────────────────────────────────────────────────────────────────────
// Decision D3: physical PCIe connectors and independent cable runs are counted separately. A
// daisy-chained cable (two connectors on one cable) is not two independent cables. Using one is
// accepted only when the PSU or card maker explicitly allows it and neither forbids it; otherwise
// the arrangement can't be confirmed and the result is Needs Verification. Only cables documented
// for this PSU model by its own maker are counted.

/** How `n` PCIe 6/8-pin inputs can be fed from this PSU. */
function pcieArrangement(n, psu, gpu) {
  const conns = val(psu, "pcieConnectors");
  const runs = val(psu, "pcieCableRuns");
  const ev = [evidence("psu", psu, "pcieConnectors")];
  if (n === 0) return { kind: "ok", ev: [] };
  if (conns === null) return { kind: "unknown", ev: [] };
  if (conns < n) return { kind: "short", ev, text: `${n} PCIe 8-pin/6-pin input${n > 1 ? "s" : ""} needed; the power supply has ${conns} PCIe connector${conns === 1 ? "" : "s"}` };
  if (n === 1) return { kind: "ok", ev };
  const independent = runs ? runs.reduce((s, r) => s + r.count, 0) : null;
  if (runs) ev.push(evidence("psu", psu, "pcieCableRuns"));
  if (independent !== null && independent >= n) return { kind: "ok", ev, note: `Uses ${n} separate PCIe cables (the power supply has ${independent}).` };

  const psuG = cell(psu, "pcieDaisyChain"), gpuG = cell(gpu, "pcieCableGuidance");
  if (psuG) ev.push(evidence("psu", psu, "pcieDaisyChain", `${psuG.v.position}: "${psuG.v.wording}"`));
  if (gpuG) ev.push(evidence("gpu", gpu, "pcieCableGuidance", `${gpuG.v.position}: "${gpuG.v.wording}"`));
  const forbidden = gpuG && gpuG.v.position === "separate-cables-required";
  const discouraged = psuG && psuG.v.position === "separate-cables-recommended";
  const allowed = (psuG && psuG.v.position === "supported") || (gpuG && gpuG.v.position === "daisy-chain-allowed");
  const layout = independent === null ? "how the power supply's PCIe connectors are split across cables isn't recorded" :
    `the power supply has ${conns} PCIe connectors on only ${independent} separate cable${independent === 1 ? "" : "s"}, so a daisy-chained cable would be needed`;
  if (forbidden && independent !== null) return { kind: "forbidden", ev, text: `the card maker requires separate PCIe cables for its ${n} inputs; ${layout}` };
  if (allowed && !forbidden && !discouraged) return { kind: "pigtail", ev, note: `Uses a daisy-chained PCIe cable, which the ${psuG && psuG.v.position === "supported" ? "power supply" : "card"} maker explicitly allows.` };
  return { kind: "unconfirmed", ev, text: `The card has ${n} PCIe power inputs and ${layout}. ${forbidden ? "The card maker requires separate cables." : discouraged ? "The power supply maker recommends separate cables." : "Neither maker's documentation confirms that a daisy-chained cable is suitable."}` };
}

export const gpuPowerConnectors = {
  id: "gpu-power-connectors", title: "Graphics card power connectors", group: "power", critical: true, needs: ["gpu", "psu"],
  evaluate({ gpu, psu }) {
    if (gpu.none) return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: no graphics card.");
    const base = gather([["gpu", gpu, "powerConnectors"]]);
    if (base.missing.length) return needData(base.missing, base.evidence, "the power connectors");
    const need = val(gpu, "powerConnectors");
    if (need.length === 0) return result(STATUS.COMPATIBLE, REASON.VERIFIED, "The card draws all its power through the motherboard slot and needs no power cable.", base);

    const pcieNeeded = need.filter((n) => n.type !== "12V-2x6").reduce((s, n) => s + n.count, 0);
    const h12Needed = need.filter((n) => n.type === "12V-2x6").reduce((s, n) => s + n.count, 0);
    const g = gather([["gpu", gpu, "powerConnectors"], ...(pcieNeeded ? [["psu", psu, "pcieConnectors"]] : []), ...(h12Needed ? [["psu", psu, "cable12v2x6"]] : [])]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the power connectors");

    const notes = [], solutions = [];
    const modular = val(psu, "modular");
    if (modular !== "none") notes.push("Use only the cables supplied with this power supply model. Modular cables from other models or makers aren't interchangeable and aren't counted.");
    const push = (e) => { for (const x of e) if (x && !g.evidence.some((y) => y.field === x.field && y.role === x.role)) g.evidence.push(x); };
    const incompatible = (text) => result(STATUS.INCOMPATIBLE, REASON.CONFLICT, "Missing power connections: " + text + ".", {
      ...g, notes, action: "Use a power supply with the required connectors and separate cables, or an adapter or cable officially provided by the card or power supply maker. Unofficial adapters aren't counted." });
    const unconfirmed = (text) => result(STATUS.VERIFY, REASON.AMBIGUOUS, text, {
      ...g, notes, action: "Check the graphics card and power supply manuals for how the PCIe cables should be connected, and use separate cables where they're recommended." });

    let pcieTotal = pcieNeeded; // PCIe inputs still to place (set to 0 once an adapter path has placed them)
    if (h12Needed) {
      const req = cell(gpu, "required12v2x6RatingW");
      if (req) push([evidence("gpu", gpu, "required12v2x6RatingW")]);
      const cables = val(psu, "cable12v2x6");
      const meets = (rated) => rated !== undefined && (req ? rated >= req.v : rated === 600);
      const nativeOk = cables.filter((x) => meets(x.ratedW)).reduce((s, x) => s + x.count, 0);
      const unrated = cables.filter((x) => x.ratedW === undefined);
      const lowRated = cables.filter((x) => x.ratedW !== undefined && !meets(x.ratedW));
      if (nativeOk >= h12Needed) {
        notes.unshift(`Uses the power supply's native 12V-2x6 cable (rated ${cables.find((x) => meets(x.ratedW)).ratedW} W).`);
      } else {
        // Official solutions only: the card maker's included adapter, or this PSU maker's documented cable.
        const adapters = cell(gpu, "includedAdapters");
        const adapter = adapters && adapters.v.find((a) => a.to === "12V-2x6");
        const official = (val(psu, "officialCables") || []).find((x) => x.provides === "12V-2x6" && (x.ratedW ? meets(x.ratedW) : false));
        const viaAdapter = adapter ? pcieArrangement(pcieNeeded + adapter.fromCount * h12Needed, psu, gpu) : null;
        if (viaAdapter && (viaAdapter.kind === "ok" || viaAdapter.kind === "pigtail") && adapter.connectorsDocumented !== true) {
          // Publication review issue 6: the maker lists an adapter without naming its plugs. The plug type and
          // count are inferred from the card's input, so a pass can't be confirmed from documentation.
          push(viaAdapter.ev); push([evidence("gpu", gpu, "includedAdapters")]);
          const n = adapter.fromCount * h12Needed;
          const maker = gpu.manufacturer || "The card maker";
          return result(STATUS.VERIFY, REASON.AMBIGUOUS,
            `${unrated.length ? "The power supply's own 12V-2x6 cable has no documented power rating" : lowRated.length ? "The power supply's own 12V-2x6 cable is rated too low for this card" : "This power supply has no native 12V-2x6 cable"}, so the card's included adapter would be needed. ` +
            `${maker} lists it only as "${adapter.makerWording || "an adapter cable"}" and doesn't say which plugs it has. It looks like ${n} PCIe 8-pin inputs to one 16-pin (12V-2x6) plug, ` +
            `and the power supply has enough PCIe connectors for that, but the adapter's plugs aren't documented, so this isn't confirmed.`, {
              ...g, notes, action: `Confirm with ${maker} (manual or support) that the included adapter takes ${n} PCIe 8-pin (6+2-pin) plugs and outputs one 12V-2x6 (16-pin) plug, ` +
                `and whether each plug must come from a separate PCIe cable. Don't use a daisy-chained cable (two plugs on one cable) for it unless the card or power supply maker says that's allowed.` });
        }
        if (viaAdapter && (viaAdapter.kind === "ok" || viaAdapter.kind === "pigtail")) {
          pcieTotal = 0;
          push(viaAdapter.ev); push([evidence("gpu", gpu, "includedAdapters")]);
          solutions.push(`the card maker's included adapter (${adapter.makerWording ? `listed as "${adapter.makerWording}", ` : ""}${adapter.fromCount}× 8-pin PCIe to 12V-2x6), using ${adapter.fromCount * h12Needed} of the power supply's PCIe connectors`);
          if (viaAdapter.note) notes.unshift(viaAdapter.note);
        } else if (official) {
          push([evidence("psu", psu, "officialCables")]);
          solutions.push(`the power supply maker's ${official.name} (${official.ratedW} W, ${official.availability === "included" ? "included" : "sold separately"})`);
        } else if (unrated.length) {
          return unconfirmed(`The power supply has a native 12V-2x6 cable, but its power rating isn't documented by the power supply maker${req ? `, and the card requires a cable rated ${req.v} W` : ""}.`);
        } else if (lowRated.length && req) {
          return incompatible(`the card requires a 12V-2x6 cable rated ${req.v} W; the power supply's cable is rated ${lowRated[0].ratedW} W`);
        } else if (lowRated.length && !req) {
          return unconfirmed(`The power supply's 12V-2x6 cable is rated ${lowRated[0].ratedW} W and the card's required cable rating isn't recorded.`);
        } else if (viaAdapter && viaAdapter.kind === "unknown") {
          return needData([missing("psu", psu, "pcieConnectors")], g.evidence, "whether the card's included adapter can be connected");
        } else if (viaAdapter && viaAdapter.kind !== "short") {
          push(viaAdapter.ev); push([evidence("gpu", gpu, "includedAdapters")]);
          if (viaAdapter.kind === "forbidden") return incompatible(`using the card's included adapter: ${viaAdapter.text}`);
          return unconfirmed(`The power supply has no native 12V-2x6 cable. Using the card's included adapter: ${viaAdapter.text}`);
        } else {
          if (!adapters) notes.push("The card's box contents aren't recorded. If the card comes with an official adapter, or the power supply maker offers a compatible cable, this could change.");
          return incompatible(`the card needs ${h12Needed}× 12V-2x6 connector${h12Needed > 1 ? "s" : ""}; the power supply has no native 12V-2x6 cable and no official adapter or cable is verified`
            + (viaAdapter ? ` (the included adapter needs ${adapter.fromCount} PCIe connectors in addition to the card's other inputs; ${val(psu, "pcieConnectors")} available)` : ""));
        }
      }
    }
    if (pcieTotal > 0) {
      const a = pcieArrangement(pcieTotal, psu, gpu);
      push(a.ev);
      if (a.kind === "short" || a.kind === "forbidden") return incompatible(a.text);
      if (a.kind === "unconfirmed") return unconfirmed(a.text);
      if (a.note) notes.unshift(a.note);
    }
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, "The power supply provides the card's power connectors" + (solutions.length ? " via " + solutions.join(" and ") : "") + ".", { ...g, notes });
  }
};

// 15 ────────────────────────────────────────────────────────────────────────
// Decision D2: when the PSU has fewer CPU (EPS) cables than the board has connectors, follow the
// board maker's documentation: documented optional → one primary cable is enough; documented
// required → Incompatible; unclear or silent → Needs Verification.
export const cpuPowerConnectors = {
  id: "cpu-power-connectors", title: "CPU power connectors", group: "power", critical: true, needs: ["motherboard", "psu"],
  evaluate({ motherboard: mb, psu }) {
    const g = gather([["motherboard", mb, "cpuPowerConnectors"], ["psu", psu, "epsConnectors"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the CPU power connectors");
    const b = val(mb, "cpuPowerConnectors"), have = val(psu, "epsConnectors");
    const need = b.eps8 + b.eps4;
    const desc = [b.eps8 ? `${b.eps8}× 8-pin` : "", b.eps4 ? `${b.eps4}× 4-pin` : ""].filter(Boolean).join(" + ");
    const haveText = `${have} CPU (EPS) cable${have === 1 ? "" : "s"}`;
    if (have >= need) return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The board has ${desc} CPU power connector${need > 1 ? "s" : ""}; the power supply has ${haveText}.`, g);
    const official = (val(psu, "officialCables") || []).find((x) => x.provides === "8-pin EPS");
    if (official && have + 1 >= need)
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The board has ${need} CPU power connectors; the power supply has ${have} CPU cable${have === 1 ? "" : "s"}, plus the power supply maker's ${official.name} (${official.availability === "included" ? "included" : "sold separately"}).`, {
        evidence: [...g.evidence, evidence("psu", psu, "officialCables")] });
    if (have === 0) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The board needs at least one CPU power cable and the power supply has none.`, {
      ...g, action: "Use a power supply with a CPU (EPS) 8-pin cable." });

    const sec = cell(mb, "secondaryCpuPower");
    const secEv = evidence("motherboard", mb, "secondaryCpuPower");
    if (sec && sec.v === "optional" && have >= need - 1)
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The power supply has ${haveText} for the board's ${desc} connectors; the board maker documents the additional connector as optional.`, {
        evidence: [...g.evidence, secEv], notes: ["Connect the power supply's CPU cable to the primary 8-pin connector. The additional connector mainly matters for heavy overclocking."] });
    if (sec && sec.v === "required")
      return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The board has ${desc} CPU power connectors, the board maker states they must all be connected, and the power supply has ${haveText}.`, {
        evidence: [...g.evidence, secEv], action: "Use a power supply with enough CPU (EPS) cables, or an official extra cable from the power supply's maker." });
    return result(STATUS.VERIFY, REASON.AMBIGUOUS, `The board has ${desc} CPU power connectors and the power supply has ${haveText}. The board maker's documentation doesn't make clear whether the additional connector is required.`, {
      ...g, action: "Check the motherboard manual's CPU power section. If it doesn't say the extra connector is optional, use a power supply with enough CPU (EPS) cables." });
  }
};
