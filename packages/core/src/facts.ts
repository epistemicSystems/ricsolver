import type { FamilyBundle, Provenance } from "@resolver/schemas";

/**
 * A fact is an immutable assertion with provenance. Curated JSON is the
 * authoring format; this is the runtime shape. Nothing is updated in place:
 * a later fact set is compared, not mutated.
 */
export type Fact = { e: string; a: string; v: string | number | boolean; p: string; t: string };

export type FactSet = {
  facts: Fact[];
  provenance: Map<string, Provenance>;
  byEntity: Map<string, Fact[]>;
  byAttr: Map<string, Fact[]>;
};

function provKey(p: Provenance): string {
  return `${p.sourceId}|${p.locator}|${p.extractedBy}|${p.status}|${p.validatedBy ?? ""}`;
}

export function compileFacts(b: FamilyBundle): FactSet {
  const facts: Fact[] = [];
  const provenance = new Map<string, Provenance>();
  const t = b.grammar.version;
  const assert = (e: string, a: string, v: Fact["v"], p: Provenance) => {
    const pk = provKey(p);
    provenance.set(pk, p);
    facts.push({ e, a, v, p: pk, t });
  };
  const fam = `family:${b.family.familyId}`;
  assert(fam, "repairParadigm", b.family.repairParadigm, b.family.provenance);
  if (b.family.supersedes) assert(fam, "supersedes", b.family.supersedes, b.family.provenance);
  for (const pos of b.grammar.positions) {
    const pe = `position:${pos.id}`;
    assert(pe, "label", pos.label, b.grammar.provenance);
    assert(pe, "safetyCritical", pos.safetyCritical, b.grammar.provenance);
    for (const tok of pos.tokens) {
      const te = `token:${pos.id}=${tok.value}`;
      assert(te, "meaning", tok.meaning, tok.provenance);
      for (const [k, v] of Object.entries(tok.attrs)) assert(te, `attr:${k}`, v, tok.provenance);
    }
  }
  for (const c of b.grammar.constraints) assert(`constraint:${c.id}`, "description", c.description, c.provenance);
  for (const l of b.bom) {
    const e = `bom:${l.itemNo}:${l.partNo}`;
    assert(e, "partNo", l.partNo, l.provenance);
    assert(e, "desc", l.desc, l.provenance);
    assert(e, "qty", l.qty, l.provenance);
    assert(e, "appliesWhen", JSON.stringify(l.appliesWhen), l.provenance);
  }
  for (const k of b.kits) {
    assert(`kit:${k.kitId}`, "partNo", k.partNo, k.provenance);
    assert(`kit:${k.kitId}`, "name", k.name, k.provenance);
    for (const i of k.includes) assert(`kit:${k.kitId}`, "includes", i, k.provenance);
  }
  for (const d of b.discriminators) assert(`discriminator:${d.id}`, "question", d.question, d.provenance);

  const byEntity = new Map<string, Fact[]>(), byAttr = new Map<string, Fact[]>();
  for (const f of facts) {
    (byEntity.get(f.e) ?? byEntity.set(f.e, []).get(f.e)!).push(f);
    (byAttr.get(f.a) ?? byAttr.set(f.a, []).get(f.a)!).push(f);
  }
  return { facts, provenance, byEntity, byAttr };
}

export const factsBy = (fs: FactSet, e: string): Fact[] => fs.byEntity.get(e) ?? [];
export const factsWith = (fs: FactSet, a: string, v?: Fact["v"]): Fact[] =>
  (fs.byAttr.get(a) ?? []).filter((f) => v === undefined || f.v === v);
export const provenanceOf = (fs: FactSet, e: string): Provenance[] =>
  [...new Set(factsBy(fs, e).map((f) => f.p))].map((k) => fs.provenance.get(k)!);

/** Facts by provenance status: e.g. every placeholder, every draft. */
export const factsByStatus = (fs: FactSet, status: Provenance["status"]): Fact[] =>
  fs.facts.filter((f) => fs.provenance.get(f.p)?.status === status);

/** Revision diff: what a new fact set asserts that the old didn't, and vice versa. */
export function diffFacts(oldFs: FactSet, newFs: FactSet): { added: Fact[]; removed: Fact[] } {
  const key = (f: Fact) => `${f.e}\u0000${f.a}\u0000${String(f.v)}`;
  const oldKeys = new Set(oldFs.facts.map(key)), newKeys = new Set(newFs.facts.map(key));
  return {
    added: newFs.facts.filter((f) => !oldKeys.has(key(f))),
    removed: oldFs.facts.filter((f) => !newKeys.has(key(f))),
  };
}
