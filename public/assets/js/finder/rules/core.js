// Core platform rules: CPU, motherboard, memory, BIOS, display output, PCIe link.
import { STATUS, REASON, cell, val, evidence, sourceEvidence, missing, gather, result, needData, fmt } from "./util.js";
import { compareBios, SCHEMES } from "../bios.js";
import { addMonths, REVERIFY_MONTHS } from "../schema.js";

const kits = (build) => build.memory || [];

// 1 ─────────────────────────────────────────────────────────────────────────
export const cpuSocket = {
  id: "cpu-socket", title: "CPU socket", group: "core", critical: true, needs: ["cpu", "motherboard"],
  evaluate({ cpu, motherboard: mb }) {
    const g = gather([["cpu", cpu, "socket"], ["motherboard", mb, "socket"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the socket match");
    const a = val(cpu, "socket"), b = val(mb, "socket");
    return a === b
      ? result(STATUS.COMPATIBLE, REASON.VERIFIED, `Both use socket ${a}.`, g)
      : result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The processor uses socket ${a} but the motherboard has socket ${b}. A processor only fits a board with the same socket.`, g);
  }
};

// 2 ─────────────────────────────────────────────────────────────────────────
export const boardCpuSupport = {
  id: "board-cpu-support", title: "Motherboard CPU support list", group: "core", critical: true, needs: ["cpu", "motherboard"],
  evaluate({ cpu, motherboard: mb }, ctx) {
    if (val(cpu, "socket") && val(mb, "socket") && val(cpu, "socket") !== val(mb, "socket"))
      return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: the sockets don't match (see CPU socket).");
    if (mb.provenance !== "catalog")
      return result(STATUS.VERIFY, REASON.SETUP_DEPENDENT, `We don't hold the CPU support list for ${mb.label}.`, {
        action: `Check that ${cpu.label} appears on the motherboard maker's CPU support list for your exact board and revision.` });
    if (!mb.cpuSupport)
      return result(STATUS.VERIFY, REASON.DATA_MISSING, `The CPU support list for ${mb.label} hasn't been recorded.`, {
        missing: [{ role: "motherboard", part: mb.label, field: "cpuSupport", fieldLabel: "CPU support list" }],
        action: `Check the manufacturer's CPU support list for ${mb.label}.` });
    if (cpu.provenance !== "catalog")
      return result(STATUS.VERIFY, REASON.SETUP_DEPENDENT, `${cpu.label} was entered by you, so it can't be matched against the support list.`, {
        evidence: [sourceEvidence("motherboard", mb, "CPU support list", `checked ${mb.cpuSupport.listCheckedOn}`, mb.cpuSupport.source)],
        action: `Look up your processor on the CPU support list for ${mb.label}.` });
    const notes = [];
    const due = addMonths(mb.cpuSupport.listCheckedOn, REVERIFY_MONTHS.biosSupport);
    if (ctx.today && due <= ctx.today) notes.push(`Our copy of this list was checked on ${mb.cpuSupport.listCheckedOn} and is due for re-checking; newer BIOS releases may have changed it.`);
    const entry = mb.cpuSupport.entries.find((e) => e.cpuId === cpu.id);
    const ev = [sourceEvidence("motherboard", mb, "CPU support list", entry ? `lists ${cpu.label}` : `does not list ${cpu.label}`, mb.cpuSupport.source)];
    if (entry) return result(STATUS.COMPATIBLE, REASON.VERIFIED, `${mb.label}'s CPU support list includes ${cpu.label} (list checked ${mb.cpuSupport.listCheckedOn}).`, { evidence: ev, notes: entry.notes ? [entry.notes, ...notes] : notes });
    return result(STATUS.VERIFY, REASON.DATA_MISSING, `${cpu.label} isn't on our copy of ${mb.label}'s CPU support list (checked ${mb.cpuSupport.listCheckedOn}). A newer list may add it, so this isn't treated as a conflict.`, {
      evidence: ev, notes, action: "Check the manufacturer's current CPU support list before buying." });
  }
};

// 3 ─────────────────────────────────────────────────────────────────────────
function flashbackAdvice(mb) {
  const fb = cell(mb, "biosFlashback");
  if (!fb) return "Check whether your board can update its BIOS without a working CPU installed; if not, you need a currently supported CPU to do the update.";
  return fb.v
    ? "This board can update its BIOS without a CPU installed (BIOS Flashback), so you can update it before installing the new processor."
    : "This board can't update its BIOS without a working CPU, so do the update with your current, supported processor before swapping.";
}

export const biosRequirement = {
  id: "bios-requirement", title: "BIOS version", group: "core", critical: true, needs: ["cpu", "motherboard"],
  evaluate(build) {
    const { cpu, motherboard: mb } = build;
    if (val(cpu, "socket") && val(mb, "socket") && val(cpu, "socket") !== val(mb, "socket"))
      return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: the sockets don't match (see CPU socket).");
    const entry = mb.provenance === "catalog" && cpu.provenance === "catalog" && mb.cpuSupport
      ? mb.cpuSupport.entries.find((e) => e.cpuId === cpu.id) : null;
    if (!entry)
      return result(STATUS.VERIFY, REASON.DATA_MISSING, "The minimum BIOS version for this processor on this board isn't known.", {
        action: `Check the CPU support list for ${mb.label}: it states the first BIOS version that supports ${cpu.label}.` });
    const listEv = sourceEvidence("motherboard", mb, "Minimum BIOS for this CPU", entry.minBios === "initial" ? "supported from the first BIOS release" : entry.minBios ?? "unknown", mb.cpuSupport.source);
    if (entry.minBios === "initial")
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `${cpu.label} is supported from ${mb.label}'s first BIOS release, so no update is needed.`, { evidence: [listEv] });
    if (entry.minBios == null) {
      const shown = (entry.listedAs || []).map((x) => `"${x}"`).join(" and ");
      const notes = entry.notes ? [entry.notes] : [];
      const ev = [shown ? sourceEvidence("motherboard", mb, "Minimum BIOS for this CPU", `listed as ${shown}`, mb.cpuSupport.source) : listEv];
      if (entry.minBiosIssue === "conflicting-rows")
        return result(STATUS.VERIFY, REASON.AMBIGUOUS,
          `${mb.label}'s support list shows ${cpu.label} more than once, with different minimum BIOS versions (${shown}). Because the rows disagree, this tool doesn't give a BIOS result for this combination.`, {
            evidence: ev, notes,
            action: `Ask the motherboard maker which BIOS version ${cpu.label} needs, or check the BIOS release notes on the support page for ${mb.label}. ${flashbackAdvice(mb)}` });
      if (entry.minBiosIssue === "unclear-value")
        return result(STATUS.VERIFY, REASON.AMBIGUOUS,
          `${mb.label}'s support list shows ${shown || "a value"} as the first BIOS for ${cpu.label}. The maker doesn't explain what that means, so the minimum BIOS version is unknown.`, {
            evidence: ev, notes,
            action: `Check the BIOS release notes on the support page for ${mb.label} to see which version added ${cpu.label}. ${flashbackAdvice(mb)}` });
      return result(STATUS.VERIFY, REASON.DATA_MISSING, "The support list doesn't state a minimum BIOS version for this processor.", {
        evidence: ev, notes, action: "Check the manufacturer's support list for the required BIOS version." });
    }

    const scheme = val(mb, "biosVendorScheme");
    const fbEv = evidence("motherboard", mb, "biosFlashback");
    if (!build.installedBios)
      return result(STATUS.VERIFY, REASON.SETUP_DEPENDENT, `${cpu.label} needs BIOS ${entry.minBios} or later on ${mb.label}. Your installed version wasn't given.`, {
        evidence: [listEv, fbEv], missing: [{ role: "bios", part: "your system", field: "installedBios", fieldLabel: "Installed BIOS version" }],
        action: `Enter your BIOS version (shown on the BIOS setup screen${scheme && SCHEMES[scheme] ? `, e.g. ${SCHEMES[scheme].example}` : ""}). ${flashbackAdvice(mb)}` });

    const installed = build.installedBios.v;
    const instEv = { role: "bios", part: "your system", field: "installedBios", fieldLabel: "Installed BIOS version", value: installed, basis: "user", source: null };
    const cmp = compareBios(scheme, installed, entry.minBios, { boardCode: val(mb, "biosBoardCode") });
    if (!cmp.comparable)
      return result(STATUS.VERIFY, REASON.AMBIGUOUS, `Can't reliably compare BIOS versions: ${cmp.reason}. Required: ${entry.minBios} or later; yours: ${installed}.`, {
        evidence: [listEv, instEv, fbEv], action: `Compare the versions on the manufacturer's support page for ${mb.label}. ${flashbackAdvice(mb)}` });
    if (cmp.cmp >= 0)
      return result(STATUS.COMPATIBLE, REASON.VERIFIED, `Your BIOS ${cmp.installed} meets the required ${cmp.minimum} or later.`, { evidence: [listEv, instEv] });
    return result(STATUS.INCOMPATIBLE, REASON.UPDATE_REQUIRED,
      `BIOS update required: ${cpu.label} needs BIOS ${cmp.minimum} or later, and yours is ${cmp.installed}. The combination may work after updating the BIOS.`, {
        evidence: [listEv, instEv, fbEv], action: flashbackAdvice(mb) });
  }
};

