import { describe, expect, it } from "vitest";
import { codeEvidence, evaluate, holes, isDetermined, loadAllFamilies, loadFamily, narrow, requiredSet, resolve, select } from "@resolver/core";
import type { Evidence, FamilyBundle, RepairParadigm } from "@resolver/schemas";

/**
 * Plan Sprint 5.3 — one family per `repairParadigm`, asserting what `resolve` requires (TDD §4.3, §10).
 * The three that no real family covers yet run on fixtures, so the assertions cannot drift with a data
 * sheet; `valveService` runs on the real valve, which is stricter evidence than a fixture can be.
 *
 * The point of the file is that nothing below is application code: the only thing that differs between
 * these four is one string in `family.json`, and `as()` proves it by flipping that string alone.
 */
const fx = loadFamily("data/families/fixture-tiny"); // piecePart
const vx = loadFamily("data/families/fixture-vx-1"); // cartridgeKit
const gx = loadFamily("data/families/fixture-gx-2"); // replaceUnit
const we = loadFamily("data/families/rexroth-4we-6x"); // valveService

const frag = (id: string, pid: string, value: string): Evidence => ({ id, kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: [pid, value] } });
/** The same family under a different paradigm — the one edit that is allowed to change behavior. */
const as = (b: FamilyBundle, repairParadigm: RepairParadigm): FamilyBundle => ({ ...b, family: { ...b.family, repairParadigm } });

it("every repair paradigm the schema names has a family to test it against", () => {
  const paradigms = new Set(loadAllFamilies("data/families").map((b) => b.family.repairParadigm));
  expect([...paradigms].sort()).toEqual(["cartridgeKit", "piecePart", "replaceUnit", "valveService"]);
});

