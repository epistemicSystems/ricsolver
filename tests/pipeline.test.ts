import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFamily } from "@resolver/core";
import type { BomLine, Grammar, Kit } from "@resolver/schemas";
import { stageDocuments } from "@resolver/pipeline/cli-args";
import { extractJson, parseJsonLoose, type Attempt, type ModelTransport, type SchemaLike } from "@resolver/pipeline/model";
import { buildBomTask, buildGrammarTask, grammarVocabulary } from "@resolver/pipeline/prompts";
import { diffBom, diffGrammar, diffKits, enumerateUnits } from "@resolver/pipeline/diff";

const charlynn = loadFamily("data/families/danfoss-charlynn-2000-005");
const DOCS = [{ sourceId: "AX456267232683en-000101", path: "package.json", role: "parts tables", pages: "5-7" }];

/** A transport that replays a script and records what feedback it was handed. */
function scripted(responses: string[]): { transport: ModelTransport; calls: Attempt[][] } {
  const calls: Attempt[][] = [];
  return {
    calls,
    transport: {
      name: "fake",
      complete: async (_task, attempts) => {
        calls.push(structuredClone(attempts));
        const r = responses[calls.length - 1];
        if (r === undefined) throw new Error("fake transport exhausted");
        return r;
      },
    },
  };
}

/** Tiny hand-rolled schema so the loop tests don't depend on zod resolution from tests/. */
const NumberBox: SchemaLike<{ n: number }> = {
  safeParse: (x) =>
    typeof x === "object" && x !== null && typeof (x as { n?: unknown }).n === "number"
      ? { success: true, data: x as { n: number } }
      : { success: false, error: { issues: [{ path: ["n"], message: "expected a number" }] } },
};

const logDir = mkdtempSync(join(tmpdir(), "pipeline-test-"));
let logSeq = 0;
const nextLog = (): string => join(logDir, `log-${logSeq++}.jsonl`);
const task = { instructions: "emit {\"n\": <number>}", documents: DOCS };

describe("extractJson — the validated-retry loop (TDD §7.2)", () => {
  it("parses loosely: fences, surrounding prose, or garbage", () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ value: { a: 1 } });
    expect(parseJsonLoose('Here you go: {"a":1} — hope that helps')).toEqual({ value: { a: 1 } });
    expect(parseJsonLoose("no json here")).toHaveProperty("parseError");
  });

  it("first-try success is logged as one ok line", async () => {
    const { transport } = scripted(['{"n": 7}']);
    const logPath = nextLog();
    const r = await extractJson(transport, task, { schema: NumberBox, logPath });
    expect(r).toMatchObject({ value: { n: 7 }, attempts: 1 });
    const lines = readFileSync(logPath, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { ok: boolean; attempt: number });
    expect(lines).toMatchObject([{ ok: true, attempt: 1 }]);
  });

  it("appends validation errors to the retry: schema issues reach the model verbatim", async () => {
    const { transport, calls } = scripted(['{"n": "seven"}', '{"n": 7}']);
    const logPath = nextLog();
    const r = await extractJson(transport, task, { schema: NumberBox, logPath });
    expect(r.attempts).toBe(2);
    expect(calls[0]).toEqual([]);
    expect(calls[1]![0]!.errors).toEqual(["n: expected a number"]);
    const lines = readFileSync(logPath, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { ok: boolean });
    expect(lines.map((l) => l.ok)).toEqual([false, true]);
  });

  it("a cross-check failure retries exactly like a schema failure", async () => {
    const { transport, calls } = scripted(['{"n": 0}', '{"n": 5}']);
    const crossCheck = (v: { n: number }): string[] => (v.n > 0 ? [] : ["n must be positive (cross-check)"]);
    const r = await extractJson(transport, task, { schema: NumberBox, crossCheck, logPath: nextLog() });
    expect(r.value.n).toBe(5);
    expect(calls[1]![0]!.errors).toEqual(["n must be positive (cross-check)"]);
  });

  it("gives up after maxAttempts with the last errors, all attempts logged", async () => {
    const { transport } = scripted(["nonsense", "still nonsense"]);
    const logPath = nextLog();
    await expect(extractJson(transport, task, { schema: NumberBox, logPath, maxAttempts: 2 })).rejects.toThrow(/failed after 2 attempts/);
    expect(readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(2);
  });
});

