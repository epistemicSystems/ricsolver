/**
 * @resolver/schemas — one definition per concept.
 * These Zod schemas generate the TypeScript types, validate every data file at
 * build time, and document the data model. See TDD §3.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Provenance (TDD §3.1). Required, not metadata.
// ---------------------------------------------------------------------------
export const ProvenanceStatus = z.enum(["validated", "draft", "placeholder"]);

export const Provenance = z
  .object({
    sourceId: z.string().min(1),
    locator: z.string().min(1), // "p.12, table 3", "§4.2"
    extractedBy: z.enum(["human", "model"]),
    validatedBy: z.string().optional(),
    validatedAt: z.string().datetime().optional(),
    status: ProvenanceStatus,
  })
  .refine((p) => p.status !== "validated" || (p.validatedBy && p.validatedAt), {
    message: "validated provenance requires validatedBy and validatedAt",
  });
export type Provenance = z.infer<typeof Provenance>;

// ---------------------------------------------------------------------------
// Expression language (TDD §3.3). Data, not code. Evaluates three-valued.
// ---------------------------------------------------------------------------
export const PositionId = z.string().min(1);
export type PositionId = z.infer<typeof PositionId>;

export const AttrOp = z.enum(["eq", "neq", "gt", "gte", "lt", "lte"]);

export type Expr =
  | { eq: [PositionId, string] }
  | { in: [PositionId, string[]] }
  | { attr: [PositionId, string, z.infer<typeof AttrOp>, string | number | boolean] }
  | { defined: PositionId }
  | { and: Expr[] }
  | { or: Expr[] }
  | { not: Expr }
  | { always: true };

export const Expr: z.ZodType<Expr> = z.lazy(() =>
  z.union([
    z.object({ eq: z.tuple([PositionId, z.string()]) }).strict(),
    z.object({ in: z.tuple([PositionId, z.array(z.string()).min(1)]) }).strict(),
    z
      .object({
        attr: z.tuple([PositionId, z.string(), AttrOp, z.union([z.string(), z.number(), z.boolean()])]),
      })
      .strict(),
    z.object({ defined: PositionId }).strict(),
    z.object({ and: z.array(Expr).min(1) }).strict(),
    z.object({ or: z.array(Expr).min(1) }).strict(),
    z.object({ not: Expr }).strict(),
    z.object({ always: z.literal(true) }).strict(),
  ]),
);

// ---------------------------------------------------------------------------
// Family (TDD §3.1a)
// ---------------------------------------------------------------------------
export const RepairParadigm = z.enum(["piecePart", "cartridgeKit", "replaceUnit", "valveService"]);
export type RepairParadigm = z.infer<typeof RepairParadigm>;

export const Family = z.object({
  familyId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "kebab-case: manufacturer-series-revision"),
  manufacturer: z.string().min(1),
  series: z.string().min(1),
  revision: z.string().min(1),
  displayName: z.string().min(1),
  repairParadigm: RepairParadigm,
  supersedes: z.string().optional(),
  provenance: Provenance,
});
export type Family = z.infer<typeof Family>;

// ---------------------------------------------------------------------------
// Grammar (TDD §3.2)
// ---------------------------------------------------------------------------
export const AttrValue = z.union([z.string(), z.number(), z.boolean()]);

export const Token = z.object({
  // Literal as printed in the code. "" is legal only on an optional position: the
  // "(without code)" row of a type-code table, so that absence is a value with its own
  // meaning and provenance rather than a hole.
  value: z.string(),
  meaning: z.string().min(1),
  attrs: z.record(AttrValue).default({}),
  provenance: Provenance,
});
export type Token = z.infer<typeof Token>;

export const Position = z
  .object({
    id: PositionId,
    label: z.string().min(1),
    separatorBefore: z.string().default(""),
    optional: z.boolean().default(false),
    safetyCritical: z.boolean().default(false),
    matching: z.enum(["exact", "longest"]).default("longest"),
    tokens: z.array(Token).min(1),
  })
  .superRefine((p, ctx) => {
    if (p.tokens.some((t) => t.value === "") && !p.optional) {
      ctx.addIssue({ code: "custom", message: `position ${p.id}: an empty-valued ("absent") token requires optional: true` });
    }
  });
export type Position = z.infer<typeof Position>;

export const Constraint = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  when: Expr,
  require: Expr,
  provenance: Provenance,
});
export type Constraint = z.infer<typeof Constraint>;

export const Grammar = z
  .object({
    familyId: z.string().min(1),
    version: z.string().min(1),
    provenance: Provenance,
    normalize: z
      .object({
        uppercase: z.boolean().default(true),
        collapseWhitespace: z.boolean().default(true),
        /**
         * A nameplate's punctuation is typography, not information: the same code is stamped
         * `104-1044-005`, `104 1044 005` or `1041044005` depending on the machine and the era.
         * Set this where that is true of the family, and a token matches across whitespace the
         * plate inserted, and across a separator of its own the plate left out. It is a matching
         * rule, not a rewrite — `normalized` still holds what was read, and `print` still emits
         * the catalogue's spelling.
         *
         * Leave it off where a space carries meaning. Nothing about the *content* a position
         * accepts changes either way: the alphanumerics must match exactly and in order.
         */
        punctuationOptional: z.boolean().default(false),
      })
      .default({}),
    positions: z.array(Position).min(1),
    constraints: z.array(Constraint).default([]),
    examples: z.array(z.object({ code: z.string().min(1), note: z.string().optional() })).default([]),
    /** Maps positions to the shared canonical attribute vocabulary (v2 transpile). */
    canonical: z.record(PositionId, z.string()).default({}),
  })
  .superRefine((g, ctx) => {
    const ids = new Set<string>();
    for (const p of g.positions) {
      if (ids.has(p.id)) ctx.addIssue({ code: "custom", message: `duplicate position id ${p.id}` });
      ids.add(p.id);
      const vals = new Set<string>();
      for (const t of p.tokens) {
        if (vals.has(t.value)) ctx.addIssue({ code: "custom", message: `duplicate token ${t.value} in ${p.id}` });
        vals.add(t.value);
      }
    }
  });