// 4 ─────────────────────────────────────────────────────────────────────────
export const memoryGeneration = {
  id: "memory-generation", title: "Memory type (DDR4 / DDR5)", group: "core", critical: true, needs: ["memory", "motherboard", "cpu"],
  evaluate(build) {
    const { cpu, motherboard: mb } = build;
    const spec = [["motherboard", mb, "memoryType"], ["cpu", cpu, "memoryTypes"]];
    kits(build).forEach((k) => spec.push(["memory", k, "type"]));
    const g = gather(spec);
    if (g.missing.length) return needData(g.missing, g.evidence, "the memory type match");
    const conflicts = [];
    for (const k of kits(build)) {
      const t = val(k, "type");
      if (t !== val(mb, "memoryType")) conflicts.push(`${k.label} is ${t} but ${mb.label} takes ${val(mb, "memoryType")}`);
      if (!val(cpu, "memoryTypes").includes(t)) conflicts.push(`${k.label} is ${t} but ${cpu.label} supports ${fmt.list(val(cpu, "memoryTypes"))}`);
    }
    return conflicts.length
      ? result(STATUS.INCOMPATIBLE, REASON.CONFLICT, conflicts.join("; ") + ". DDR4 and DDR5 modules aren't interchangeable.", g)
      : result(STATUS.COMPATIBLE, REASON.VERIFIED, `All memory is ${val(mb, "memoryType")}, which the motherboard and processor support.`, g);
  }
};

