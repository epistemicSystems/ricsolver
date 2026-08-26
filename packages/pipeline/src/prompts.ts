/**
 * Prompt builders for the extraction CLIs (TDD §7.2 steps 1-2). The contract text spells
 * out the exact JSON shapes from @resolver/schemas so the model's output validates
 * directly; the rules encode the provenance discipline (verbatim transcription, locators
 * with page/table, nothing invented — data/families/CLAUDE.md). Hints carry a family's
 * authoring conventions (position ids, attr names) only — never values: the values must
 * come from the documents, or the acceptance diff would be rigged.
 */
import type { Grammar } from "@resolver/schemas";
import type { ExtractionTask, SourceDocument } from "./model";

const PROVENANCE_CONTRACT = (sourceIds: string[]): string =>
  `"provenance": { "sourceId": one of ${JSON.stringify(sourceIds)}, "locator": "p. <n>, <table name>, row <…>, column <…>" (as precise as the document allows), "extractedBy": "model", "status": "draft" }`;

const SHARED_RULES = `Rules — the provenance discipline this data lives under:
- Transcribe verbatim. Never invent, infer, or "fix" a value that the documents do not print.
- If a printed value is clearly inconsistent (an apparent misprint), carry the corrected value ONLY when another table in these same documents confirms it — and record both the printed form and the confirming locator in that entry's provenance.locator. Otherwise carry the printed value and note the suspicion in the locator.
- Every provenance.sourceId must be one of the given document ids; every locator names the page and the table/row/column it came from.
- Numbers are JSON numbers, not strings. Text values are exactly as printed (trim whitespace only).
- Output exactly one JSON document: no code fences, no commentary, no trailing prose.`;

export interface GrammarTaskInput {
  familyId: string;
  documents: SourceDocument[];
  /** Naming conventions for this family (position ids, attr names). Never values. */
  hints?: string;
}

export function buildGrammarTask(input: GrammarTaskInput): ExtractionTask {
  const sourceIds = input.documents.map((d) => d.sourceId);
  const instructions = `You are the extract-grammar step of a curation pipeline for hydraulic component model codes. Read the ordering-code / product-number section of the source documents and emit the family's grammar as one JSON document.

Target family: "${input.familyId}".

Output shape (every field required unless marked optional):
{
  "familyId": "${input.familyId}",
  "version": "1",
  "provenance": <provenance for the grammar as a whole>,
  "normalize": { "uppercase": true, "collapseWhitespace": true },
  "positions": [
    {
      "id": "<lowercase identifier — this is the namespace every predicate will reference>",
      "label": "<human label>",
      "separatorBefore": "<the literal separator printed before this position, '' for none>",
      "optional": false,
      "safetyCritical": false,
      "matching": "longest",
      "tokens": [
        { "value": "<literal as printed in the code>", "meaning": "<human-readable meaning>", "attrs": { "<attrName>": <physical value> }, "provenance": <provenance> }
      ]
    }
  ],
  "constraints": [],
  "examples": [ { "code": "<a full code the documents attest>", "note": "<where it comes from>" } ],
  "canonical": {}
}
${PROVENANCE_CONTRACT(sourceIds)}

Grammar-specific rules:
- Positions appear in the order they occur in the printed code; token values are the literal strings a nameplate carries.
- attrs hold the physical attributes each token encodes (mounting, shaft, ports, displacement, …) so predicates can select on them. Use consistent attr names across tokens of the same position.
- Include every token the documents attest for this family/revision — completeness matters; a missing token means a real unit will fail to decode.
- A row printed "(without code)" / "no code" in a position's table is a real alternative: emit it as a token with "value": "" on that position, with "optional": true on the position, carrying that row's meaning, attrs, and provenance. Absence is then a determined value, not an unknown. Do not mark a position optional for any other reason unless the document says its code may be omitted.
- examples[] may contain only codes the documents themselves print, or combinations the tables directly attest (e.g. a product number from the product table combined with this family's design/revision code). Each example's note says where.
- Token values must be unique within a position; position ids unique within the grammar.

${SHARED_RULES}${input.hints ? `\n\nAuthoring conventions for this family (naming only — every value still comes from the documents):\n${input.hints}` : ""}`;
  return { instructions, documents: input.documents };
}

export interface BomTaskInput {
  familyId: string;
  grammar: Grammar;
  documents: SourceDocument[];
  hints?: string;
}