describe("hermetic staging for the cli transport", () => {
  it("copies the documents into an empty directory outside the repo and rewrites their paths", () => {
    const { dir, documents } = stageDocuments(DOCS);
    expect(dir.startsWith(tmpdir())).toBe(true);
    expect(documents[0]!.path.startsWith(dir)).toBe(true);
    expect(readFileSync(documents[0]!.path, "utf8")).toBe(readFileSync(DOCS[0]!.path, "utf8"));
    expect(documents[0]).toMatchObject({ sourceId: DOCS[0]!.sourceId, pages: DOCS[0]!.pages, role: DOCS[0]!.role });
  });
});

describe("prompts carry the contract, the vocabulary, and nothing that rigs the diff", () => {
  it("grammar task names the family, the source ids, and appends hints as conventions", () => {
    const t = buildGrammarTask({ familyId: "danfoss-charlynn-2000-005", documents: DOCS, hints: "positions: product, design" });
    expect(t.instructions).toContain('"danfoss-charlynn-2000-005"');
    expect(t.instructions).toContain("AX456267232683en-000101");
    expect(t.instructions).toContain("naming only");
    expect(t.instructions).toContain("positions: product, design");
  });

  it("bom task exposes the committed grammar's position ids and attr vocabulary", () => {
    const t = buildBomTask({ familyId: charlynn.family.familyId, grammar: charlynn.grammar, documents: DOCS });
    expect(t.instructions).toContain('position "product"');
    expect(t.instructions).toContain('attr "mounting"');
    expect(t.instructions).toContain("flange");
    const vocab = grammarVocabulary(charlynn.grammar);
    expect(vocab).toContain("(184 tokens)"); // long token lists are summarized, not dumped
  });
});