// 5 ─────────────────────────────────────────────────────────────────────────
export const memoryModuleType = {
  id: "memory-module-type", title: "Memory module type", group: "core", critical: true, needs: ["memory", "motherboard"],
  evaluate(build) {
    const mb = build.motherboard;
    const spec = [["motherboard", mb, "memoryModuleType"]];
    kits(build).forEach((k) => spec.push(["memory", k, "moduleType"], ["memory", k, "ecc"]));
    const g = gather(spec);
    const conflicts = [], open = [];
    for (const k of kits(build)) {
      const mt = val(k, "moduleType");
      if (mt && mt !== "UDIMM") conflicts.push(`${k.label} is ${mt}; desktop motherboards take unbuffered desktop modules (UDIMM)`);
    }
    if (conflicts.length) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, conflicts.join("; ") + ".", g);
    if (g.missing.length) return needData(g.missing, g.evidence, "the module type");
    for (const k of kits(build)) {
      if (val(k, "ecc") === true) {
        const ecc = cell(mb, "eccSupport");
        if (!ecc) open.push(`${k.label} is ECC memory and ${mb.label}'s ECC support is unknown`);
        else if (ecc.v !== "ecc-unbuffered") open.push(`${k.label} is ECC memory; ${mb.label} is listed for non-ECC memory only, and ECC modules may or may not run in non-ECC mode`);
        if (ecc) g.evidence.push(evidence("motherboard", mb, "eccSupport"));
      }
    }
    if (open.length) return result(STATUS.VERIFY, REASON.DATA_MISSING, open.join("; ") + ".", { ...g, action: "Check the motherboard manual's memory section for ECC support." });
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, "Unbuffered desktop memory modules (UDIMM), as the motherboard requires.", g);
  }
};