export type Grammar = z.infer<typeof Grammar>;

// ---------------------------------------------------------------------------
// BOM, kits, procedures, discriminators (TDD §3.4)
// ---------------------------------------------------------------------------
export const BomLine = z.object({
  itemNo: z.string().min(1),
  partNo: z.string().min(1),
  desc: z.string().min(1),
  qty: z.number().int().positive(),
  appliesWhen: Expr,
  notes: z.string().optional(),
  provenance: Provenance,
});
export type BomLine = z.infer<typeof BomLine>;

export const Kit = z.object({
  kitId: z.string().min(1),
  partNo: z.string().min(1),
  name: z.string().min(1),
  includes: z.array(z.string()).default([]), // itemNos
  appliesWhen: Expr,
  provenance: Provenance,
});
export type Kit = z.infer<typeof Kit>;

export const Procedure = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  sourceId: z.string().min(1),
  locator: z.string().min(1),
  appliesWhen: Expr,
  provenance: Provenance,
});
export type Procedure = z.infer<typeof Procedure>;

export const Discriminator = z.object({
  id: z.string().min(1),
  targets: z.array(PositionId).min(1),
  question: z.string().min(1),
  howTo: z.string().min(1),
  diagramAnchor: z.string().optional(),
  answers: z.array(z.object({ label: z.string().min(1), implies: Expr })).min(2),
  provenance: Provenance,
});
export type Discriminator = z.infer<typeof Discriminator>;

// ---------------------------------------------------------------------------
// Evidence (TDD §3.5). Every input is evidence; nothing is a primary key.
// ---------------------------------------------------------------------------
export const EvidenceKind = z.enum(["codeText", "codeFragment", "discriminatorAnswer", "attribute", "familyGuess"]);
export const EvidenceSource = z.enum(["manual", "ocr", "model"]);

