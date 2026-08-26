import { describe, expect, it } from "vitest";
import {
  answerEvidence, candidateCount, codeEvidence, compileFacts, diffFacts, evaluate, factsByStatus,
  isDetermined, loadAllFamilies, loadFamily, narrow, openAst, parse, print, provenanceOf, resolve,
} from "@resolver/core";
import type { Ast } from "@resolver/core";
import { Grammar as GrammarSchema } from "@resolver/schemas";
import type { Evidence, FamilyBundle, Grammar } from "@resolver/schemas";

const families = loadAllFamilies("data/families");
const fx = loadFamily("data/families/fixture-tiny");
const charlynn = loadFamily("data/families/danfoss-charlynn-2000-005");

// ---------------------------------------------------------------------------
// F11: every datasheet example is a passing golden test — for every family.
// ---------------------------------------------------------------------------
describe.each(families.map((b) => [b.family.familyId, b] as const))("golden: %s", (_id, b) => {
  it.each(b.grammar.examples.map((e) => [e.code] as const))("parses %s with zero diagnostics", (code) => {
    const r = parse(b.grammar, code);
    expect(r.diagnostics).toEqual([]);
    for (const p of b.grammar.positions) if (!p.optional) expect(isDetermined(r.ast[p.id])).toBe(true);
  });
  it("print∘parse is identity on every example", () => {
    for (const e of b.grammar.examples) {
      const r = parse(b.grammar, e.code);
      const p = print(b.grammar, r.ast);
      expect(p).toEqual({ code: r.normalized });
    }
  });
});

// ---------------------------------------------------------------------------
// Round-trip property: parse(print(ast)) == ast for generated legal ASTs.
// ---------------------------------------------------------------------------
function* legalAsts(g: Grammar, limit: number): Generator<Ast> {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let n = 0; n < limit; n++) {
    const ast: Ast = {};
    for (const p of g.positions) {
      if (p.optional && rnd() < 0.5) { ast[p.id] = { hole: true, domain: [...p.tokens] }; continue; }
      ast[p.id] = { token: p.tokens[Math.floor(rnd() * p.tokens.length)]! };
    }
    yield ast;
  }
}
describe("round-trip property", () => {
  it("parse(print(ast)) reproduces every determined slot (1000 generated ASTs)", () => {
    let n = 0;
    for (const ast of legalAsts(fx.grammar, 1000)) {
      const p = print(fx.grammar, ast);
      if (!("code" in p)) throw new Error("generated AST should print");
      const back = parse(fx.grammar, p.code);
      expect(back.diagnostics).toEqual([]);
      for (const [pid, slot] of Object.entries(ast)) {
        if (isDetermined(slot)) expect((back.ast[pid] as { token: { value: string } }).token.value).toBe(slot.token.value);
      }
      n++;
    }
    expect(n).toBe(1000);
  });
});