// 6 ─────────────────────────────────────────────────────────────────────────
export const memoryCapacity = {
  id: "memory-slots-capacity", title: "Memory slots and capacity", group: "core", critical: true, needs: ["memory", "motherboard"],
  evaluate(build) {
    const mb = build.motherboard;
    const spec = [["motherboard", mb, "memorySlots"], ["motherboard", mb, "maxMemoryGB"]];
    kits(build).forEach((k) => spec.push(["memory", k, "moduleCount"], ["memory", k, "capacityPerModuleGB"]));
    const g = gather(spec);
    const modules = kits(build).reduce((n, k) => n + (val(k, "moduleCount") ?? NaN), 0);
    const total = kits(build).reduce((n, k) => n + (val(k, "moduleCount") ?? NaN) * (val(k, "capacityPerModuleGB") ?? NaN), 0);
    const conflicts = [];
    if (val(mb, "memorySlots") != null && Number.isFinite(modules) && modules > val(mb, "memorySlots"))
      conflicts.push(`${modules} modules but the board has ${val(mb, "memorySlots")} slots`);
    if (val(mb, "maxMemoryGB") != null && Number.isFinite(total) && total > val(mb, "maxMemoryGB"))
      conflicts.push(`${total} GB total exceeds the board's ${val(mb, "maxMemoryGB")} GB maximum`);
    const perSlot = cell(mb, "maxMemoryPerSlotGB");
    for (const k of kits(build)) {
      if (perSlot && val(k, "capacityPerModuleGB") > perSlot.v) {
        conflicts.push(`${k.label} uses ${val(k, "capacityPerModuleGB")} GB modules; the board supports up to ${perSlot.v} GB per slot`);
        g.evidence.push(evidence("motherboard", mb, "maxMemoryPerSlotGB"));
      }
    }
    if (conflicts.length) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, conflicts.join("; ") + ".", g);
    if (g.missing.length) return needData(g.missing, g.evidence, "the slot count and capacity");
    if (perSlot) g.evidence.push(evidence("motherboard", mb, "maxMemoryPerSlotGB"));
    // Two official documents disagree on the maximum (publication review issue 9a): between the lower and the
    // recorded value nothing is confirmed either way. Above the recorded value, both documents agree it's too much.
    const disputed = (mb.documentConflicts || []).find((c) => c.field === "maxMemoryGB");
    if (disputed && total > disputed.value) {
      g.evidence.push(sourceEvidence("motherboard", mb, "Maximum memory in the maker's other official source", `${disputed.value} GB`, disputed.source));
      return result(STATUS.VERIFY, REASON.AMBIGUOUS,
        `${total} GB is more than one of ${mb.manufacturer || "the maker"}'s documents allows. ${disputed.statement} Above ${disputed.value} GB the documents disagree, so this capacity isn't confirmed.`, {
          ...g, action: `Ask ${mb.manufacturer || "the board maker"} which maximum applies, and check whether a newer BIOS is needed for more than ${disputed.value} GB. Up to ${disputed.value} GB is supported by both documents.` });
    }
    const notes = perSlot ? [] : ["The board's per-slot maximum isn't recorded; the total and slot count fit."];
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, `${modules} module${modules === 1 ? "" : "s"} (${total} GB) fit ${val(mb, "memorySlots")} slots and the ${val(mb, "maxMemoryGB")} GB maximum.`, { ...g, notes });
  }
};

