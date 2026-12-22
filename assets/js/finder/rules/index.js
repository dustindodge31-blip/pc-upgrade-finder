// The 17 compatibility checks, in display order. Numbers follow the technical plan (section 5).
import { cpuSocket, boardCpuSupport, biosRequirement, memoryGeneration, memoryModuleType, memoryCapacity, memorySpeed, displayOutput, pcieLink } from "./core.js";
import { gpuLength, gpuThickness, boardFormFactor, cpuCooler, psuFormFactor } from "./fit.js";
import { psuWattage, gpuPowerConnectors, cpuPowerConnectors } from "./power.js";

export const RULES = [
  cpuSocket,           // 1
  boardCpuSupport,     // 2
  biosRequirement,     // 3
  memoryGeneration,    // 4
  memoryModuleType,    // 5
  memoryCapacity,      // 6
  memorySpeed,         // 7  informational
  displayOutput,       // 8
  gpuLength,           // 9
  gpuThickness,        // 10
  boardFormFactor,     // 11
  cpuCooler,           // 12
  psuWattage,          // 13
  gpuPowerConnectors,  // 14
  cpuPowerConnectors,  // 15
  psuFormFactor,       // 16
  pcieLink             // 17 informational
];

export const GROUPS = [
  { id: "core", title: "Core platform", description: "Processor, motherboard, memory and BIOS" },
  { id: "power", title: "Power", description: "Power supply capacity and connectors" },
  { id: "fit", title: "Physical fit", description: "Case, graphics card, CPU cooler and power supply size" }
];
