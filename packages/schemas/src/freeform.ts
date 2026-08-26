/**
 * Freeform evidence: the wire contract (TDD §7.1, execution plan Sprint 6.2).
 *
 * A technician describes what is on the bench — "splined shaft, SAE B flange, rear ports" —
 * and the model maps those words onto the *family's own* vocabulary. It picks among tokens;
 * it never invents one, never completes a code, and never resolves anything. Every mapping
 * comes back as a suggestion the technician taps before it is evidence at all.
 *
 * The vocabulary travels in the request, because the proxy knows nothing about families
 * (`packages/proxy/CLAUDE.md`). The bench sends only the positions that are still open and
 * only the tokens still in their domains, so a suggestion can never name something `narrow`
 * has already ruled out — the resolver's current state is the model's whole option set.
 *
 * Two positions are held back deliberately:
 *   - a `safetyCritical` one. A transcription may settle those (a technician confirms the
 *     characters they can see stamped on the plate); an *interpretation* of prose may not.
 *     They are asked instead, by a discriminator that comes with its `howTo`.
 *   - one already determined. There is nothing left to suggest.
 *
 * Nothing here is a fact. A suggestion becomes `Evidence{kind:"codeFragment", source:"model"}`
 * only when the technician applies it, and `resolve` treats it like any other evidence.
 */
import { z } from "zod";

/** One legal value of one open position, as the model sees it: the printed value and what it means. */
export const FreeformToken = z.object({
  // "" is legal — the "(without code)" row of a type-code table, where absence is a value.
  value: z.string(),
  meaning: z.string().min(1),
});
export type FreeformToken = z.infer<typeof FreeformToken>;

export const FreeformPosition = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  tokens: z.array(FreeformToken).min(1),
});
export type FreeformPosition = z.infer<typeof FreeformPosition>;

export const FreeformRequest = z.object({
  /** What the technician wrote. Long enough for a paragraph, short enough to be a description. */
  text: z.string().min(1).max(2000),
  family: z.object({
    displayName: z.string().min(1),
    manufacturer: z.string().min(1),
    series: z.string().min(1),
  }),
  /** Every position still open, with the tokens still in its domain. The whole option set. */
  vocabulary: z.array(FreeformPosition).min(1),
});
export type FreeformRequest = z.infer<typeof FreeformRequest>;

export const FreeformSuggestion = z.object({
  positionId: z.string().min(1),
  /** Must be one of that position's token values, verbatim. */
  value: z.string(),
  /** The model's own probability that this is what the words describe. Shown, never acted on. */
  confidence: z.number().min(0).max(1),
  /** The words in the technician's own text this reads from — verbatim, so it can be checked. */
  quote: z.string().min(1),
  /** One line: how those words mean that token. The technician judges the mapping, not the model. */
  why: z.string().min(1),
});
export type FreeformSuggestion = z.infer<typeof FreeformSuggestion>;

export const FreeformSuggestions = z.object({
  suggestions: z.array(FreeformSuggestion),
  /** Phrases the vocabulary has no home for — shown, so a description is never silently half-read. */
  unmatched: z.array(z.string()),
});
export type FreeformSuggestions = z.infer<typeof FreeformSuggestions>;

/** Letters and digits only, folded to lower case: how a quote is compared with the text it claims. */
const fold = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Everything a schema cannot say, checked identically by the proxy (before it answers) and
 * the bench (before it shows anything): the position was offered, the value is one of that
 * position's tokens, the quote is really in the technician's text, and no position is
 * claimed twice. A model that fails these is retried with the errors, then refused.
 */
export function checkSuggestions(req: FreeformRequest, res: FreeformSuggestions): string[] {
  const errors: string[] = [];
  const positions = new Map(req.vocabulary.map((p) => [p.id, p]));
  const haystack = fold(req.text);
  const seen = new Set<string>();
  res.suggestions.forEach((s, i) => {
    const where = `suggestions[${i}]`;
    const position = positions.get(s.positionId);
    if (!position) {
      errors.push(`${where}: ${s.positionId} is not one of the open positions you were given`);
      return;
    }
    if (!position.tokens.some((t) => t.value === s.value)) {
      errors.push(`${where}: "${s.value}" is not a legal value of ${s.positionId} — choose one of the values you were given, verbatim`);
    }
    if (!haystack.includes(fold(s.quote))) {
      errors.push(`${where}: the quote "${s.quote}" does not appear in the description — quote the technician's own words`);
    }
    if (seen.has(s.positionId)) errors.push(`${where}: ${s.positionId} is already settled by an earlier suggestion — one suggestion per position`);
    seen.add(s.positionId);
  });
  return errors;
}
