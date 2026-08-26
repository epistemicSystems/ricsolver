import { describe, expect, it } from "vitest";
import { answerEvidence, codeEvidence, isDetermined, loadFamily, parse, print, resolve } from "@resolver/core";
import type { Evidence } from "@resolver/schemas";

/**
 * Rexroth WE 6 /6X — the second real paradigm (plan Sprint 5.1): `valveService`, a 21-box code with
 * group separators and an optional tail, and the spool symbol as the first safety-critical position
 * of a real family. The data sheet prints no complete code, so the codes below are legal compositions
 * over its tables — deliberately wider than what is sold, to exercise shapes the catalogue has no example
 * of. The goldens proper live in `grammar.examples`: eleven real ordering codes quoted from Rexroth's own
 * product pages (`sources/README.md`), round-tripped by `tests/core.test.ts`.
 */
const we = loadFamily("data/families/rexroth-4we-6x");
const frag = (id: string, pid: string, value: string): Evidence => ({ id, kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: [pid, value] } });

describe("rexroth-4we-6x: the code shape", () => {
  it("round-trips the printed forms: group slash before the solenoid, and one before the optional tail", () => {
    for (const code of [
      "4WE 6 D6X/EG24N9K4",
      "4WE 6 D6X/OFEG24N9K4",
      "3WE 6 A6X/EG24N9K4",
      "4WE 6 J6X/EG24N9K4/V",
      "4WE 6 EA6X/EG24N9K4/62",
      "4WE 6 D6X/EG24N9K4QMAG24",
      "4WE 6 E736X/EG24N9K4/A12",
      "4WE 6 D6X/EW230N9K4",
      "4WE 6 D6X/EG24N9J3K4",
      "4WE 6 D6X/EG24N9K4=CSA",
      "4WE 6 D6X/EG24N9K4=UR",
      "4WE 6 D6X/EG24N9K4/B10T06V/62 SO407",
      "4WE 6 E1-6X/EG24N9K4",
    ]) {
      const r = parse(we.grammar, code);
      expect(r.diagnostics, code).toEqual([]);
      expect(print(we.grammar, r.ast), code).toEqual({ code });
    }
  });

  it("accepts the unspaced nameplate form and prints the data sheet's spacing", () => {
    const r = parse(we.grammar, "4WE6D6X/EG24N9K4");
    expect(r.diagnostics).toEqual([]);
    expect(print(we.grammar, r.ast)).toEqual({ code: "4WE 6 D6X/EG24N9K4" });
  });

  it("a standard valve decodes to one candidate: every no-code box is a determined absence", () => {
    const packet = resolve(we, [codeEvidence("e1", "4WE 6 D6X/EG24N9K4")]);
    expect(packet.candidateCount).toBe(1);
    expect(packet.violations).toEqual([]);
    expect(packet.status).toBe("resolved");
    expect(packet.replacementCode).toBe("4WE 6 D6X/EG24N9K4");
  });

  it("the availability tables and footnotes are constraints, never silently accepted", () => {
    // K4 is not available with 26 V (p. 5); OF only with symbols A, C, D (p. 10); N5 not for SO407 (p. 2, footnote 4).
    expect(resolve(we, [codeEvidence("e1", "4WE 6 D6X/EG26N9K4")]).violations).toContain("connection-K4-voltages");
    expect(resolve(we, [codeEvidence("e1", "4WE 6 J6X/OFEG24N9K4")]).violations).toContain("spring-OF-requires-symbol");
    expect(resolve(we, [codeEvidence("e1", "4WE 6 D6X/EG24N5K4 SO407")]).violations).toContain("override-N5-excludes-special");
    for (const bad of ["4WE 6 D6X/EG26N9K4", "4WE 6 J6X/OFEG24N9K4"]) expect(resolve(we, [codeEvidence("e1", bad)]).status).toBe("partial");
  });

  it("knowing the voltage prunes the connectors (contrapositive propagation)", () => {
    const packet = resolve(we, [frag("e1", "voltage", "G26")]);
    const slot = packet.ast.connection!;
    expect(isDetermined(slot)).toBe(false);
    if (!isDetermined(slot)) expect(slot.domain.map((t) => t.value).sort()).toEqual(["C4", "K40", "K4K"]);
  });
});

