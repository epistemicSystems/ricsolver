/**
 * Freeform evidence (TDD §7.1, execution plan Sprint 6.2).
 *
 * "Splined shaft, SAE B, rear ports" is evidence a technician already has and cannot type
 * as a code. This route maps those words onto the family's own vocabulary — nothing more.
 * The vocabulary arrives in the request (the proxy knows no families), it holds only the
 * boxes still open and only the values still in their domains, and `checkSuggestions`
 * refuses anything outside it, anything the technician's own text does not say, and any
 * second opinion about a box already suggested.
 *
 * The model chooses among tokens. It never invents one, never writes a fact, and never
 * resolves: what comes back is a chip on the bench, and only a technician's tap makes it
 * `Evidence{kind:"codeFragment", source:"model"}` for `resolve` to narrow with.
 */
import { FreeformSuggestions, checkSuggestions, type FreeformRequest, type FreeformSuggestions as FreeformSuggestionsType } from "@resolver/schemas/freeform";
import { issueLines, runValidated, type Prompt, type TextTransport, type Validated } from "./model.ts";

export const FREEFORM_INSTRUCTIONS = `You map a technician's description of a hydraulic component onto the boxes of its model code. You are a translator, not an identifier.

You are given the boxes of one family's ordering code that are still open, and every value each box may take with what that value means. That list is the whole of your vocabulary and the whole of your option set.

Rules, in order of importance:
1. Only ever choose a value from the list you are given, spelled exactly as it is written there. Never invent a value, never name a box that is not listed, never reply with a whole model code, and never name a part number.
2. Say nothing the technician did not. Every suggestion carries a quote: their own words, copied verbatim from the description, that you read it from. If you cannot quote them, you have nothing to suggest.
3. Where two values fit the same words equally well, suggest neither and put the phrase in unmatched. Silence costs one question; a wrong suggestion costs a wrong part. The same goes for a phrase that describes something the boxes do not cover — wear, a symptom, an application, a serial number.
4. At most one suggestion per box.
5. confidence is your own probability that the box really takes that value given what they wrote. A description that names the value outright ("SAE B flange") is high; an inference from something adjacent ("it came off a press brake") is low. Never round it up to be helpful.
6. why is one short line: which words, and what makes them mean that value. The technician judges your mapping and needs enough to reject it.
7. Every phrase you did not use goes in unmatched, in the technician's words, so a description is never silently half-read.

Nothing you return is applied. The technician taps each suggestion, or does not, and a deterministic resolver does the rest; a suggestion you leave out is a question they get asked instead, which is always a safe outcome.

Reply with one JSON object and nothing else:
{"suggestions": [{"positionId": "<box id>", "value": "<one of its values>", "confidence": <0-1>, "quote": "<their words, verbatim>", "why": "<one line>"}], "unmatched": ["<phrase>"]}`;

/** What every rejection on this route repeats: suggesting nothing is always a legal answer. */
export const FREEFORM_REPAIR_HINT =
  "Do not stretch to fill the schema — an empty suggestions array is a valid answer, and is the right one for anything you cannot quote or cannot find in the list of values.";

/** One box and its remaining values, as the model is shown them. An empty value is "(without code)". */
const positionBlock = (p: FreeformRequest["vocabulary"][number]): string =>
  [`[${p.id}] ${p.label}`, ...p.tokens.map((t) => `  - ${t.value === "" ? '"" (the box is left empty)' : `"${t.value}"`} — ${t.meaning}`)].join("\n");

export function freeformPrompt(req: FreeformRequest): Prompt {
  const user = [
    `The technician is working on a ${req.family.displayName} (${req.family.manufacturer} ${req.family.series}).`,
    "",
    "They describe the unit in front of them:",
    `"""`,
    req.text.trim(),
    `"""`,
    "",
    "Boxes of this family's code that are still open, and every value each one may still take:",
    "",
    req.vocabulary.map(positionBlock).join("\n\n"),
  ].join("\n");
  return { system: FREEFORM_INSTRUCTIONS, user };
}

/**
 * One description → validated suggestions. Invalid output is retried with its own errors —
 * including the vocabulary errors, which is how a model that reached outside the list is
 * told what the list was — and then refused.
 */
export async function suggestFromDescription(
  transport: TextTransport,
  req: FreeformRequest,
  maxAttempts = 2,
): Promise<Validated<FreeformSuggestionsType>> {
  const prompt = freeformPrompt(req);
  return runValidated<FreeformSuggestionsType>({
    name: transport.name,
    what: "usable suggestions",
    maxAttempts,
    complete: (attempts) => transport.complete(prompt, attempts),
    validate: (raw) => {
      const checked = FreeformSuggestions.safeParse(raw);
      if (!checked.success) return { ok: false, errors: issueLines(checked.error.issues) };
      const errors = checkSuggestions(req, checked.data);
      return errors.length ? { ok: false, errors } : { ok: true, value: checked.data };
    },
  });
}