/** Compact description of the committed grammar's predicate vocabulary for the prompt. */
export function grammarVocabulary(g: Grammar): string {
  const lines: string[] = [];
  for (const p of g.positions) {
    const values = p.tokens.map((t) => t.value);
    const shown = values.length <= 24 ? values.join(", ") : `${values.slice(0, 6).join(", ")}, … (${values.length} tokens)`;
    lines.push(`- position "${p.id}" (${p.label}): values ${shown}`);
    const attrs = new Map<string, Set<string | number | boolean>>();
    for (const t of p.tokens) {
      for (const [k, v] of Object.entries(t.attrs)) {
        const set = attrs.get(k) ?? new Set();
        set.add(v);
        attrs.set(k, set);
      }
    }
    for (const [k, vs] of attrs) {
      const all = [...vs];
      const numeric = all.every((v) => typeof v === "number");
      const shownVals = numeric && all.length > 12 ? `${Math.min(...(all as number[]))}–${Math.max(...(all as number[]))} (numeric)` : all.slice(0, 12).join(" | ") + (all.length > 12 ? " | …" : "");
      lines.push(`    attr "${k}": ${shownVals}`);
    }
  }
  return lines.join("\n");
}

export function buildBomTask(input: BomTaskInput): ExtractionTask {
  const sourceIds = input.documents.map((d) => d.sourceId);
  const instructions = `You are the extract-bom step of a curation pipeline for hydraulic component repair data. Read the parts tables of the source documents and emit this family's bill of materials and kits as one JSON document.

Target family: "${input.familyId}". Its model-code grammar is already curated; your applicability predicates must reference it.

Predicate vocabulary — the ONLY position ids and attr names a predicate may use:
${grammarVocabulary(input.grammar)}

Expression language (appliesWhen):
  {"always": true}
  {"eq": ["<positionId>", "<tokenValue>"]}
  {"in": ["<positionId>", ["<v1>", "<v2>"]]}
  {"attr": ["<positionId>", "<attrName>", "eq"|"neq"|"gt"|"gte"|"lt"|"lte", <value>]}
  {"defined": "<positionId>"}
  {"and": [Expr, …]} | {"or": [Expr, …]} | {"not": Expr}

Output shape:
{
  "bom": [
    { "itemNo": "<item number as printed>", "partNo": "<part number as printed>", "desc": "<description as printed>", "qty": <positive integer>, "appliesWhen": <Expr>, "notes": "<footnote text attached to this row, omit the field when none>", "provenance": <provenance> }
  ],
  "kits": [
    { "kitId": "<short-kebab-case-id>", "partNo": "<kit part number>", "name": "<kit name/description as printed>", "includes": [ "<itemNo>", … ], "appliesWhen": <Expr>, "provenance": <provenance> }
  ]
}
${PROVENANCE_CONTRACT(sourceIds)}

BOM-specific rules:
- One BOM line per (item, applicable variant): when a table row lists different part numbers by variant or displacement column, emit one line per part number, each with the predicate that selects it. A line that applies to every unit gets {"always": true}.
- Per-variant quantity columns: when the table gives one quantity column per variant (per mounting type, per configuration, …), an EMPTY cell means the item does not apply to that variant. The predicate must select exactly the variants whose cells are filled — check every row's empty cells before writing {"always": true} — and when variants print different quantities, emit one line per quantity with its variant predicate.
- Transcribe only the column(s) that belong to this family's revision. Omit an item only when THIS revision's own column prints "-" or DNA; a "-" in another revision's column says nothing about this one — re-check you kept every row whose cell for this revision is filled.
- Quantities exactly as printed for this revision's column.
- kits[].includes lists item numbers only when the document enumerates the kit's contents; otherwise use [].
- Include every item row of this family's column — a missing line is a part a technician cannot order.
- Verification pass before you answer: re-read every parts-table row in the PDF and confirm (a) the row exists for this revision, (b) exactly which per-variant columns are filled — count column boundaries from the header, do not eyeball alignment, and (c) the part number's spelling character-by-character in THIS revision's column — adjacent revision columns may differ by a single digit.
- The quantity columns, not the part-number columns, decide the predicate: a row that prints the same part number for every revision can still be variant-limited. A blank trailing quantity cell is deliberately empty — never assume a row applies to a variant whose cell you did not positively see filled.

${SHARED_RULES}${input.hints ? `\n\nAuthoring conventions for this family (naming only — every value still comes from the documents):\n${input.hints}` : ""}`;
  return { instructions, documents: input.documents };
}