describe("pipeline:diff — the acceptance instrument", () => {
  const grammar = (): Grammar => structuredClone(charlynn.grammar);
  const bom = (): BomLine[] => structuredClone(charlynn.bom);
  const kits = (): Kit[] => structuredClone(charlynn.kits);
  const units = enumerateUnits(charlynn.grammar)!;

  it("enumerates every legal unit, with printable labels", () => {
    expect(units).toHaveLength(184); // 184 products × 1 design code
    expect(units.some((u) => u.label === "104-1228-005")).toBe(true);
    expect(enumerateUnits(charlynn.grammar, 10)).toBeNull(); // cap respected
  });

  it("an identical draft has no differences at all", () => {
    expect(diffGrammar(charlynn.grammar, grammar())).toEqual({ blocking: [], prose: [] });
    expect(diffBom(charlynn.bom, bom(), units)).toEqual({ blocking: [], prose: [] });
    expect(diffKits(charlynn.kits, kits(), units)).toEqual({ blocking: [], prose: [] });
  });

  it("predicates compare by extension, not syntax: equivalent factorings are prose, not blocking", () => {
    const draft = bom();
    // neq bearingless ≡ or(flange, wheel) over this family's mounting domain.
    draft.find((l) => l.partNo === "9121-1")!.appliesWhen = {
      or: [{ attr: ["product", "mounting", "eq", "flange"] }, { attr: ["product", "mounting", "eq", "wheel"] }],
    };
    // Two per-displacement lines merged into one line with an or: same selection, same qty.
    const drives = draft.filter((l) => l.itemNo === "22" && (l.partNo === "21371-9" || l.partNo === "21371-10"));
    expect(drives).toHaveLength(2);
    for (const line of drives) {
      const only = line.appliesWhen;
      line.appliesWhen = { or: [only, { and: [only, only] }] }; // redundant but extensionally identical
    }
    const r = diffBom(charlynn.bom, draft, units);
    expect(r.blocking).toEqual([]);
    expect(r.prose.filter((p) => p.includes("select identically"))).toHaveLength(3);

    const draftKits = kits();
    draftKits.find((k) => k.partNo === "61252")!.appliesWhen = {
      or: [{ attr: ["product", "mounting", "eq", "wheel"] }, { attr: ["product", "mounting", "eq", "flange"] }],
    };
    const rk = diffKits(charlynn.kits, draftKits, units);
    expect(rk.blocking).toEqual([]);
    expect(rk.prose.filter((p) => p.includes("select identically"))).toHaveLength(1);
  });

  it("a genuinely different predicate blocks, naming a diverging unit", () => {
    const draft = bom();
    draft.find((l) => l.partNo === "7390")!.appliesWhen = { always: true }; // wear plate leaks onto bearingless motors
    const r = diffBom(charlynn.bom, draft, units);
    expect(r.blocking).toHaveLength(1);
    expect(r.blocking[0]).toMatch(/bom line 19 · 7390: at 106-\d+-005 committed selects nothing vs draft qty \[1\] \(16 of 184 units diverge\)/);
  });

  it("grammar: missing token, changed attrs → blocking; wording, examples → prose", () => {
    const draft = grammar();
    const product = draft.positions.find((p) => p.id === "product")!;
    product.tokens = product.tokens.filter((t) => t.value !== "104-1001");
    product.tokens.find((t) => t.value === "104-1002")!.attrs["displacementCc"] = 999;
    product.tokens.find((t) => t.value === "104-1003")!.meaning = "worded differently";
    draft.examples = draft.examples.slice(1);
    const r = diffGrammar(charlynn.grammar, draft);
    expect(r.blocking.some((b) => b.includes("104-1001") && b.includes("missing"))).toBe(true);
    expect(r.blocking.some((b) => b.includes("104-1002") && b.includes("attrs differ"))).toBe(true);
    expect(r.blocking).toHaveLength(2);
    expect(r.prose.some((p) => p.includes("104-1003") && p.includes("meaning"))).toBe(true);
    expect(r.prose.some((p) => p.includes("example"))).toBe(true);
  });

  it("bom: dropped line and changed qty → blocking; rewritten desc → prose", () => {
    const draft = bom();
    const dropped = draft.splice(draft.findIndex((l) => l.partNo === "8537"), 1)[0]!;
    draft.find((l) => l.partNo === "9121-1")!.qty = 99;
    draft.find((l) => l.partNo === "7390")!.desc = "Wear plate, steel";
    const r = diffBom(charlynn.bom, draft, units);
    expect(r.blocking.some((b) => b.includes(dropped.partNo) && b.includes("missing"))).toBe(true);
    expect(r.blocking.some((b) => b.includes("9121-1") && b.includes("qty [99]"))).toBe(true);
    expect(r.blocking).toHaveLength(2);
    expect(r.prose).toEqual(['bom line 19 · 7390 desc: "Wear plate" vs "Wear plate, steel"']);
  });

  it("bom: duplicate itemNo·partNo pairs compare as a multiset, not first-match", () => {
    // item 4 · 9022-6 appears twice with different qty/predicate; swapping their quantities must flag.
    const draft = bom();
    const pair = draft.filter((l) => l.itemNo === "4" && l.partNo === "9022-6");
    expect(pair).toHaveLength(2);
    const [a, b] = pair as [BomLine, BomLine];
    const q = a.qty;
    a.qty = b.qty;
    b.qty = q;
    const r = diffBom(charlynn.bom, draft, units);
    expect(r.blocking.some((x) => x.includes("4 · 9022-6"))).toBe(true);
  });

  it("kits: predicate and membership block; naming is prose", () => {
    const draft = kits();
    draft.find((k) => k.partNo === "61252")!.appliesWhen = { always: true };
    draft.find((k) => k.partNo === "61247")!.kitId = "viton-kit";
    draft.splice(draft.findIndex((k) => k.partNo === "61202"), 1);
    const r = diffKits(charlynn.kits, draft, units);
    expect(r.blocking.some((b) => b.includes("61252") && b.includes("appliesWhen"))).toBe(true);
    expect(r.blocking.some((b) => b.includes("missing"))).toBe(true);
    expect(r.prose.some((p) => p.includes("61247") && p.includes("kitId"))).toBe(true);
  });
});