export const Evidence = z.object({
  id: z.string().min(1),
  kind: EvidenceKind,
  source: EvidenceSource,
  confidence: z.number().min(0).max(1),
  implies: Expr,
  raw: z.unknown().optional(),
  /**
   * `codeText` only: is `raw` the *whole* code?
   *
   * A technician reading a plate in their hand says yes, and so does a datasheet — where the
   * text stops, the code stops, so an optional box with nothing printed at it is absent, and
   * its "(without code)" token settles it. A photograph clipped at the frame edge, or a tail
   * under paint, says no: there the text stopping is a fact about the reading, not about the
   * unit, and every position past the end has to stay a hole for the resolver to ask about.
   *
   * Absent means complete, which is what a typed code is and what every log entry written
   * before this field existed was. Anything that cannot vouch for the tail — the nameplate
   * reader above all — has to say `false` out loud.
   */
  complete: z.boolean().optional(),
  /** If set, this entry retracts the evidence with that id (append-only log). */
  retracts: z.string().optional(),
});
export type Evidence = z.infer<typeof Evidence>;

// ---------------------------------------------------------------------------
// Family bundle: everything in one family directory, validated together.
// ---------------------------------------------------------------------------
export const FamilyBundle = z.object({
  family: Family,
  grammar: Grammar,
  bom: z.array(BomLine).default([]),
  kits: z.array(Kit).default([]),
  procedures: z.array(Procedure).default([]),
  discriminators: z.array(Discriminator).default([]),
});
export type FamilyBundle = z.infer<typeof FamilyBundle>;

/** Cross-file checks that a single schema can't express. */
export function checkBundle(b: FamilyBundle): string[] {
  const errors: string[] = [];
  if (b.family.familyId !== b.grammar.familyId) errors.push("family.familyId != grammar.familyId");
  const posIds = new Set(b.grammar.positions.map((p) => p.id));
  const tokensOf = new Map(b.grammar.positions.map((p) => [p.id, new Set(p.tokens.map((t) => t.value))]));
  const check = (e: Expr, where: string): void => {
    if ("eq" in e) {
      const [pid, v] = e.eq;
      if (!posIds.has(pid)) errors.push(`${where}: unknown position ${pid}`);
      else if (!tokensOf.get(pid)!.has(v)) errors.push(`${where}: unknown token ${v} for ${pid}`);
    } else if ("in" in e) {
      const [pid, vs] = e.in;
      if (!posIds.has(pid)) errors.push(`${where}: unknown position ${pid}`);
      else for (const v of vs) if (!tokensOf.get(pid)!.has(v)) errors.push(`${where}: unknown token ${v} for ${pid}`);
    } else if ("attr" in e || "defined" in e) {
      const pid = "attr" in e ? e.attr[0] : e.defined;
      if (!posIds.has(pid)) errors.push(`${where}: unknown position ${pid}`);
    } else if ("and" in e) e.and.forEach((x, i) => check(x, `${where}.and[${i}]`));
    else if ("or" in e) e.or.forEach((x, i) => check(x, `${where}.or[${i}]`));
    else if ("not" in e) check(e.not, `${where}.not`);
  };
  b.grammar.constraints.forEach((c) => { check(c.when, `constraint ${c.id}.when`); check(c.require, `constraint ${c.id}.require`); });
  b.bom.forEach((l) => check(l.appliesWhen, `bom ${l.itemNo}`));
  b.kits.forEach((k) => check(k.appliesWhen, `kit ${k.kitId}`));
  b.procedures.forEach((p) => check(p.appliesWhen, `procedure ${p.id}`));
  b.discriminators.forEach((d) => {
    d.targets.forEach((t) => { if (!posIds.has(t)) errors.push(`discriminator ${d.id}: unknown target ${t}`); });
    d.answers.forEach((a, i) => check(a.implies, `discriminator ${d.id}.answers[${i}]`));
  });
  const itemNos = new Set(b.bom.map((l) => l.itemNo));
  b.kits.forEach((k) => k.includes.forEach((i) => { if (!itemNos.has(i)) errors.push(`kit ${k.kitId} includes unknown item ${i}`); }));
  return errors;
}

