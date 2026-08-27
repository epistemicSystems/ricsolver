/**
 * What is actually curated, counted from the committed data rather than from anyone's memory
 * of it. Coverage is the one part of the readout that needs no log: the families are in the
 * repository, they either validate or they do not, and their provenance either says
 * `validated` or it does not.
 *
 * Fixtures are counted apart. `fixture-tiny` and its siblings exist so the paradigm and
 * safety suites have something to run against; counting them among the families would inflate
 * the only coverage number the pitch has by more than half.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { compileFacts, factsByStatus, loadDiagram, loadFamily } from "@resolver/core";
import type { Provenance, RepairParadigm } from "@resolver/schemas";

export interface FamilyCoverage {
  familyId: string;
  displayName: string;
  manufacturer: string;
  paradigm: RepairParadigm;
  revision: string;
  supersedes: string | null;
  /** A synthetic family under data/families, kept out of every coverage total. */
  fixture: boolean;
  positions: number;
  safetyCritical: number;
  /** Datasheet example codes, each of which is a golden test (`grammar.examples`). */
  goldens: number;
  bom: number;
  kits: number;
  procedures: number;
  discriminators: number;
  diagramParts: number | null;
  facts: Record<Provenance["status"], number> & { total: number };
}

/** Curated families are named `manufacturer-series-revision`; the synthetic ones say so. */
export const isFixture = (familyId: string): boolean => familyId.startsWith("fixture-");

export function familyCoverage(dir: string): FamilyCoverage {
  const b = loadFamily(dir);
  const fs = compileFacts(b);
  const diagram = loadDiagram(dir, b);
  return {
    familyId: b.family.familyId,
    displayName: b.family.displayName,
    manufacturer: b.family.manufacturer,
    paradigm: b.family.repairParadigm,
    revision: b.family.revision,
    supersedes: b.family.supersedes ?? null,
    fixture: isFixture(b.family.familyId),
    positions: b.grammar.positions.length,
    safetyCritical: b.grammar.positions.filter((p) => p.safetyCritical).length,
    goldens: b.grammar.examples.length,
    bom: b.bom.length,
    kits: b.kits.length,
    procedures: b.procedures.length,
    discriminators: b.discriminators.length,
    diagramParts: diagram ? diagram.parts.length : null,
    facts: {
      total: fs.facts.length,
      validated: factsByStatus(fs, "validated").length,
      draft: factsByStatus(fs, "draft").length,
      placeholder: factsByStatus(fs, "placeholder").length,
    },
  };
}

/** Every family directory, in directory order. Throws on the first one that does not validate. */
export function coverage(root: string): FamilyCoverage[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => familyCoverage(join(root, d.name)))
    .sort((a, b) => Number(a.fixture) - Number(b.fixture) || a.familyId.localeCompare(b.familyId));
}

export interface CoverageTotals {
  families: number;
  fixtures: number;
  paradigms: RepairParadigm[];
  goldens: number;
  /** Families whose every fact is `validated` — a packet from one carries no draft row. */
  fullyValidated: string[];
  /**
   * Families that can issue a packet that *names parts* and has nothing gated. The demo packet
   * rule (plan, post-audit) asks for one of these on stage — and a family with no parts list at
   * all trivially has no placeholder in it, which is why the parts test is part of this one.
   */
  zeroPlaceholder: string[];
  withDiagram: number;
  revisionLineages: number;
  facts: Record<Provenance["status"], number> & { total: number };
}

export function totals(rows: FamilyCoverage[]): CoverageTotals {
  const real = rows.filter((r) => !r.fixture);
  const sum = (pick: (r: FamilyCoverage) => number): number => real.reduce((n, r) => n + pick(r), 0);
  return {
    families: real.length,
    fixtures: rows.length - real.length,
    paradigms: [...new Set(real.map((r) => r.paradigm))].sort(),
    goldens: sum((r) => r.goldens),
    fullyValidated: real.filter((r) => r.facts.draft === 0 && r.facts.placeholder === 0).map((r) => r.familyId),
    zeroPlaceholder: real.filter((r) => r.facts.placeholder === 0 && r.bom + r.kits > 0).map((r) => r.familyId),
    withDiagram: real.filter((r) => r.diagramParts !== null).length,
    revisionLineages: real.filter((r) => r.supersedes !== null).length,
    facts: {
      total: sum((r) => r.facts.total),
      validated: sum((r) => r.facts.validated),
      draft: sum((r) => r.facts.draft),
      placeholder: sum((r) => r.facts.placeholder),
    },
  };
}
