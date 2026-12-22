// Physical fit rules: graphics card length and thickness, motherboard size, CPU cooler, PSU size.
// Case and cooler details are visitor-entered in Phase 2, so passing results here are labeled
// "based on your entries".
import { STATUS, REASON, cell, val, evidence, missing, gather, result, needData } from "./util.js";

const TIGHT_MM = 10;
const SLOT_MM = 20.32; // one expansion slot pitch (0.8 in), per the ATX specification

// 9 ─────────────────────────────────────────────────────────────────────────
export const gpuLength = {
  id: "gpu-length", title: "Graphics card length", group: "fit", critical: true, needs: ["gpu", "case"],
  evaluate({ gpu, case: pc }) {
    if (gpu.none) return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: no graphics card.");
    const g = gather([["gpu", gpu, "lengthMm"], ["case", pc, "maxGpuLengthMm"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the graphics card fits the case's length",
      "Check the case's maximum graphics card length (with any front fans or radiator you use) and the card's length.");
    const len = val(gpu, "lengthMm"), max = val(pc, "maxGpuLengthMm"), gap = max - len;
    if (gap < 0) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The card is ${len} mm long; the case fits cards up to ${max} mm (${-gap} mm too long).`, g);
    const notes = ["Case limits often assume no front fans or radiator; mounting them can reduce the space."];
    if (gap < TIGHT_MM) notes.unshift(`Only ${gap} mm to spare: allow for power cables at the card's end and measurement differences.`);
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The ${len} mm card fits the ${max} mm limit (${gap} mm to spare).`, { ...g, notes });
  }
};

// 10 ────────────────────────────────────────────────────────────────────────
export const gpuThickness = {
  id: "gpu-thickness", title: "Graphics card thickness", group: "fit", critical: true, needs: ["gpu", "case"],
  evaluate({ gpu, case: pc }) {
    if (gpu.none) return result(STATUS.NOT_CHECKED, REASON.NOT_APPLICABLE, "Not applicable: no graphics card.");
    const thick = cell(gpu, "thicknessMm"), slots = cell(gpu, "slotWidth");
    const maxThick = cell(pc, "maxGpuThicknessMm"), maxSlots = cell(pc, "maxGpuSlots");
    if (thick && maxThick) {
      const ev = [evidence("gpu", gpu, "thicknessMm"), evidence("case", pc, "maxGpuThicknessMm")];
      return thick.v <= maxThick.v
        ? result(STATUS.COMPATIBLE, REASON.VERIFIED, `The ${thick.v} mm thick card fits the ${maxThick.v} mm limit.`, { evidence: ev })
        : result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The card is ${thick.v} mm thick; the case allows ${maxThick.v} mm.`, { evidence: ev });
    }
    if (slots && maxSlots) {
      const ev = [evidence("gpu", gpu, "slotWidth"), evidence("case", pc, "maxGpuSlots")];
      return slots.v <= maxSlots.v
        ? result(STATUS.COMPATIBLE, REASON.VERIFIED, `The ${slots.v}-slot card fits the ${maxSlots.v} slots available.`, { evidence: ev,
          notes: ["Other expansion cards or motherboard heatsinks below the graphics slot can still block a thick card."] })
        : result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The card is ${slots.v} slots thick; the case has ${maxSlots.v} slots available for it.`, { evidence: ev });
    }
    if (thick && maxSlots) {
      const ev = [evidence("gpu", gpu, "thicknessMm"), evidence("case", pc, "maxGpuSlots")];
      const room = maxSlots.v * SLOT_MM;
      if (thick.v > room) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The card is ${thick.v} mm thick, more than ${maxSlots.v} slots (${room.toFixed(1)} mm at ${SLOT_MM} mm per slot).`, { evidence: ev });
      return result(STATUS.VERIFY, REASON.AMBIGUOUS, `The card is ${thick.v} mm thick and the case has ${maxSlots.v} slots (${room.toFixed(1)} mm). Slot counts don't translate exactly into millimetres, so check the clearance.`, {
        evidence: ev, action: "Check the case's maximum graphics card thickness in millimetres." });
    }
    const miss = [];
    if (!thick && !slots) miss.push(missing("gpu", gpu, "thicknessMm"));
    if (!maxThick && !maxSlots) miss.push(missing("case", pc, "maxGpuThicknessMm"));
    if (!miss.length) {
      // Both sides known but in different units we can't convert reliably (slots on card, mm on case)
      return result(STATUS.VERIFY, REASON.AMBIGUOUS, "The card's thickness and the case's limit are given in different units that can't be compared reliably.", {
        evidence: [evidence("gpu", gpu, "slotWidth"), evidence("case", pc, "maxGpuThicknessMm")], action: "Check the card's thickness in millimetres." });
    }
    return needData(miss, [evidence("gpu", gpu, "thicknessMm"), evidence("gpu", gpu, "slotWidth"), evidence("case", pc, "maxGpuThicknessMm"), evidence("case", pc, "maxGpuSlots")],
      "the graphics card's thickness fits", "Enter the case's maximum graphics card thickness (mm) or the number of expansion slots available for it.");
  }
};

