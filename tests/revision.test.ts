import { describe, expect, it } from "vitest";
import { codeEvidence, compileFacts, diffFacts, factsWith, loadAllFamilies, loadFamily, parse, provenanceOf, resolve } from "@resolver/core";

/**
 * Plan Sprint 5.3 — revision handling on a fake superseded family. The real proof runs on
 * Char-Lynn 003/004/005 (`apps/web/.../bench.revision.test.tsx`); this pair exists so the
 * *engine* rules can be stated against a controlled diff: design 1 has a size design 2 dropped,
 * design 2 has a shaft design 1 never had. TDD §3.1a: a revision is a directory, never an edit.
 */
const gx1 = loadFamily("data/families/fixture-gx-1");
const gx2 = loadFamily("data/families/fixture-gx-2");

const sizes = (b: typeof gx1) => b.grammar.positions.find((p) => p.id === "size")!.tokens.map((t) => t.value);

describe("a new revision is a new directory, not an edit", () => {
  it("keeps the old grammar exactly as it was, discontinued sizes and all", () => {
    expect(sizes(gx1)).toEqual(["04", "08", "12"]);
    expect(sizes(gx2)).toEqual(["08", "12", "16"]);
    expect(gx2.family.supersedes).toBe("fixture-gx-1");
    expect(gx1.family.supersedes).toBeUndefined();
  });

  it("decodes a discontinued code against the revision that still knows it", () => {
    expect(parse(gx1.grammar, "GX 04-RKM/1").diagnostics).toEqual([]);
    // Design 2 knows neither the size nor the design box, so it cannot claim the code.
    const under2 = parse(gx2.grammar, "GX 04-RKM/1");
    expect(under2.diagnostics.map((d) => d.position)).toContain("size");
  });

  it("names the revision it resolved against, so the packet can say so", () => {
    const packet = resolve(gx1, [codeEvidence("e1", "GX 04-RKM/1")]);
    expect(packet.status).toBe("resolved");
    expect(packet.familyId).toBe("fixture-gx-1"); // the bench prints `${familyId} v${grammar.version}`
    expect(packet.replacementCode).toBe("GX 04-RKM/1");
    expect(gx1.grammar.version).toBe("1");
  });

  it("carries supersedes as a fact with provenance, not as metadata", () => {
    const facts2 = compileFacts(gx2);
    expect(factsWith(facts2, "supersedes").map((f) => f.v)).toEqual(["fixture-gx-1"]);
    expect(provenanceOf(facts2, "family:fixture-gx-2").every((p) => p.status === "validated")).toBe(true);
    expect(factsWith(compileFacts(gx1), "supersedes")).toEqual([]);
  });
});

describe("a revision diff is a fact-set difference (TDD §2.7)", () => {
  const { added, removed } = diffFacts(compileFacts(gx1), compileFacts(gx2));
  const key = (f: { e: string; a: string }) => `${f.e}.${f.a}`;

  it("adds what design 2 introduced", () => {
    expect(added.map(key)).toEqual(expect.arrayContaining(["token:size=16.meaning", "token:size=16.attr:displacementCc", "token:shaft=T.meaning"]));
    expect(added.map(key)).toContain("family:fixture-gx-2.supersedes");
  });

  it("removes what design 2 discontinued, and touches nothing that carried over", () => {
    expect(removed.map(key)).toEqual(expect.arrayContaining(["token:size=04.meaning", "token:size=04.attr:displacementCc"]));
    for (const carried of ["token:size=08.meaning", "token:size=12.meaning", "token:shaft=K.meaning", "token:ports=M.meaning"]) {
      expect(added.map(key)).not.toContain(carried);
      expect(removed.map(key)).not.toContain(carried);
    }
  });
});

describe("every lineage in data/families is well-formed", () => {
  const families = loadAllFamilies("data/families");

  it("supersedes always names a family that is still on disk", () => {
    const ids = new Set(families.map((b) => b.family.familyId));
    for (const b of families) if (b.family.supersedes) expect(ids).toContain(b.family.supersedes);
  });

  it("is a chain, never a fork: no two revisions supersede the same one", () => {
    const superseded = families.map((b) => b.family.supersedes).filter((x): x is string => !!x);
    expect(superseded).toHaveLength(new Set(superseded).size);
  });
});