// ---------------------------------------------------------------------------
// Diagram (TDD Spike 4.1, revised). One data file, many renderers.
// An exploded view of an axial assembly is a list of primitives placed along
// one axis. The isometric SVG and the three.js scene both read this; neither
// owns the geometry. Callouts key by itemNo; anchors by name.
// ---------------------------------------------------------------------------
export const DiagramPrimitive = z.discriminatedUnion("shape", [
  z.object({ shape: z.literal("cylinder"), r: z.number().positive(), len: z.number().positive() }),
  z.object({ shape: z.literal("ring"), r: z.number().positive(), tube: z.number().positive() }),
  z.object({ shape: z.literal("plate"), r: z.number().positive(), len: z.number().positive() }),
  z.object({ shape: z.literal("box"), w: z.number().positive(), h: z.number().positive(), d: z.number().positive() }),
  z.object({ shape: z.literal("spline"), r: z.number().positive(), len: z.number().positive(), teeth: z.number().int().positive() }),
]);
export type DiagramPrimitive = z.infer<typeof DiagramPrimitive>;

export const DiagramPart = z.object({
  id: z.string().min(1), // stable, e.g. "valve-plate"
  itemNo: z.string().optional(), // joins to BomLine.itemNo; omit for non-BOM geometry (the rotation arc)
  label: z.string().min(1),
  primitive: DiagramPrimitive,
  x: z.number(), // assembled position along the axis (unitless; the axis is ~2 long)
  ex: z.number(), // exploded position along the axis
  anchor: z.string().optional(), // "shaft", "seal" → rendered as id="anchor-<name>"
  safety: z.boolean().default(false), // drawn with the safety token (the rotation arc)
  attachedTo: z.string().optional(), // id of a parent part (ports on an end cap)
  offset: z.tuple([z.number(), z.number(), z.number()]).optional(), // local offset when attached
  callout: z.object({ dx: z.number(), dy: z.number() }).optional(), // where the callout bubble sits, relative
});
export type DiagramPart = z.infer<typeof DiagramPart>;

export const Diagram = z
  .object({
    familyId: z.string().min(1),
    axis: z.enum(["x"]).default("x"),
    /** Text cast into the housing, drawn once on the largest part (e.g. "FX", "2000"). */
    stamp: z.string().optional(),
    parts: z.array(DiagramPart).min(1),
    provenance: Provenance, // which exploded view this was traced or derived from
  })
  .superRefine((d, ctx) => {
    const ids = new Set(d.parts.map((p) => p.id));
    for (const p of d.parts) {
      if (p.attachedTo && !ids.has(p.attachedTo)) ctx.addIssue({ code: "custom", message: `part ${p.id} attachedTo unknown ${p.attachedTo}` });
    }
  });
export type Diagram = z.infer<typeof Diagram>;

/** Cross-file checks between a family bundle and its diagram: every callout must be a BOM item. */
export function checkDiagram(b: FamilyBundle, d: Diagram): string[] {
  const errors: string[] = [];
  if (b.family.familyId !== d.familyId) errors.push("family.familyId != diagram.familyId");
  const itemNos = new Set(b.bom.map((l) => l.itemNo));
  for (const p of d.parts) if (p.itemNo && !itemNos.has(p.itemNo)) errors.push(`diagram part ${p.id}: itemNo ${p.itemNo} is not a BOM item`);
  const anchors = new Set(d.parts.filter((p) => p.anchor).map((p) => `anchor-${p.anchor}`));
  for (const disc of b.discriminators) {
    if (disc.diagramAnchor && !anchors.has(disc.diagramAnchor)) errors.push(`discriminator ${disc.id}: diagramAnchor ${disc.diagramAnchor} has no diagram part`);
  }
  return errors;
}
