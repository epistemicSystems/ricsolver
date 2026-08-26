import { Family, Grammar } from "@resolver/schemas";

/**
 * The public decoder needs only the grammars (execution plan Sprint 3.1: entry screen and
 * decode strip; it only needs `parse`). family.json + grammar.json are bundled at build
 * time and validated with the schemas; BOMs, kits, and diagrams never ship here.
 * Synthetic test families (fixture-*) are engine fixtures, never public content: they are
 * excluded from the glob itself, so their data is not in the bundle — a runtime filter
 * would only hide them from the chips while still shipping them.
 */
export interface DecoderFamily {
  family: Family;
  grammar: Grammar;
}

const files = import.meta.glob(["../../../../data/families/*/{family,grammar}.json", "!../../../../data/families/fixture-*/*.json"], { eager: true, import: "default" }) as Record<
  string,
  unknown
>;

/** Family directories the bundle actually carries (the glob's keys) — what the fixture test checks. */
export const bundledFamilyDirs: string[] = [...new Set(Object.keys(files).map((p) => /\/families\/([^/]+)\//.exec(p)?.[1] ?? ""))].filter(Boolean);

function load(): DecoderFamily[] {
  const dirs = new Map<string, { family?: unknown; grammar?: unknown }>();
  for (const [path, mod] of Object.entries(files)) {
    const m = /\/families\/([^/]+)\/(family|grammar)\.json$/.exec(path);
    if (!m) continue;
    const entry = dirs.get(m[1]!) ?? {};
    entry[m[2] as "family" | "grammar"] = mod;
    dirs.set(m[1]!, entry);
  }
  const out: DecoderFamily[] = [];
  for (const [dir, entry] of dirs) {
    const family = Family.parse(entry.family);
    const grammar = Grammar.parse(entry.grammar);
    if (family.familyId !== grammar.familyId) throw new Error(`${dir}: family.familyId != grammar.familyId`);
    out.push({ family, grammar });
  }
  return out.sort((a, b) => a.family.displayName.localeCompare(b.family.displayName));
}

export const families: DecoderFamily[] = load();

/** One chip per lineage: families no loaded family supersedes. */
export const currentFamilies: DecoderFamily[] = families.filter((f) => !families.some((g) => g.family.supersedes === f.family.familyId));
