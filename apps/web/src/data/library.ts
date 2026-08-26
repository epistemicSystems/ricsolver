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
  /** Absent on a library family: it has no revision until a directory is curated for one. */
  revision?: string;
  paradigm: RepairParadigm;
}

/**
 * Library families: audited in `docs/sources.md` with a public grammar, not yet curated into
 * `data/families`. Every paradigm now has a family on the bench — `replaceUnit` and `cartridgeKit`
 * arrived as fixtures with the paradigm suite — so what waits in the library is real work, in the
 * order the plan takes it.
 */
const library: BenchFamily[] = [
  // Vickers VQ used to sit here; it is on the bench now (`vickers-vq-20`) and the filter below drops it.
  { key: "lib-vq", familyId: null, displayName: "Vickers VQ", manufacturer: "Vickers", series: "VQ", paradigm: "cartridgeKit" },
  { key: "lib-d3w", familyId: null, displayName: "Parker D3W", manufacturer: "Parker", series: "D3W", paradigm: "valveService" },
  { key: "lib-s90", familyId: null, displayName: "Danfoss Series 90", manufacturer: "Danfoss", series: "Series 90", paradigm: "piecePart" },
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
