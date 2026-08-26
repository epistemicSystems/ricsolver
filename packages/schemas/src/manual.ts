/**
 * Ask-the-manual: the wire contract (TDD §7.1, PRD §5.3, execution plan Sprint 6.2).
 *
 * On a resolved packet — and only there — a technician can ask the family's service
 * literature a question in their own words. The answer is *display only*: it is never
 * evidence, it never re-enters `resolve`, and it cannot change a part number. It is the
 * index of the literature, read aloud for this unit.
 *
 * What the bench can supply is what the bundle carries: the sections indexed in
 * `procedures.json` — title, source id and locator — plus this unit's specification and
 * its applicable parts. That is the whole context, so an answer must be built from it and
 * must cite the section it came from. `checkAnswer` enforces both: a citation naming a
 * section nobody supplied is refused, an uncited answer that claims to be covered is
 * refused, and an identifier that appears nowhere in the context — an invented part number,
 * above all — is refused. The model is retried with those errors, and then refused outright.
 *
 * This is not a wear-assessment, a diagnosis, or a torque table: where the literature is not
 * in hand, the honest answer is which section to open, and `covered: false` says so out loud.
 */
import { z } from "zod";

/** One indexed section of the family's literature: a `Procedure`, flattened for the wire. */
export const ManualSection = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  sourceId: z.string().min(1),
  locator: z.string().min(1),
});
export type ManualSection = z.infer<typeof ManualSection>;

export const ManualRequest = z.object({
  question: z.string().min(1).max(500),
  family: z.object({
    displayName: z.string().min(1),
    manufacturer: z.string().min(1),
    series: z.string().min(1),
    revision: z.string().min(1),
  }),
  /** The resolved unit, as the packet describes it, so "this pump" means one pump. */
  spec: z.array(z.object({ label: z.string().min(1), value: z.string() })),
  /** The applicable parts — so an answer can name an item this unit actually has. */
  parts: z.array(z.object({ itemNo: z.string().min(1), partNo: z.string().min(1), desc: z.string().min(1) })),
  /** Every section the bundle indexes. An answer may cite these and nothing else. */
  sections: z.array(ManualSection).min(1),
});
export type ManualRequest = z.infer<typeof ManualRequest>;

export const ManualCitation = z.object({
  /** A `ManualSection.id` from the request. */
  sectionId: z.string().min(1),
  /** Optionally, what in that section answers the question. */
  note: z.string().optional(),
});
export type ManualCitation = z.infer<typeof ManualCitation>;

export const ManualAnswer = z.object({
  /** Plain language, for a technician holding the component. */
  answer: z.string().min(1).max(1200),
  /** Do the sections supplied actually settle the question? False is a legitimate answer. */
  covered: z.boolean(),
  citations: z.array(ManualCitation),
});
export type ManualAnswer = z.infer<typeof ManualAnswer>;

/** Alphanumerics only, folded: how an identifier is compared with the context it must come from. */
const fold = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Identifier-shaped runs in `text` that appear nowhere in `context`.
 *
 * A part number, a document id, a material number: five or more characters of one run with
 * four or more digits in it. Everyday figures are shorter or thinner than that — `50 lb·in`,
 * `p. 12`, `M8`, `0.05 mm` are not identifiers, while `R900561274`, `104-1044-005` and
 * `AX438768117869en-000101` are. Separators are ignored on both sides, so an answer may
 * respell what the source printed but may not invent it.
 *
 * A big round figure (`12000 psi`) does trip it, and that is right rather than a false
 * positive: prompt rule 1 says a figure the context does not carry may not be stated either.
 *
 * This is the mechanical half of "never produce a part number": a model that has one of
 * these to say can only be repeating something it was handed.
 */
export function unsupportedIdentifiers(text: string, context: string[]): string[] {
  const haystack = fold(context.join(" "));
  const out: string[] = [];
  for (const run of text.match(/[A-Za-z0-9][A-Za-z0-9-]{4,}/g) ?? []) {
    const digits = run.replace(/[^0-9]/g, "").length;
    if (digits < 4) continue;
    if (haystack.includes(fold(run))) continue;
    if (!out.includes(run)) out.push(run);
  }
  return out;
}

/** Everything the schema cannot say, checked the same way by the proxy and by the bench. */
export function checkAnswer(req: ManualRequest, res: ManualAnswer): string[] {
  const errors: string[] = [];
  const known = new Set(req.sections.map((s) => s.id));
  const seen = new Set<string>();
  res.citations.forEach((c, i) => {
    if (!known.has(c.sectionId)) errors.push(`citations[${i}]: "${c.sectionId}" is not one of the sections you were given`);
    if (seen.has(c.sectionId)) errors.push(`citations[${i}]: "${c.sectionId}" is cited twice`);
    seen.add(c.sectionId);
  });
  if (res.covered && res.citations.length === 0) {
    errors.push("covered: an answer the literature settles must cite the section that settles it");
  }
  const context = [
    req.question,
    ...req.sections.flatMap((s) => [s.title, s.sourceId, s.locator]),
    ...req.spec.flatMap((s) => [s.label, s.value]),
    ...req.parts.flatMap((p) => [p.itemNo, p.partNo, p.desc]),
  ];
  const invented = unsupportedIdentifiers([res.answer, ...res.citations.map((c) => c.note ?? "")].join(" "), context);
  for (const id of invented) {
    errors.push(`answer: "${id}" appears in none of the sections, the specification, or the parts you were given — repeat only the identifiers and figures written there`);
  }
  return errors;
}