// 11 ────────────────────────────────────────────────────────────────────────
export const boardFormFactor = {
  id: "board-form-factor", title: "Motherboard size and case", group: "fit", critical: true, needs: ["motherboard", "case"],
  evaluate({ motherboard: mb, case: pc }) {
    const g = gather([["motherboard", mb, "formFactor"], ["case", pc, "supportedFormFactors"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the motherboard fits the case");
    const ff = val(mb, "formFactor"), ok = val(pc, "supportedFormFactors");
    return ok.includes(ff)
      ? result(STATUS.COMPATIBLE, REASON.VERIFIED, `The ${ff} motherboard is a size the case supports (${ok.join(", ")}).`, g)
      : result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The motherboard is ${ff}; the case supports ${ok.join(", ")}.`, g);
  }
};

// 12 ────────────────────────────────────────────────────────────────────────
export const cpuCooler = {
  id: "cpu-cooler", title: "CPU cooler", group: "fit", critical: true, needs: ["cpu", "cooler"],
  evaluate({ cpu, cooler, case: pc }) {
    const issues = [], open = [], ev = [], miss = [], notes = [];
    if (val(cooler, "boxed") === true) {
      const boxed = cell(cpu, "boxedCooler");
      ev.push(evidence("cooler", cooler, "boxed"));
      if (!boxed) miss.push(missing("cpu", cpu, "boxedCooler"));
      else {
        ev.push(evidence("cpu", cpu, "boxedCooler"));
        if (boxed.v.toLowerCase() === "none") issues.push(`${cpu.label} doesn't include a cooler, so a separate CPU cooler is needed`);
        else notes.push(`The included ${boxed.v} cooler is made for this processor's socket.`);
      }
      if (!issues.length) {
        // Height of the boxed cooler isn't part of our data
        if (pc && cell(pc, "maxCpuCoolerHeightMm")) open.push("the boxed cooler's height isn't recorded, so it can't be compared with the case limit (boxed coolers are usually low)");
      }
    } else {
      const sockets = cell(cooler, "sockets"), socket = cell(cpu, "socket");
      if (!sockets) miss.push(missing("cooler", cooler, "sockets"));
      if (!socket) miss.push(missing("cpu", cpu, "socket"));
      if (sockets && socket) {
        ev.push(evidence("cooler", cooler, "sockets"), evidence("cpu", cpu, "socket"));
        if (!sockets.v.includes(socket.v)) issues.push(`the cooler supports ${sockets.v.join(", ")} but the processor uses ${socket.v}`);
      }
      const h = cell(cooler, "heightMm"), max = pc ? cell(pc, "maxCpuCoolerHeightMm") : null;
      if (!pc) open.push("the case wasn't entered, so the cooler's height wasn't checked");
      else if (!h || !max) { if (!h) miss.push(missing("cooler", cooler, "heightMm")); if (!max) miss.push(missing("case", pc, "maxCpuCoolerHeightMm")); }
      else {
        ev.push(evidence("cooler", cooler, "heightMm"), evidence("case", pc, "maxCpuCoolerHeightMm"));
        if (h.v > max.v) issues.push(`the cooler is ${h.v} mm tall; the case allows ${max.v} mm`);
        else if (max.v - h.v < TIGHT_MM) notes.push(`Only ${max.v - h.v} mm of height to spare.`);
      }
      notes.push("Tall memory modules can collide with large air coolers; this isn't checked.");
    }
    if (issues.length) return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, cap(issues.join("; ")) + ".", { evidence: ev, notes });
    if (miss.length) return needData(miss, ev, "the CPU cooler fits");
    if (open.length) return result(STATUS.VERIFY, REASON.DATA_MISSING, "Partly checked: " + open.join("; ") + ".", { evidence: ev, notes, action: "Check the cooler's height against the case's CPU cooler limit." });
    return result(STATUS.COMPATIBLE, REASON.VERIFIED, val(cooler, "boxed") ? "The processor's boxed cooler is used." : "The cooler supports the processor's socket and fits the case's height limit.", { evidence: ev, notes });
  }
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// 16 ────────────────────────────────────────────────────────────────────────
export const psuFormFactor = {
  id: "psu-form-factor", title: "Power supply size and case", group: "fit", critical: false, needs: ["psu", "case"],
  evaluate({ psu, case: pc }) {
    const g = gather([["psu", psu, "formFactor"], ["case", pc, "psuFormFactors"]]);
    if (g.missing.length) return needData(g.missing, g.evidence, "the power supply fits the case");
    const ff = val(psu, "formFactor"), ok = val(pc, "psuFormFactors");
    if (ok.includes(ff)) return result(STATUS.COMPATIBLE, REASON.VERIFIED, `The ${ff} power supply is a size the case supports.`, { ...g, notes: ["Power supply length and cable clearance aren't checked."] });
    if ((ff === "SFX" || ff === "SFX-L") && ok.includes("ATX"))
      return result(STATUS.VERIFY, REASON.SETUP_DEPENDENT, `The case takes ATX power supplies; an ${ff} unit usually needs an SFX-to-ATX mounting bracket.`, {
        ...g, action: "Check whether the power supply includes an ATX bracket or buy one." });
    return result(STATUS.INCOMPATIBLE, REASON.CONFLICT, `The power supply is ${ff}; the case supports ${ok.join(", ")}.`, g);
  }
};
