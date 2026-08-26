/**
 * Review — the human-validation pass over a family directory (TDD §7.2 step 4,
 * execution plan Sprint 2.3).
 *
 * A family arrives as `draft`: every provenance-carrying row — the family and grammar
 * documents, each token, constraint, BOM line, kit, procedure, discriminator, and the
 * diagram — is listed by `listReviewRows`. A human checks rows against the on-domain
 * source and `applyReview` turns each accepted row's provenance to `validated` with
 * `validatedBy`/`validatedAt` (the schema refuses one without the other). A rejected row
 * is never deleted here: it stays `draft` and comes back as a finding, because generated
 * families are fixed in their generator, not in the JSON (data/families/CLAUDE.md).
 *
 * `carry*Validations` is the other half of that rule: when a generator re-runs, rows whose
 * content is unchanged keep their validation; rows whose content changed drop back to the
 * generator's `draft` and must be re-validated. Content is compared with the validation
 * fields stripped, so accepting a row never un-matches it.
 *
 * Everything here is pure and structural. `applyReview` mutates a clone of the *raw* file
 * JSON — never a schema-parsed copy — so a rewrite cannot reformat files by materializing
 * schema defaults. Only type imports: the module stays loadable by plain Node (type
 * stripping) for the dev-server write endpoint.
 */
import type { Diagram, FamilyBundle, Provenance } from "./index";

export type ReviewAction = "accept" | "reject";

export interface ReviewDecision {
  /** Row address from `ReviewRow.ref`, e.g. "token/product/104-1001" or "bom/12". */
  ref: string;
  /** Identity guard from `ReviewRow.expect`; the decision fails if the row moved. */
  expect: string;
  action: ReviewAction;
  /** Why a rejected row is wrong; recorded as a finding for the curator. */
  note?: string;
}

export interface ReviewRequest {
  /** Person accepting rows; becomes `validatedBy`. Required when any decision accepts. */
  reviewer: string;
  /** ISO datetime for `validatedAt`; the caller stamps it (defaults are the fs layer's job). */
  validatedAt: string;
  decisions: ReviewDecision[];
}

export type ReviewSection =
  | "family"
  | "grammar"
  | "tokens"
  | "constraints"
  | "bom"
  | "kits"
  | "procedures"
  | "discriminators"
  | "diagram";

export interface ReviewRow {
  ref: string;
  section: ReviewSection;
  /** For tokens: the position id the token belongs to. */
  group?: string;
  /** The row's identity as a human reads it: token value, itemNo · partNo, kitId… */
  label: string;
  detail: string;
  expect: string;
  provenance: Provenance;
}

export interface ReviewFinding {
  ref: string;
  expect: string;
  note: string;
}

/** The raw (un-parsed) JSON of one family directory. `applyReview` never reformats it. */
export interface FamilyFiles {
  family: unknown;
  grammar: unknown;
  bom: unknown;
  kits: unknown;
  procedures: unknown;
  discriminators: unknown;
  diagram?: unknown;
}

