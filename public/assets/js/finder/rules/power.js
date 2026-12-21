// Power rules: PSU wattage, graphics card power connectors, CPU power connectors.
//
// Electrical Incompatible results are only produced from reliable, applicable manufacturer specifications:
//  - a manufacturer-stated MINIMUM PSU requirement for the exact card model (rule 13)
//  - missing required power connectors with no verified official solution (rules 14, 15)
//  - a documented cable rating below the card's documented requirement (rule 14)
// No system power estimate is calculated: the estimate methodology awaits approval
// (docs/psu-estimate-proposal.md). Without an applicable manufacturer figure, rule 13 returns
// Needs Verification.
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
    const noFigure = (why) => result(STATUS.VERIFY, REASON.DATA_MISSING,
      `${why} This tool doesn't estimate total system power yet, so the ${watts.v} W power supply can't be confirmed as sufficient or insufficient.`, {
        evidence: [wEv, ...reference],
        missing: gpu.none ? [] : [missing("gpu", gpu, "psuGuidance")],
        notes: reference.filter(Boolean).length ? ["Published power figures are listed for reference only. TDP and board power aren't measurements of what your system draws, and they aren't added up here."] : [],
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
export const gpuPowerConnectors = {
  id: "gpu-power-connectors", title: "Graphics card power connectors", group: "power", critical: true, needs: ["gpu", "psu"],
  evaluate({ gpu, psu }) {
    if (gpu.none) return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: no graphics card.");
    const g = gather([["gpu", gpu, "powerConnectors"], ["psu", psu, "connectors"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the power connectors");
    const need = val(gpu, "powerConnectors");
    if (need.length === 0) return result(STATUS.COMPATIBLE, REASON.VERIFIED, "The card draws all its power through the motherboard slot and needs no power cable.", g);

    const c = val(psu, "connectors");
    const pcieNeeded = need.filter((n) => n.type !== "12V-2x6").reduce((s, n) => s + n.count, 0);
    const h12Needed = need.filter((n) => n.type === "12V-2x6").reduce((s, n) => s + n.count, 0);
    const req = cell(gpu, "required12v2x6RatingW");
    const notes = [], solutions = [], problems = [];
    let ambiguous = null;

    // 6-pin and 8-pin PCIe: an 8-pin (6+2) PSU cable serves either.
    if (pcieNeeded > c.pcie8) problems.push(`the card needs ${pcieNeeded} PCIe 8-pin/6-pin cable${pcieNeeded > 1 ? "s" : ""} and the power supply has ${c.pcie8}`);
    let sparePcie = c.pcie8 - pcieNeeded;

    if (h12Needed) {
      if (req) g.evidence.push(evidence("gpu", gpu, "required12v2x6RatingW"));
      const cables = c.cable12v2x6;
      const meets = (rated) => (req ? rated >= req.v : rated === 600);
      const nativeOk = cables.filter((x) => meets(x.ratedW)).reduce((s, x) => s + x.count, 0);
      const lowRated = cables.filter((x) => !meets(x.ratedW));
      if (nativeOk >= h12Needed) {
        notes.push(`Uses the power supply's native 12V-2x6 cable (rated ${cables.find((x) => meets(x.ratedW)).ratedW} W).`);
      } else {
        // Official solutions only: the card maker's included adapter, or the PSU maker's documented cable.
        const adapters = cell(gpu, "includedAdapters");
        const adapter = adapters && adapters.v.find((a) => a.to === "12V-2x6");
        const official = (val(psu, "officialCables") || []).find((x) => x.provides === "12V-2x6" && (x.ratedW ? meets(x.ratedW) : false));
        if (adapter && sparePcie >= adapter.fromCount * h12Needed) {
          sparePcie -= adapter.fromCount * h12Needed;
          solutions.push(`the card maker's included adapter (${adapter.fromCount}× 8-pin PCIe to 12V-2x6), using ${adapter.fromCount * h12Needed} of the power supply's 8-pin cables`);
          g.evidence.push(evidence("gpu", gpu, "includedAdapters"));
        } else if (official) {
          solutions.push(`the power supply maker's ${official.name} (${official.ratedW} W, ${official.availability === "included" ? "included" : "sold separately"})`);
          g.evidence.push(evidence("psu", psu, "officialCables"));
        } else if (lowRated.length && req) {
          problems.push(`the card requires a 12V-2x6 cable rated ${req.v} W; the power supply's cable is rated ${lowRated[0].ratedW} W`);
        } else if (lowRated.length && !req) {
          ambiguous = `The power supply's 12V-2x6 cable is rated ${lowRated[0].ratedW} W and the card's required cable rating isn't recorded.`;
        } else {
          problems.push(`the card needs ${h12Needed}× 12V-2x6 connector${h12Needed > 1 ? "s" : ""}; the power supply has no native 12V-2x6 cable and no official adapter or cable is verified`
            + (adapter ? ` (the included adapter needs ${adapter.fromCount} free 8-pin cables; ${Math.max(sparePcie, 0)} available)` : ""));
          if (!adapters) notes.push("The card's box contents aren't recorded. If the card comes with an official adapter, or the power supply maker offers a compatible cable, this could change.");
        }
      }
    }

    if (problems.length) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, "Missing power connections: " + problems.join("; ") + ".", {
      ...g, notes, action: "Use a power supply with the required connectors, or an adapter or cable officially provided by the card or power supply maker. Unofficial adapters aren't counted." });
    if (ambiguous) return result(STATUS.VERIFY, REASON.AMBIGUOUS, ambiguous, { ...g, notes, action: "Check the card maker's power requirements for the 12V-2x6 cable rating." });
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, "The power supply provides the card's power connectors" + (solutions.length ? " via " + solutions.join(" and ") : "") + ".", { ...g, notes });
  }
};

// 15 ────────────────────────────────────────────────────────────────────────
export const cpuPowerConnectors = {
  id: "cpu-power-connectors", title: "CPU power connectors", group: "power", critical: true, needs: ["motherboard", "psu"],
  evaluate({ motherboard: mb, psu }) {
    const g = gather([["motherboard", mb, "cpuPowerConnectors"], ["psu", psu, "connectors"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the CPU power connectors");
    const b = val(mb, "cpuPowerConnectors"), have = val(psu, "connectors").eps8;
    const need = b.eps8 + b.eps4;
    const desc = [b.eps8 ? `${b.eps8}× 8-pin` : "", b.eps4 ? `${b.eps4}× 4-pin` : ""].filter(Boolean).join(" + ");
    if (have >= need) return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The board has ${desc} CPU power connector${need > 1 ? "s" : ""}; the power supply has ${have} CPU (EPS) cable${have === 1 ? "" : "s"}.`, g);
    const optional = cell(mb, "secondaryEpsOptional");
    if (optional && optional.v === true && have >= 1 && need === 2)
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The power supply has ${have} CPU (EPS) cable for the board's ${desc} connectors; the manufacturer states the second connector is optional.`, {
        evidence: [...g.evidence, evidence("motherboard", mb, "secondaryEpsOptional")], notes: ["The second connector can help with heavy overclocking."] });
    const official = (val(psu, "officialCables") || []).find((x) => x.provides === "8-pin EPS");
    if (official && have + 1 >= need)
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The board needs ${need} CPU power cables; the power supply has ${have}, plus the manufacturer's ${official.name} (${official.availability === "included" ? "included" : "sold separately"}).`, {
        evidence: [...g.evidence, evidence("psu", psu, "officialCables")] });
    return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The board has ${desc} CPU power connectors and the power supply has ${have} CPU (EPS) cable${have === 1 ? "" : "s"}.${optional && optional.v === true ? "" : " The manufacturer doesn't state that the second connector is optional."}`, {
      evidence: [...g.evidence, evidence("motherboard", mb, "secondaryEpsOptional")],
      action: "Check the motherboard manual: some boards state the extra CPU connector is optional. Otherwise use a power supply with enough CPU (EPS) cables." });
  }
};