// 7 (informational) ─────────────────────────────────────────────────────────
export const memorySpeed = {
  id: "memory-speed", title: "Memory speed", group: "core", critical: false, informational: true, needs: ["memory", "cpu"],
  evaluate(build) {
    const cpu = build.cpu;
    const official = cell(cpu, "officialMemorySpeedMTs");
    const notes = [];
    const ev = [evidence("cpu", cpu, "officialMemorySpeedMTs")];
    const miss = [];
    let above = false;
    for (const k of kits(build)) {
      const rated = cell(k, "ratedSpeedMTs");
      if (!rated || !official) { miss.push(...(!rated ? [missing("memory", k, "ratedSpeedMTs")] : [])); continue; }
      ev.push(evidence("memory", k, "ratedSpeedMTs"), evidence("memory", k, "profiles"));
      if (rated.v > official.v) {
        above = true;
        const prof = val(k, "profiles");
        notes.push(`${k.label} is rated ${rated.v} MT/s${prof && prof.length ? ` using ${prof.join("/")}` : ""}, above ${cpu.label}'s official ${official.v} MT/s.`);
      }
    }
    if (!official) miss.push(missing("cpu", cpu, "officialMemorySpeedMTs"));
    if (miss.length) return result(STATUS.NOT_CHECKED, REASON.DATA_MISSING, "Memory speed couldn't be compared because a speed is unknown. This is informational and doesn't affect compatibility.", { evidence: ev, missing: miss });
    if (above) return result(STATUS.VERIFY, REASON.ADVISORY,
      "The memory is rated faster than the processor's official speed. It's still compatible, but it runs at a lower default speed unless an XMP/EXPO profile is enabled, and stable operation at the rated speed isn't guaranteed. Motherboard memory compatibility lists (QVL) aren't used for this check.", {
        evidence: ev, notes, action: "Enable the XMP/EXPO profile in the BIOS if you want the rated speed; reduce it if the system is unstable." });
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, "The memory's rated speed is within the processor's official speed.", { evidence: ev });
  }
};

// 8 ─────────────────────────────────────────────────────────────────────────
export const displayOutput = {
  id: "display-output", title: "Display output", group: "core", critical: true, needs: ["cpu", "gpu"],
  evaluate({ cpu, gpu }) {
    if (!gpu.none) return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The graphics card (${gpu.label}) provides display output.`, {
      evidence: [evidence("gpu", gpu, "gpuChip") || sourceEvidence("gpu", gpu, "Graphics card", gpu.label, null, "user")] });
    const ig = cell(cpu, "integratedGraphics");
    if (!ig) return needData([missing("cpu", cpu, "integratedGraphics")], [], "that the system can display anything without a graphics card");
    return ig.v
      ? result(STATUS.COMPATIBLE, REASON.VERIFIED, `${cpu.label} has integrated graphics, so it can drive a display without a graphics card (using the motherboard's video outputs).`, { evidence: [evidence("cpu", cpu, "integratedGraphics")] })
      : result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `${cpu.label} has no integrated graphics, so this build has no display output without a graphics card.`, { evidence: [evidence("cpu", cpu, "integratedGraphics")] });
  }
};

// 17 (informational) ────────────────────────────────────────────────────────
const genNum = (g) => Number(g);
export const pcieLink = {
  id: "pcie-link", title: "PCIe link for the graphics card", group: "core", critical: false, informational: true, needs: ["gpu", "motherboard", "cpu"],
  evaluate({ gpu, motherboard: mb, cpu }) {
    if (gpu.none) return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: no graphics card.");
    const g = gather([["gpu", gpu, "pcieInterface"], ["motherboard", mb, "primaryPcieSlot"], ["cpu", cpu, "pcieGeneration"]]);
    if (g.missing.length) return result(STATUS.NOT_CHECKED, REASON.DATA_MISSING, "The PCIe link couldn't be worked out because a value is unknown. This is informational: graphics cards work in any PCIe x16 slot generation.", g);
    const card = val(gpu, "pcieInterface"), slot = val(mb, "primaryPcieSlot");
    const gen = Math.min(genNum(card.gen), genNum(slot.gen), genNum(val(cpu, "pcieGeneration"))).toFixed(1);
    const lanes = Math.min(card.lanes, slot.lanes);
    const msg = `The card will link at PCIe ${gen} x${lanes} (card: PCIe ${card.gen} x${card.lanes}; slot: PCIe ${slot.gen} x${slot.lanes}; processor: PCIe ${val(cpu, "pcieGeneration")}).`;
    if (genNum(gen) < genNum(card.gen) && card.lanes <= 8)
      return result(STATUS.VERIFY, REASON.ADVISORY, msg + " PCIe is backward compatible, so this works, but a card with only 8 lanes or fewer running below its own PCIe generation gets reduced bandwidth, which can lower performance in some games.", {
        ...g, action: "If performance matters, look for independent testing of this card on a PCIe " + gen + " system." });
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, msg + (genNum(gen) < genNum(card.gen) ? " PCIe is backward compatible, so the card works at the lower generation." : ""), g);
  }
};