describe("rexroth-4we-6x: valveService and the safety-critical spool", () => {
  it("never issues a packet while the spool symbol is a hole, and asks about it first", () => {
    const partial = resolve(we, [codeEvidence("e1", "4WE 6 ?6X/EG24N9K4")]);
    expect(partial.status).toBe("partial");
    expect(partial.requiredOpen).toContain("symbol");
    expect(partial.next?.targets).toContain("symbol");

    // Two solenoids narrows the spool set but does not determine it: still no packet.
    const solenoids = we.discriminators.find((d) => d.id === "solenoids")!;
    const narrowed = resolve(we, [codeEvidence("e1", "4WE 6 ?6X/EG24N9K4"), answerEvidence("e2", solenoids, "Two solenoids")]);
    expect(narrowed.status).toBe("partial");
    expect(narrowed.candidateCount).toBeLessThan(partial.candidateCount);
    expect(narrowed.requiredOpen).toContain("symbol");

    // Only a determined symbol resolves it.
    const resolved = resolve(we, [codeEvidence("e1", "4WE 6 ?6X/EG24N9K4"), frag("e3", "symbol", "D")]);
    expect(resolved.status).toBe("resolved");
    expect(resolved.replacementCode).toBe("4WE 6 D6X/EG24N9K4");
  });

  it("from the family alone, the first question targets the spool (safety first) rather than the largest domain", () => {
    const packet = resolve(we, [{ id: "e1", kind: "familyGuess", source: "manual", confidence: 1, implies: { always: true }, raw: we.family.familyId }]);
    expect(packet.status).toBe("partial");
    expect(packet.next?.targets).toContain("symbol");
  });

  it("a BOM line whose predicate is unknown goes to undetermined, never to the parts list", () => {
    // The mating-connector lines select on `connection`; with a symbol and voltage only, they cannot be emitted.
    const packet = resolve(we, [frag("e1", "symbol", "D"), frag("e2", "voltage", "G24")]);
    const emitted = packet.selection.bom.filter((l) => l.itemNo === "10");
    expect(emitted).toEqual([]);
  });
});

/**
 * The Sprint 6.1 finding, as a test. `06-paint.jpg` read `4WE 6 D6X/E?` off a plate whose tail was
 * under overspray, and the engine — not the camera — turned the missing tail into a positive claim:
 * every optional box past the end settled on its "(without code)" token. A truncation that lands
 * where only optional boxes remain therefore parses clean, reports `resolved` with one candidate and
 * zero diagnostics, drops the locking pin, and prints a replacement code that is not this valve's.
 * On a `valveService` family that code *is* the deliverable. See `docs/ocr-accuracy.md`.
 */
describe("rexroth-4we-6x: a code whose tail was not read", () => {
  const truncated = "4WE 6 E6X/EG24N9K4";
  const whole = "4WE 6 E6X/EG24N9K4/62";

  it("read as a whole code, the absent tail is a value — this is the behaviour to keep", () => {
    const packet = resolve(we, [codeEvidence("e1", truncated)]);
    expect(packet.status).toBe("resolved");
    expect(packet.ast.locating).toEqual({ token: expect.objectContaining({ value: "" }) });
    expect(packet.replacementCode).toBe(truncated);
  });

  it("read off a photograph that may have clipped it, the tail stays open instead of claiming absence", () => {
    const packet = resolve(we, [codeEvidence("e1", truncated, "ocr", false)]);
    expect(packet.status).toBe("partial");
    expect(isDetermined(packet.ast.locating!)).toBe(false);
    // The two valves differ only past the truncation, so a partial read must not choose between them.
    expect(packet.candidateCount).toBeGreaterThan(1);
  });

  it("the locking pin the /62 valve needs goes to undetermined, never silently off the list", () => {
    const pin = "R900005694";
    const partsOf = (p: ReturnType<typeof resolve>) => p.selection.bom.map((l) => l.partNo);
    expect(partsOf(resolve(we, [codeEvidence("e1", whole)]))).toContain(pin);
    // The defect: read as complete, the pin vanishes with nothing to show for it.
    expect(partsOf(resolve(we, [codeEvidence("e1", truncated)]))).not.toContain(pin);

    const partial = resolve(we, [codeEvidence("e1", truncated, "ocr", false)]);
    expect(partsOf(partial)).not.toContain(pin);
    expect(partial.selection.undetermined.bom.map((l) => l.partNo)).toContain(pin);
    expect(partial.requiredOpen).toContain("locating");
  });

  it("no replacement code is printed for a valve whose code was not read to its end", () => {
    expect(resolve(we, [codeEvidence("e1", truncated, "ocr", false)]).replacementCode).toBeNull();
  });

  it("a partial read still delivers every box it did read — only the tail past it is withheld", () => {
    // `/62` was on the plate and was read, so the locking pin is on the list. What follows `/62`
    // was not read, so the special-version box stays open and no code is printed. This is why the
    // confirm step matters: a technician who can see the code ends there says so, and it resolves.
    const partial = resolve(we, [codeEvidence("e1", whole, "ocr", false)]);
    expect(partial.selection.bom.map((l) => l.partNo)).toContain("R900005694");
    expect(isDetermined(partial.ast.special!)).toBe(false);
    expect(partial.replacementCode).toBeNull();

    const confirmed = resolve(we, [codeEvidence("e1", whole, "ocr", true)]);
    expect(confirmed.status).toBe("resolved");
    expect(confirmed.replacementCode).toBe(whole);
  });
});