// ---------------------------------------------------------------------------
// What every paradigm keeps, whatever it leads with.
// ---------------------------------------------------------------------------
describe.each([
  ["piecePart", fx, "FX 20 C1/10L-VM"],
  ["cartridgeKit", vx, "VX 12-2M/1L"],
  ["replaceUnit", gx, "GX 08-RKM/2"],
  ["valveService", we, "4WE 6 D6X/EG24N9K4"],
] as const)("%s", (paradigm, b, code) => {
  it("declares the paradigm under test, and a complete code resolves it", () => {
    expect(b.family.repairParadigm).toBe(paradigm);
    const packet = resolve(b, [codeEvidence("e1", code)]);
    expect(packet.status).toBe("resolved");
    expect(packet.violations).toEqual([]);
    expect(packet.requiredOpen).toEqual([]);
  });

  it("holds every safetyCritical position in the required set, from the family alone", () => {
    const { ast } = narrow(b.grammar, []);
    const required = requiredSet(b, ast, select(b, ast));
    for (const p of b.grammar.positions) if (p.safetyCritical) expect([...required]).toContain(p.id);
  });

  it("never issues a packet while a safetyCritical position is a hole", () => {
    const packet = resolve(b, []);
    const safety = b.grammar.positions.filter((p) => p.safetyCritical).map((p) => p.id);
    expect(safety.length).toBeGreaterThan(0);
    expect(packet.status).toBe("partial");
    expect(packet.requiredOpen).toEqual(expect.arrayContaining(safety));
  });

  it("emits no BOM line or kit whose predicate is unknown, at any stage of narrowing", () => {
    for (const log of [[], [codeEvidence("e1", code)]]) {
      const packet = resolve(b, log);
      for (const l of packet.selection.bom) expect(evaluate(l.appliesWhen, packet.ast)).toBe(true);
      for (const k of packet.selection.kits) expect(evaluate(k.appliesWhen, packet.ast)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// piecePart: resolution goes as far as the parts list cares, and no further.
// ---------------------------------------------------------------------------
describe("piecePart (fixture-tiny): the BOM decides what must be determined", () => {
  it("a position a BOM line chooses by stays required until it is known", () => {
    const packet = resolve(fx, [frag("e1", "size", "20"), frag("e2", "rot", "R")]);
    expect(packet.status).toBe("partial");
    expect(packet.requiredOpen).toContain("seals"); // the shaft seal and both seal kits still hang on it
  });

  it("an optional position no predicate mentions may stay a hole in a resolved packet", () => {
    const packet = resolve(fx, [codeEvidence("e1", "FX 20 C1/10L-V")]);
    expect(packet.status).toBe("resolved");
    expect(isDetermined(packet.ast.ports)).toBe(false);
    expect(packet.replacementCode).toBe("FX 20 C1/10L-V"); // optional holes print as nothing
  });
});

// ---------------------------------------------------------------------------
// cartridgeKit: "resolved when the kit predicate is decidable, even if piece-part
// positions remain holes" (TDD §3.1a).
// ---------------------------------------------------------------------------
describe("cartridgeKit (fixture-vx-1): the kit is the packet", () => {
  it("resolves on the ring and the rotation, with the body and the cover still open", () => {
    const packet = resolve(vx, [frag("e1", "ring", "12"), frag("e2", "rot", "R")]);
    expect(packet.status).toBe("resolved");
    expect(packet.requiredOpen).toEqual([]);
    expect(packet.selection.kits.map((k) => k.partNo)).toEqual(["VX-CK-12", "VX-SK"]);
    expect(holes(packet.ast).sort()).toEqual(["ports", "shaft"]);
    expect(packet.candidateCount).toBe(4);
    // Four piece-part lines cannot be chosen yet — and are held back, not guessed.
    expect(packet.selection.undetermined.bom.map((l) => l.partNo)).toEqual(["VX-BODY-K", "VX-BODY-SP", "VX-COVER-S", "VX-COVER-M"]);
    // No complete code, and that is not a failure: nobody orders this pump by its code.
    expect(packet.replacementCode).toBeNull();
  });

  it("an undecidable kit predicate is exactly what makes a position required", () => {
    const packet = resolve(vx, [frag("e1", "rot", "R")]);
    expect(packet.status).toBe("partial");
    expect(packet.requiredOpen).toEqual(["ring"]);
    expect(packet.selection.undetermined.kits).toHaveLength(3);
    expect(packet.next?.id).toBe("vx-ring-stamp");
  });

  it("the same data as piecePart would still be asking about the body and the cover", () => {
    const packet = resolve(as(vx, "piecePart"), [frag("e1", "ring", "12"), frag("e2", "rot", "R")]);
    expect(packet.status).toBe("partial");
    expect(packet.requiredOpen.sort()).toEqual(["ports", "shaft"]);
  });
});

// ---------------------------------------------------------------------------
// replaceUnit: nothing is rebuilt, so the replacement code *is* the deliverable.
// ---------------------------------------------------------------------------
describe("replaceUnit (fixture-gx-2): the code is the packet", () => {
  it("carries no parts list at all — there is nothing to select", () => {
    expect(gx.bom).toEqual([]);
    expect(gx.kits).toEqual([]);
  });

  it("is never resolved without a code to order", () => {
    const packet = resolve(gx, [frag("e1", "rot", "R")]);
    expect(packet.status).toBe("partial");
    expect(packet.replacementCode).toBeNull();
    expect(packet.requiredOpen.sort()).toEqual(["ports", "shaft", "size"]);
    expect(packet.next?.id).toBe("gx-size-stamp");
  });

  it("resolves when every printed box is determined; the optional one may stay a hole", () => {
    const packet = resolve(gx, [codeEvidence("e1", "GX 08-RKM/2")]);
    expect(packet.status).toBe("resolved");
    expect(packet.replacementCode).toBe("GX 08-RKM/2");
    expect(isDetermined(packet.ast.variant)).toBe(false); // required means "what the printer needs"
    expect(packet.requiredOpen).toEqual([]);
  });

  it("as piecePart the same family would call the whole catalogue resolved with nothing to order", () => {
    const packet = resolve(as(gx, "piecePart"), [frag("e1", "rot", "R")]);
    expect(packet.status).toBe("resolved");
    expect(packet.candidateCount).toBeGreaterThan(1);
    expect(packet.replacementCode).toBeNull(); // the regression the replaceUnit clause exists to stop
  });
});