// ---------------------------------------------------------------------------
// F2: partial / malformed input yields holes with legal tokens, not errors.
// ---------------------------------------------------------------------------
describe("partial parsing", () => {
  it("reports a hole with the legal domain and resyncs on the next separator", () => {
    const r = parse(fx.grammar, "FX 45 ?/10R-N");
    expect(r.diagnostics.map((d) => d.position)).toEqual(["control"]);
    expect(r.diagnostics[0]!.legal).toEqual(["A", "B", "C1"]);
    expect(isDetermined(r.ast["rev"])).toBe(true);
    expect(isDetermined(r.ast["rot"])).toBe(true);
  });
  it("truncated code reports missing positions", () => {
    const r = parse(fx.grammar, "FX 20");
    expect(r.diagnostics.map((d) => d.message)).toContain("missing Control");
  });
  it("tolerates lowercase and stray spaces", () => {
    const r = parse(fx.grammar, "fx 20 c1 / 10L - VM");
    expect(r.diagnostics).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// F3: constraints. Three-valued evaluation.
// ---------------------------------------------------------------------------
describe("constraints and three-valued expr", () => {
  it("evaluates unknown against a hole, true/false against a token", () => {
    const ast = openAst(fx.grammar);
    expect(evaluate({ eq: ["size", "20"] }, ast)).toBe("unknown");
    expect(evaluate({ eq: ["size", "20"] }, { ...ast, size: { token: fx.grammar.positions[1]!.tokens[1]! } })).toBe(true);
    expect(evaluate({ in: ["size", ["10", "45"]] }, { ...ast, size: { token: fx.grammar.positions[1]!.tokens[1]! } })).toBe(false);
  });
  it("attr comparisons work on numeric token attributes", () => {
    const ast = { ...openAst(fx.grammar), size: { token: fx.grammar.positions[1]!.tokens[2]! } }; // 45
    expect(evaluate({ attr: ["size", "displacementCc", "gte", 40] }, ast)).toBe(true);
  });
  it("positive: C1 with size 20 is legal", () => {
    expect(narrow(fx.grammar, [codeEvidence("e", "FX 20 C1/10R-N")]).violations).toEqual([]);
  });
  it("negative: C1 with size 10 is a violation, never silently accepted", () => {
    const r = narrow(fx.grammar, [codeEvidence("e", "FX 10 C1/10R-N")]);
    expect(r.violations).toContain("c1-needs-size");
    expect(resolve(fx, [codeEvidence("e", "FX 10 C1/10R-N")]).status).toBe("partial");
  });
  it("propagates: knowing control=C1 removes size 10 from the domain", () => {
    const r = narrow(fx.grammar, [{ id: "e", kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: ["control", "C1"] } }]);
    const size = r.ast["size"]!;
    expect(isDetermined(size) ? [] : size.domain.map((t) => t.value)).toEqual(["20", "45"]);
  });
});

// ---------------------------------------------------------------------------
// F4, F13: narrowing sequence, required set, safety-critical first.
// ---------------------------------------------------------------------------
describe("fail-narrow", () => {
  it("resolves only as far as the repair requires; asks safety-critical first", () => {
    const step0 = resolve(fx, []);
    expect(step0.status).toBe("partial");
    expect(step0.candidateCount).toBe(1 * 3 * 3 * 1 * 2 * 2 * 2);
    // rotation is safety-critical: it must be asked first regardless of domain sizes.
    expect(step0.next?.id).toBe("shaft-rotation");

    const log1 = [answerEvidence("a1", step0.next!, "Clockwise")];
    const step1 = resolve(fx, log1);
    expect(step1.requiredOpen.sort()).toEqual(["seals", "size"]); // control is NOT required: no BOM depends on it
    expect(step1.next?.id).toBe("size-stamp"); // larger remaining domain (3) beats seals (2)

    const log2 = [...log1, answerEvidence("a2", step1.next!, "45")];
    const step2 = resolve(fx, log2);
    expect(step2.next?.id).toBe("seal-color");

    const log3 = [...log2, answerEvidence("a3", step2.next!, "Black")];
    const step3 = resolve(fx, log3);
    expect(step3.status).toBe("resolved"); // control and ports remain holes, and that's fine
    expect(step3.selection.undetermined.bom).toEqual([]);
    expect(step3.selection.bom.map((l) => l.partNo).sort()).toEqual(["FX-BRG", "FX-HSG-45", "FX-SEAL-N", "FX-VP-R"]);
    expect(step3.replacementCode).toBeNull(); // can't print with a required hole (control)
  });

  it("never issues a resolved packet while a safety-critical position is a hole (F13)", () => {
    // Everything the BOM needs is known except rotation; the valve plate depends on it anyway,
    // but make the point independently: pin the BOM-relevant positions and leave rot open.
    const log: Evidence[] = [
      { id: "s", kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: ["size", "10"] } },
      { id: "z", kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: ["seals", "N"] } },
    ];
    const pkt = resolve(fx, log);
    expect(pkt.status).toBe("partial");
    expect(pkt.requiredOpen).toContain("rot");
    expect(pkt.selection.bom.map((l) => l.partNo)).not.toContain("FX-VP-R");
    expect(pkt.selection.bom.map((l) => l.partNo)).not.toContain("FX-VP-L");
  });

  it("retraction in the append-only log recomputes everything", () => {
    const d = fx.discriminators[0]!;
    const log = [answerEvidence("a1", d, "Clockwise"), { id: "r1", kind: "discriminatorAnswer" as const, source: "manual" as const, confidence: 1, implies: { always: true } as const, retracts: "a1" }];
    const pkt = resolve(fx, log);
    expect(isDetermined(pkt.ast["rot"])).toBe(false);
    expect(pkt.evidenceTrail).toEqual([]);
  });

  it("cartridgeKit paradigm is resolved when the kit is decidable", () => {
    const kitFam: FamilyBundle = { ...fx, family: { ...fx.family, repairParadigm: "cartridgeKit" } };
    const d = fx.discriminators[0]!;
    // rot (safety) + seals (kit predicate) is enough; size stays open.
    const pkt = resolve(kitFam, [answerEvidence("a1", d, "Clockwise"), answerEvidence("a2", fx.discriminators[1]!, "Black")]);
    expect(pkt.status).toBe("resolved");
    expect(pkt.selection.kits.map((k) => k.partNo)).toEqual(["FX-SK-N"]);
  });
});

// ---------------------------------------------------------------------------
// Fact store: provenance is a query; revision diff is set difference.
// ---------------------------------------------------------------------------
describe("fail-narrow on attribute discriminators (Char-Lynn 2000)", () => {
  // Every Char-Lynn discriminator targets the one `product` position and splits it by attribute
  // (mounting, shaft, ports, displacement). An answered one must never be asked again.
  it("never repeats a question and converges on one product number", () => {
    const log: Evidence[] = [];
    const asked: string[] = [];
    for (let step = 0; step < 10; step++) {
      const pkt = resolve(charlynn, log);
      if (pkt.status === "resolved") break;
      expect(pkt.next).not.toBeNull();
      expect(asked).not.toContain(pkt.next!.id);
      asked.push(pkt.next!.id);
      log.push(answerEvidence(`a${step}`, pkt.next!, pkt.next!.answers[0]!.label));
    }
    const final = resolve(charlynn, log);
    expect(final.status).toBe("resolved");
    expect(final.candidateCount).toBe(1);
    expect(asked.length).toBeLessThanOrEqual(4);
    expect(final.replacementCode).toMatch(/^10[456]-\d{4}-005$/);
  });

  it("after the mounting is known, the mounting question is spent", () => {
    const mounting = charlynn.discriminators.find((d) => d.id === "mounting")!;
    const pkt = resolve(charlynn, [answerEvidence("m", mounting, "Wheel motor (4-bolt)")]);
    expect(pkt.next?.id).not.toBe("mounting");
    expect(pkt.candidateCount).toBe(80); // 10 wheel-motor rows × 8 displacements
  });

  it("a full product number resolves to that design's parts", () => {
    const pkt = resolve(charlynn, [codeEvidence("e", "105-1005-005")]);
    expect(pkt.status).toBe("resolved");
    expect(pkt.selection.bom.map((l) => l.partNo)).toEqual(expect.arrayContaining(["8536", "7404-5", "14392-6", "14163", "21371-5", "8789-5", "8433", "14384-9", "8355"]));
    expect(pkt.selection.bom.map((l) => l.partNo)).not.toContain("8537"); // flange housing
    expect(pkt.selection.kits.map((k) => k.partNo).sort()).toEqual(["61247", "61252"]);
  });
});

describe("fact store", () => {
  it("every fact carries provenance and provenance is queryable per entity", () => {
    const fs = compileFacts(fx);
    expect(fs.facts.length).toBeGreaterThan(50);
    expect(provenanceOf(fs, "bom:12:FX-VP-R")[0]?.status).toBe("validated");
    expect(factsByStatus(fs, "placeholder")).toEqual([]);
  });
  it("revision diff surfaces exactly what changed", () => {
    const rev2: FamilyBundle = {
      ...fx,
      family: { ...fx.family, familyId: "fixture-tiny-20", revision: "20", supersedes: "fixture-tiny" },
      grammar: { ...fx.grammar, familyId: "fixture-tiny-20", version: "2" },
      bom: fx.bom.map((l) => (l.partNo === "FX-BRG" ? { ...l, partNo: "FX-BRG-2", desc: "Bearing, updated" } : l)),
    };
    const d = diffFacts(compileFacts(fx), compileFacts(rev2));
    expect(d.removed.some((f) => f.e === "bom:20:FX-BRG")).toBe(true);
    expect(d.added.some((f) => f.e === "bom:20:FX-BRG-2")).toBe(true);
    expect(d.added.some((f) => f.a === "supersedes" && f.v === "fixture-tiny")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Schema gate: validated provenance requires a validator; predicates must reference real tokens.
// ---------------------------------------------------------------------------
describe("schema gates", () => {
  it("candidateCount on the open AST is the product of domains", () => {
    expect(candidateCount(openAst(fx.grammar))).toBe(72);
  });
});

// ---------------------------------------------------------------------------
// Optional positions whose absence is a value. A type-code row printed "(without code)"
// is a token with value "": absent is determined, with its own meaning and provenance,
// never a hole that multiplies the candidate count (a Rexroth version prefix, a
// connector suffix). A position that is merely unprinted — meaning unknown — stays a hole.
// ---------------------------------------------------------------------------
const prov = fx.grammar.provenance;
const tok = (value: string, meaning: string) => ({ value, meaning, attrs: {}, provenance: prov });
const absentGrammar: Grammar = GrammarSchema.parse({
  familyId: "fixture-absent", version: "1", provenance: prov,
  positions: [
    { id: "version", label: "Version", optional: true, tokens: [tok("", "Standard version (without code)"), tok("E", "HF fluids"), tok("H", "High-speed")] },
    { id: "unit", label: "Unit", tokens: [tok("FX", "Fixture")] },
    { id: "size", label: "Size", separatorBefore: " ", tokens: [tok("10", "10 cc"), tok("20", "20 cc")] },
    { id: "rot", label: "Rotation", separatorBefore: "/", tokens: [tok("R", "cw"), tok("L", "ccw")] },
    { id: "connector", label: "Connector", optional: true, tokens: [tok("", "Without connector (no code)"), tok("H", "Hirschmann")] },
  ],
  examples: [{ code: "FX 10/R" }, { code: "EFX 20/LH" }],
});
const valueOf = (s: Ast[string] | undefined): string | null => (s && isDetermined(s) ? s.token.value : null);

describe("absent-as-value optional positions", () => {
  it("a code without the optional prefix and suffix is fully determined: one candidate, not four", () => {
    const r = parse(absentGrammar, "FX 10/R");
    expect(r.diagnostics).toEqual([]);
    expect(valueOf(r.ast.version)).toBe("");
    expect(valueOf(r.ast.connector)).toBe("");
    expect(candidateCount(r.ast)).toBe(1);
    expect(print(absentGrammar, r.ast)).toEqual({ code: "FX 10/R" });
  });
  it("a printed token wins over the empty one, at either end", () => {
    const r = parse(absentGrammar, "EFX 20/LH");
    expect(r.diagnostics).toEqual([]);
    expect(valueOf(r.ast.version)).toBe("E");
    expect(valueOf(r.ast.connector)).toBe("H");
    expect(print(absentGrammar, r.ast)).toEqual({ code: "EFX 20/LH" });
  });
  it("truncated input leaves the trailing optional position a hole — absence is not assumed", () => {
    const r = parse(absentGrammar, "FX 10");
    expect(r.diagnostics.map((d) => d.position)).toEqual(["rot"]);
    expect(isDetermined(r.ast.connector)).toBe(false);
    expect(valueOf(r.ast.version)).toBe("");
  });
  it("narrowing keeps absence in the open domain and collapses it on a code", () => {
    expect(candidateCount(openAst(absentGrammar))).toBe(3 * 1 * 2 * 2 * 2);
    const { ast } = narrow(absentGrammar, [codeEvidence("e1", "FX 10/R")]);
    expect(candidateCount(ast)).toBe(1);
    expect(resolve({ ...fx, family: { ...fx.family, familyId: "fixture-absent" }, grammar: absentGrammar, bom: [], kits: [], procedures: [], discriminators: [] }, [codeEvidence("e1", "FX 10/R")]).candidateCount).toBe(1);
  });
  it("a separator before a run of no-code boxes is printed once, before the first box that prints", () => {
    // The Rexroth WE shape: "/" before the spring-return box that usually has no code, and one "/"
    // before the optional tail; a tail token with its own separator ("/62", " SO407") replaces it.
    const group: Grammar = GrammarSchema.parse({
      familyId: "fixture-group", version: "1", provenance: prov,
      positions: [
        { id: "unit", label: "Unit", tokens: [tok("WE", "Directional valve")] },
        { id: "spring", label: "Spring return", separatorBefore: "/", optional: true, tokens: [tok("", "With spring return (no code)"), tok("OF", "Detent")] },
        { id: "sol", label: "Solenoid", tokens: [tok("E", "Wet-pin solenoid")] },
        { id: "seals", label: "Seals", separatorBefore: "/", optional: true, tokens: [tok("", "NBR (no code)"), tok("V", "FKM")] },
        { id: "locating", label: "Locating hole", separatorBefore: "/", optional: true, tokens: [tok("", "Without (no code)"), tok("62", "With locating hole")] },
        { id: "special", label: "Special version", separatorBefore: " ", optional: true, tokens: [tok("", "Standard (no code)"), tok("SO407", "Reduced power")] },
      ],
      examples: [],
    });
    for (const code of ["WE/E", "WE/OFE", "WE/E/V", "WE/E/62", "WE/E/V/62", "WE/OFE/V/62 SO407", "WE/E SO407"]) {
      const r = parse(group, code);
      expect(r.diagnostics, code).toEqual([]);
      expect(print(group, r.ast), code).toEqual({ code });
    }
    // Spaces and a doubled separator on a nameplate transcription still parse to the same code.
    expect(print(group, parse(group, "WE / E / V").ast)).toEqual({ code: "WE/E/V" });
    expect(print(group, parse(group, "WE/E//62").ast)).toEqual({ code: "WE/E/62" });
  });
  it("typographic dashes normalize to the nameplate's hyphen-minus", () => {
    const r = parse(fx.grammar, "FX 10 A/10R\u2013N");
    expect(r.diagnostics).toEqual([]);
    expect(r.normalized).toBe("FX 10 A/10R-N");
  });
  it("the schema refuses an empty token on a non-optional position", () => {
    const bad = { ...absentGrammar, positions: absentGrammar.positions.map((p) => (p.id === "version" ? { ...p, optional: false } : p)) };
    expect(GrammarSchema.safeParse(bad).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Completeness: what a code text claims about its own extent (Sprint 6.1 findings).
//
// `parse` used to read every input as a whole code, so an optional position with nothing
// printed at it settled on its "(without code)" token — absence as a *value*. Right for a
// datasheet example or a code typed off a plate in hand; wrong for a photograph clipped at
// the frame edge, where the text stopping is a fact about the reading, not about the unit.
// ---------------------------------------------------------------------------
describe("completeness of a code text", () => {
  it("a whole code settles its trailing absences; the same text read partially does not", () => {
    const asWhole = parse(absentGrammar, "FX 10/R");
    expect(valueOf(asWhole.ast.connector)).toBe("");

    const asRead = parse(absentGrammar, "FX 10/R", { complete: false });
    expect(isDetermined(asRead.ast.connector)).toBe(false);
    // Everything the reading did reach is untouched.
    expect(valueOf(asRead.ast.version)).toBe("");
    expect(valueOf(asRead.ast.size)).toBe("10");
    expect(valueOf(asRead.ast.rot)).toBe("R");
  });

  it("says once why the tail is open, rather than a diagnostic per position", () => {
    const r = parse(absentGrammar, "FX 10/R", { complete: false });
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]!.position).toBe("connector");
    expect(r.diagnostics[0]!.message).toMatch(/not read to its end/);
  });

  it("complete is the default, so every existing caller and stored log entry reads as whole", () => {
    expect(parse(absentGrammar, "FX 10/R").ast).toEqual(parse(absentGrammar, "FX 10/R", { complete: true }).ast);
    const noField = { id: "e", kind: "codeText", source: "manual", confidence: 1, implies: { always: true }, raw: "FX 10/R" } satisfies Evidence;
    expect(valueOf(narrow(absentGrammar, [noField]).ast.connector)).toBe("");
  });

  it("evidence carries the claim: an incomplete read narrows to more than one candidate", () => {
    expect(narrow(absentGrammar, [codeEvidence("e", "FX 10/R")]).ast.connector).toEqual({ token: expect.objectContaining({ value: "" }) });
    const partial = narrow(absentGrammar, [codeEvidence("e", "FX 10/R", "ocr", false)]);
    expect(isDetermined(partial.ast.connector)).toBe(false);
    expect(candidateCount(partial.ast)).toBe(2);
  });

  it("print refuses a hole where absence is a value, and still prints one where it is not", () => {
    // `connector` carries a "(without connector)" token, so an open slot could print either way.
    const open: Ast = { ...parse(absentGrammar, "FX 10/R").ast, connector: { hole: true, domain: [...absentGrammar.positions[4]!.tokens] } };
    expect(print(absentGrammar, open)).toEqual({ error: "holes", holes: ["connector"] });
    // `ports` on fixture-tiny has no such token: a hole there means the box was simply omitted.
    const tiny = parse(fx.grammar, "FX 10 A/10R-N");
    expect(isDetermined(tiny.ast.ports)).toBe(false);
    expect(print(fx.grammar, tiny.ast)).toEqual({ code: "FX 10 A/10R-N" });
  });
});

// ---------------------------------------------------------------------------
// Coverage: the other half of the same finding. A grammar with no box for part of the code
// describes a catalogue unit; this one departs from the catalogue in a way nothing here sees.
// ---------------------------------------------------------------------------
describe("code text the grammar cannot account for", () => {
  const a10 = loadFamily("data/families/rexroth-a10vso-31");
  const special = "A10VSO45DFR1/31R-PPA12N00-SO405";

  it("reports the unaccounted tail rather than parsing around it", () => {
    expect(parse(a10.grammar, special).unaccounted).toBe("-SO405");
    expect(parse(a10.grammar, "A10VSO45DFR1/31R-PPA12N00").unaccounted).toBe("");
  });

  it("withholds the packet and refuses to reprint the code", () => {
    // An SO number is the factory's record that the unit departs from the catalogue build —
    // exactly the kind of fact that decides whether a seal kit fits.
    const packet = resolve(a10, [codeEvidence("e1", special)]);
    expect(packet.unaccounted).toEqual(["-SO405"]);
    expect(packet.status).toBe("partial");
    expect(packet.replacementCode).toBeNull();
  });

  it("every position it could read is still read", () => {
    const packet = resolve(a10, [codeEvidence("e1", special)]);
    expect(valueOf(packet.ast.size)).toBe("45");
    expect(valueOf(packet.ast.series)).toBe("31");
  });
});

// ---------------------------------------------------------------------------
// The second Sprint 6.1 finding: a faithful transcription scored worse than a tidied one.
//
// `OCR_INSTRUCTIONS` tells the model to transcribe spacing as printed, and it does. Brueninghaus-era
// A10VSO plates set the code in spaced groups, and Char-Lynn plates stamp the product number with
// spaces where the parts list prints hyphens — so positions that were perfectly legible in the
// photograph came back as holes, and the bench asked questions it already had answers to.
// The fix is grammar data, not a tidier prompt: teaching the model to edit what it sees is exactly
// what the transcription rules exist to prevent.
// ---------------------------------------------------------------------------
describe("punctuationOptional: a nameplate's spacing is the stamping machine's, not the catalogue's", () => {
  const a10 = loadFamily("data/families/rexroth-a10vso-31");
  const ch = loadFamily("data/families/danfoss-charlynn-2000-005");

  it("reads the spaced groups a plate prints, as the same code as the catalogue's spelling", () => {
    // 02-a10vso-18-worn.jpg and 06-charlynn-1044.jpg, transcribed character for character.
    for (const [b, plate, catalogue] of [
      [a10, "A10VSO 18 DFR1/31 R-PPA 12 N 00", "A10VSO 18 DFR1/31R-PPA12N00"],
      [ch, "104 1044 005", "104-1044-005"],
    ] as const) {
      const asStamped = parse(b.grammar, plate);
      expect(asStamped.diagnostics, plate).toEqual([]);
      expect(asStamped.ast, plate).toEqual(parse(b.grammar, catalogue).ast);
      expect(candidateCount(asStamped.ast), plate).toBe(1);
    }
  });

  it("prints the catalogue's spelling back, whatever the plate stamped", () => {
    expect(print(ch.grammar, parse(ch.grammar, "104 1044 005").ast)).toEqual({ code: "104-1044-005" });
    expect(print(ch.grammar, parse(ch.grammar, "1041044005").ast)).toEqual({ code: "104-1044-005" });
  });

  it("tolerates the spelling, never the content: a misread character still opens its position", () => {
    // The same plate's real defect — the leading zero of "005" read as C. Spacing is forgiven; C is not.
    const r = parse(ch.grammar, "104 1044 C05");
    expect(isDetermined(r.ast.product)).toBe(true);
    expect(isDetermined(r.ast.design)).toBe(false);
  });

  it("is off by default, so a family that has not asked for it matches strictly", () => {
    expect(fx.grammar.normalize.punctuationOptional).toBe(false);
    const loose: Grammar = { ...ch.grammar, normalize: { ...ch.grammar.normalize, punctuationOptional: false } };
    expect(parse(loose, "104 1044 005").diagnostics.length).toBeGreaterThan(0);
  });
});
