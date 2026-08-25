import type { RepairParadigm } from "@resolver/schemas";
import { families } from "./families";
import { currentFamilies } from "../lib/route";

/** A family chip on the entry pane: loaded on this bench (has a `familyId`) or waiting in the library. */
export interface BenchFamily {
  key: string;
  familyId: string | null;
  displayName: string;
  manufacturer: string;
  series: string;
  revision: string;
  paradigm: RepairParadigm;
}

/** Library families not yet loaded on the bench, one per repair paradigm; they sync from the library later. */
const library: BenchFamily[] = [
  { key: "lib-vx", familyId: null, displayName: "Fixture VX /1", manufacturer: "Fixture", series: "VX", revision: "1", paradigm: "cartridgeKit" },
  { key: "lib-gx", familyId: null, displayName: "Fixture GX /2", manufacturer: "Fixture", series: "GX", revision: "2", paradigm: "replaceUnit" },
  { key: "lib-dx", familyId: null, displayName: "Fixture DX 6X", manufacturer: "Fixture", series: "DX", revision: "6X", paradigm: "valveService" },
];

export const benchFamilies: BenchFamily[] = [
  ...currentFamilies.map((f) => ({
    key: f.bundle.family.familyId,
    familyId: f.bundle.family.familyId,
    displayName: f.bundle.family.displayName,
    manufacturer: f.bundle.family.manufacturer,
    series: f.bundle.family.series,
    revision: f.bundle.family.revision,
    paradigm: f.bundle.family.repairParadigm,
  })),
  ...library.filter((l) => !families.some((f) => f.bundle.family.manufacturer === l.manufacturer && f.bundle.family.series === l.series)),
];
