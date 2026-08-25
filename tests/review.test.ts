import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadDiagram, loadFamily } from "@resolver/core";
import { FamilyBundle, checkBundle } from "@resolver/schemas";
import {
  applyReview, carryArrayValidations, carryGrammarValidations, carryObjectValidation, listReviewRows,
  type FamilyFiles, type ReviewDecision,
} from "@resolver/schemas/review";

const DIR = "data/families/danfoss-charlynn-2000-005";
const bundle = loadFamily(DIR);
const diagram = loadDiagram(DIR, bundle);

/** The raw JSON exactly as it sits on disk — applyReview works on this, never on parsed copies. */
function rawFiles(dir: string): FamilyFiles {
  const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown;
  return {
    family: read("family.json"),
    grammar: read("grammar.json"),
    bom: read("bom.json"),
    kits: read("kits.json"),
    procedures: read("procedures.json"),
    discriminators: read("discriminators.json"),
    diagram: read("diagram.json"),
  };
}

/** Knock every row back to draft in memory: these tests never depend on real curation state. */
function draftify<T>(x: T): T {
  const clone = structuredClone(x);
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const r = v as Record<string, unknown>;
    if (r.provenance && typeof r.provenance === "object") {
      const p = r.provenance as Record<string, unknown>;
      p.status = "draft";
      delete p.validatedBy;
      delete p.validatedAt;
    }
    Object.values(r).forEach(walk);
  };
  walk(clone);
  return clone;
}

const files = draftify(rawFiles(DIR));
const AT = "2026-08-25T12:00:00.000Z";
const provOf = (x: unknown): Record<string, unknown> => (x as { provenance: Record<string, unknown> }).provenance;

// ---------------------------------------------------------------------------
// listReviewRows: one row per provenance-carrying entity, unique refs.
// ---------------------------------------------------------------------------
describe("listReviewRows", () => {
  const rows = listReviewRows(bundle, diagram);

  it("lists every provenance-carrying row exactly once", () => {
    const tokenCount = bundle.grammar.positions.reduce((n, p) => n + p.tokens.length, 0);
    const expected =
      2 + // family.json + grammar.json documents
      tokenCount +
      bundle.grammar.constraints.length +
      bundle.bom.length +
      bundle.kits.length +
      bundle.procedures.length +
      bundle.discriminators.length +
      1; // diagram.json
    expect(rows).toHaveLength(expected);
    expect(new Set(rows.map((r) => r.ref)).size).toBe(rows.length);
  });

  it("every Char-Lynn row carries a source locator, and a validated row carries who and when", () => {
    for (const r of rows) {
      expect(r.provenance.locator.length).toBeGreaterThan(0);
      if (r.provenance.status === "validated") {
        expect(r.provenance.validatedBy).toBeTruthy();
        expect(r.provenance.validatedAt).toBeTruthy();
      }
    }
  });
});

// ---------------------------------------------------------------------------
// applyReview: accept → validated with validatedBy/At; the result still validates.
// ---------------------------------------------------------------------------
describe("applyReview", () => {
  const accept = (ref: string, expect_: string): ReviewDecision => ({ ref, expect: expect_, action: "accept" });

  it("accepting rows sets validated provenance on a clone and leaves the input untouched", () => {
    const out = applyReview(files, {
      reviewer: "bench",
      validatedAt: AT,
      decisions: [
        accept("kit/seal-kit", "seal-kit"),
        accept("token/product/104-1001", "104-1001"),
        accept("bom/0", "1 · 9121-1"),
        accept("family", "danfoss-charlynn-2000-005"),
      ],
    });
    expect(out.errors).toEqual([]);
    expect(out.accepted).toBe(4);

    const kit = (out.files.kits as unknown[]).find((k) => (k as { kitId: string }).kitId === "seal-kit");
    expect(provOf(kit)).toMatchObject({ status: "validated", validatedBy: "bench", validatedAt: AT });
    expect(provOf(out.files.family)).toMatchObject({ status: "validated", validatedBy: "bench" });
    // Input untouched: the review clones before it mutates.
    const original = (files.kits as unknown[]).find((k) => (k as { kitId: string }).kitId === "seal-kit");
    expect(provOf(original).status).toBe("draft");
    // The outcome still passes the same checks pnpm validate runs.
    const parsed = FamilyBundle.safeParse(out.files);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(checkBundle(parsed.data)).toEqual([]);
  });

  it("a reject is a finding, never a mutation", () => {
    const out = applyReview(files, {
      reviewer: "bench",
      validatedAt: AT,
      decisions: [{ ref: "bom/0", expect: "1 · 9121-1", action: "reject", note: "qty reads 2 in my print" }],
    });
    expect(out.errors).toEqual([]);
    expect(out.accepted).toBe(0);
    expect(out.findings).toEqual([{ ref: "bom/0", expect: "1 · 9121-1", note: "qty reads 2 in my print" }]);
    expect(provOf((out.files.bom as unknown[])[0]).status).toBe("draft");
  });

  it("refuses: no reviewer, stale expect, unknown ref, duplicate ref", () => {
    expect(applyReview(files, { reviewer: " ", validatedAt: AT, decisions: [accept("family", "danfoss-charlynn-2000-005")] }).errors).toContain(
      "accepting rows requires a reviewer (validatedBy)",
    );
    expect(applyReview(files, { reviewer: "b", validatedAt: AT, decisions: [accept("bom/0", "1 · 999")] }).errors[0]).toMatch(/row changed underneath/);
    expect(applyReview(files, { reviewer: "b", validatedAt: AT, decisions: [accept("kit/nope", "nope")] }).errors[0]).toMatch(/no such row/);
    const dup = applyReview(files, {
      reviewer: "b",
      validatedAt: AT,
      decisions: [accept("kit/seal-kit", "seal-kit"), accept("kit/seal-kit", "seal-kit")],
    });
    expect(dup.errors[0]).toMatch(/duplicate/);
  });

  it("refuses to validate what is already validated or still a placeholder", () => {
    const validated = applyReview(files, { reviewer: "b", validatedAt: AT, decisions: [accept("family", "danfoss-charlynn-2000-005")] }).files;
    expect(applyReview(validated, { reviewer: "b", validatedAt: AT, decisions: [accept("family", "danfoss-charlynn-2000-005")] }).errors[0]).toMatch(
      /already validated/,
    );
    const withPlaceholder = structuredClone(files);
    provOf(withPlaceholder.family).status = "placeholder";
    expect(
      applyReview(withPlaceholder, { reviewer: "b", validatedAt: AT, decisions: [accept("family", "danfoss-charlynn-2000-005")] }).errors[0],
    ).toMatch(/placeholder cannot be validated/);
  });
});