export interface ReviewOutcome {
  /** Deep clone of the input files with accepted rows validated. */
  files: FamilyFiles;
  accepted: number;
  /** Rejected rows: left `draft` in the files, surfaced to the curator. */
  findings: ReviewFinding[];
  /** Decisions that could not be applied. Any entry means nothing should be written. */
  errors: string[];
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

export function listReviewRows(bundle: FamilyBundle, diagram: Diagram | null): ReviewRow[] {
  const rows: ReviewRow[] = [];
  const f = bundle.family;
  rows.push({
    ref: "family",
    section: "family",
    label: "family.json",
    detail: `${f.displayName} — ${f.repairParadigm}, revision ${f.revision}${f.supersedes ? `, supersedes ${f.supersedes}` : ""}`,
    expect: f.familyId,
    provenance: f.provenance,
  });
  const g = bundle.grammar;
  rows.push({
    ref: "grammar",
    section: "grammar",
    label: "grammar.json",
    detail: `${g.positions.length} positions, ${g.examples.length} examples`,
    expect: g.familyId,
    provenance: g.provenance,
  });
  for (const p of g.positions) {
    for (const t of p.tokens) {
      rows.push({
        ref: `token/${p.id}/${t.value}`,
        section: "tokens",
        group: p.id,
        label: t.value,
        detail: t.meaning,
        expect: t.value,
        provenance: t.provenance,
      });
    }
  }
  for (const c of g.constraints) {
    rows.push({ ref: `constraint/${c.id}`, section: "constraints", label: c.id, detail: c.description, expect: c.id, provenance: c.provenance });
  }
  bundle.bom.forEach((l, i) => {
    rows.push({
      ref: `bom/${i}`,
      section: "bom",
      label: `${l.itemNo} · ${l.partNo}`,
      detail: `${l.desc} ×${l.qty}${l.notes ? ` — ${l.notes}` : ""}`,
      expect: bomExpect(l.itemNo, l.partNo),
      provenance: l.provenance,
    });
  });
  for (const k of bundle.kits) {
    rows.push({ ref: `kit/${k.kitId}`, section: "kits", label: `${k.kitId} · ${k.partNo}`, detail: k.name, expect: k.kitId, provenance: k.provenance });
  }
  for (const p of bundle.procedures) {
    rows.push({ ref: `procedure/${p.id}`, section: "procedures", label: p.id, detail: p.title, expect: p.id, provenance: p.provenance });
  }
  for (const d of bundle.discriminators) {
    rows.push({ ref: `discriminator/${d.id}`, section: "discriminators", label: d.id, detail: d.question, expect: d.id, provenance: d.provenance });
  }
  if (diagram) {
    rows.push({
      ref: "diagram",
      section: "diagram",
      label: "diagram.json",
      detail: `exploded-view model, ${diagram.parts.length} parts`,
      expect: diagram.familyId,
      provenance: diagram.provenance,
    });
  }
  return rows;
}

const bomExpect = (itemNo: string, partNo: string): string => `${itemNo} · ${partNo}`;

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;
const isRaw = (x: unknown): x is Raw => typeof x === "object" && x !== null && !Array.isArray(x);
const asArray = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const str = (x: unknown): string => (typeof x === "string" ? x : "");
const provOf = (x: unknown): Raw | null => (isRaw(x) && isRaw(x.provenance) ? x.provenance : null);

/** Find the provenance object a ref addresses inside the raw files, plus its identity guard. */
function locate(files: FamilyFiles, ref: string): { provenance: Raw; expect: string } | null {
  const seg = ref.split("/");
  const one = (row: unknown, expect: string) => {
    const p = provOf(row);
    return p ? { provenance: p, expect } : null;
  };
  switch (seg[0]) {
    case "family":
      return one(files.family, str(isRaw(files.family) ? files.family.familyId : ""));
    case "grammar":
      return one(files.grammar, str(isRaw(files.grammar) ? files.grammar.familyId : ""));
    case "diagram":
      return files.diagram === undefined || files.diagram === null ? null : one(files.diagram, str(isRaw(files.diagram) ? files.diagram.familyId : ""));
    case "token": {
      if (!isRaw(files.grammar)) return null;
      const position = asArray(files.grammar.positions).find((p) => isRaw(p) && p.id === seg[1]);
      if (!isRaw(position)) return null;
      const token = asArray(position.tokens).find((t) => isRaw(t) && t.value === seg.slice(2).join("/"));
      return one(token, str(isRaw(token) ? token.value : ""));
    }
    case "constraint": {
      if (!isRaw(files.grammar)) return null;
      const c = asArray(files.grammar.constraints).find((x) => isRaw(x) && x.id === seg[1]);
      return one(c, str(isRaw(c) ? c.id : ""));
    }
    case "bom": {
      const l = asArray(files.bom)[Number(seg[1])];
      return isRaw(l) ? one(l, bomExpect(str(l.itemNo), str(l.partNo))) : null;
    }
    case "kit": {
      const k = asArray(files.kits).find((x) => isRaw(x) && x.kitId === seg[1]);
      return one(k, str(isRaw(k) ? k.kitId : ""));
    }
    case "procedure": {
      const p = asArray(files.procedures).find((x) => isRaw(x) && x.id === seg[1]);
      return one(p, str(isRaw(p) ? p.id : ""));
    }
    case "discriminator": {
      const d = asArray(files.discriminators).find((x) => isRaw(x) && x.id === seg[1]);
      return one(d, str(isRaw(d) ? d.id : ""));
    }
    default:
      return null;
  }
}

/**
 * Apply review decisions to a clone of the raw family files. Accepted rows become
 * `validated` (`validatedBy` = reviewer, `validatedAt` = the request's stamp); rejected
 * rows are returned as findings and left untouched. Any error means the result must not
 * be written — the caller re-validates against the schemas before writing regardless.
 */
export function applyReview(input: FamilyFiles, request: ReviewRequest): ReviewOutcome {
  const files = structuredClone(input);
  const findings: ReviewFinding[] = [];
  const errors: string[] = [];
  let accepted = 0;

  const accepts = request.decisions.filter((d) => d.action === "accept").length;
  if (accepts > 0 && request.reviewer.trim() === "") errors.push("accepting rows requires a reviewer (validatedBy)");
  if (accepts > 0 && request.validatedAt === "") errors.push("accepting rows requires a validatedAt stamp");

  const seen = new Set<string>();
  for (const d of request.decisions) {
    if (seen.has(d.ref)) {
      errors.push(`${d.ref}: duplicate decision`);
      continue;
    }
    seen.add(d.ref);
    const row = locate(files, d.ref);
    if (!row) {
      errors.push(`${d.ref}: no such row`);
      continue;
    }
    if (row.expect !== d.expect) {
      errors.push(`${d.ref}: row changed underneath the review (expected ${d.expect}, found ${row.expect}) — reload and re-review`);
      continue;
    }
    if (d.action === "reject") {
      findings.push({ ref: d.ref, expect: d.expect, note: d.note ?? "" });
      continue;
    }
    const status = str(row.provenance.status);
    if (status === "validated") {
      errors.push(`${d.ref}: already validated`);
      continue;
    }
    if (status === "placeholder") {
      errors.push(`${d.ref}: a placeholder cannot be validated — it has no real value yet`);
      continue;
    }
    row.provenance.status = "validated";
    row.provenance.validatedBy = request.reviewer;
    row.provenance.validatedAt = request.validatedAt;
    accepted++;
  }
  return { files, accepted, findings, errors };
}

// ---------------------------------------------------------------------------
// Carry-over: regenerating a family must not lose validation on unchanged rows.
// ---------------------------------------------------------------------------

/** Deep clone with every `provenance` reset to draft and validation fields dropped. */
function stripValidation(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(stripValidation);
  if (!isRaw(x)) return x;
  const out: Raw = {};
  for (const [k, v] of Object.entries(x)) {
    if (k === "provenance" && isRaw(v)) {
      const p: Raw = {};
      for (const [pk, pv] of Object.entries(v)) if (pk !== "validatedBy" && pk !== "validatedAt") p[pk] = pv;
      p.status = "draft";
      out[k] = p;
    } else {
      out[k] = stripValidation(v);
    }
  }
  return out;
}

/** JSON with recursively sorted keys, so key order never defeats a content match. */
export function stableStringify(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(stableStringify).join(",")}]`;
  if (!isRaw(x)) return JSON.stringify(x);
  const keys = Object.keys(x).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(x[k])}`).join(",")}}`;
}

const contentKey = (x: unknown): string => stableStringify(stripValidation(x));

/** Copy `validated` provenance from prev onto next when prev really was validated. */
function carryProvenance(prev: unknown, next: unknown): void {
  const from = provOf(prev);
  const to = provOf(next);
  if (!from || !to || !isRaw(next) || from.status !== "validated") return;
  // Assign a fresh object: generator output may share one provenance reference across rows,
  // and mutating the shared object would leak this row's validation to every row sharing it.
  next.provenance = { ...to, status: from.status, validatedBy: from.validatedBy, validatedAt: from.validatedAt };
}

/** Single-provenance file (family.json, diagram.json): carry only if the content is unchanged. */
export function carryObjectValidation<T>(prev: unknown, next: T): T {
  if (prev !== undefined && prev !== null && contentKey(prev) === contentKey(next)) carryProvenance(prev, next);
  return next;
}

/** Array file (bom, kits, procedures, discriminators): rows match by identical content. */
export function carryArrayValidations<T>(prev: unknown, next: T): T {
  if (!Array.isArray(prev) || !Array.isArray(next)) return next;
  const pool = new Map<string, unknown[]>();
  for (const row of prev) {
    const key = contentKey(row);
    const q = pool.get(key);
    if (q) q.push(row);
    else pool.set(key, [row]);
  }
  for (const row of next) {
    const match = pool.get(contentKey(row))?.shift();
    if (match !== undefined) carryProvenance(match, row);
  }
  return next;
}

/**
 * grammar.json: tokens match by (position id, token value) with unchanged content;
 * constraints by id; the grammar document's own provenance carries only when the whole
 * grammar is unchanged — any structural edit sends the document row back to draft.
 */
export function carryGrammarValidations<T>(prev: unknown, next: T): T {
  if (!isRaw(prev) || !isRaw(next)) return next;
  if (contentKey(prev) === contentKey(next)) carryProvenance(prev, next);
  const prevPositions = new Map(asArray(prev.positions).filter(isRaw).map((p) => [str(p.id), p]));
  for (const p of asArray((next as Raw).positions)) {
    if (!isRaw(p)) continue;
    const prevP = prevPositions.get(str(p.id));
    if (!prevP) continue;
    const prevTokens = new Map(asArray(prevP.tokens).filter(isRaw).map((t) => [str(t.value), t]));
    for (const t of asArray(p.tokens)) {
      if (!isRaw(t)) continue;
      const prevT = prevTokens.get(str(t.value));
      if (prevT && contentKey(prevT) === contentKey(t)) carryProvenance(prevT, t);
    }
  }
  const prevConstraints = new Map(asArray(prev.constraints).filter(isRaw).map((c) => [str(c.id), c]));
  for (const c of asArray((next as Raw).constraints)) {
    if (!isRaw(c)) continue;
    const prevC = prevConstraints.get(str(c.id));
    if (prevC && contentKey(prevC) === contentKey(c)) carryProvenance(prevC, c);
  }
  return next;
}