// ---------------------------------------------------------------------------
// Carry-over: regenerating a family keeps validation on unchanged rows only.
// ---------------------------------------------------------------------------
describe("carry-over on regenerate", () => {
  const validate = (row: unknown) => {
    const p = provOf(row);
    p.status = "validated";
    p.validatedBy = "bench";
    p.validatedAt = AT;
  };

  it("array rows: unchanged content keeps validation; changed content drops to draft", () => {
    const prev = structuredClone(files.bom) as unknown[];
    validate(prev[0]);
    validate(prev[1]);
    const next = structuredClone(files.bom) as unknown[]; // what a re-run of the generator emits
    (next[1] as { qty: number }).qty = 99; // the generator's tables changed for this row
    carryArrayValidations(prev, next);
    expect(provOf(next[0])).toMatchObject({ status: "validated", validatedBy: "bench", validatedAt: AT });
    expect(provOf(next[1]).status).toBe("draft");
  });

  it("grammar: tokens carry by (position, value); the document row carries only when nothing changed", () => {
    const prev = structuredClone(files.grammar) as { provenance: Record<string, unknown>; positions: { tokens: { value: string; meaning: string }[] }[] };
    validate(prev);
    validate(prev.positions[0]!.tokens[0]!);
    validate(prev.positions[0]!.tokens[1]!);

    const untouched = structuredClone(files.grammar);
    carryGrammarValidations(prev, untouched);
    const u = untouched as typeof prev;
    expect(provOf(u).status).toBe("validated");
    expect(provOf(u.positions[0]!.tokens[0]!).status).toBe("validated");

    const edited = structuredClone(files.grammar) as typeof prev;
    edited.positions[0]!.tokens[1]!.meaning = "re-transcribed differently";
    carryGrammarValidations(prev, edited);
    expect(provOf(edited.positions[0]!.tokens[0]!).status).toBe("validated"); // unchanged token keeps it
    expect(provOf(edited.positions[0]!.tokens[1]!).status).toBe("draft"); // changed token re-reviews
    expect(provOf(edited).status).toBe("draft"); // any change sends the document row back
  });

  it("rows sharing one provenance object never leak validation to each other", () => {
    // A generator may reuse one provenance object across rows (the Char-Lynn kits did);
    // carrying one row's validation must not validate its siblings.
    const shared = { sourceId: "S", locator: "p. 1", extractedBy: "model", status: "draft" };
    const mk = (id: string) => ({ kitId: id, partNo: id, name: id, includes: [], appliesWhen: { always: true }, provenance: shared });
    const next = [mk("a"), mk("b")];
    // prev is what disk holds: parsed JSON, where sharing never survives serialization.
    const prev = JSON.parse(JSON.stringify(next)) as unknown[];
    validate(prev[0]);
    carryArrayValidations(prev, next);
    expect(provOf(next[0]).status).toBe("validated");
    expect(provOf(next[1]).status).toBe("draft");
  });

  it("single-provenance files carry only on identical content", () => {
    const prev = structuredClone(files.family);
    validate(prev);
    const same = carryObjectValidation(prev, structuredClone(files.family));
    expect(provOf(same).status).toBe("validated");
    const changed = structuredClone(files.family) as { displayName: string };
    changed.displayName = "renamed";
    carryObjectValidation(prev, changed);
    expect(provOf(changed).status).toBe("draft");
  });
});
