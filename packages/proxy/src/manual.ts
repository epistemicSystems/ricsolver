/**
 * Ask-the-manual (TDD §7.1, PRD §5.3, execution plan Sprint 6.2).
 *
 * A resolved packet already names the parts. What it cannot do is read the service
 * literature aloud: which section covers reversing the rotation, where the torque figure
 * is printed, whether the manual says anything at all about the question in hand. That is
 * this route, and it is display only — the answer never becomes evidence and never touches
 * `resolve`.
 *
 * The context is the whole of what the bench carries: the sections indexed in
 * `procedures.json`, this unit's specification, and its applicable parts. `checkAnswer`
 * holds the model to it — a citation must name a section it was given, a covered answer
 * must cite one, and an identifier that appears nowhere in the context is refused outright.
 * A model with nothing to go on has one honest move left, `covered: false`, and the prompt
 * says so plainly.
 */
import { ManualAnswer, checkAnswer, type ManualAnswer as ManualAnswerType, type ManualRequest } from "@resolver/schemas/manual";
import { issueLines, runValidated, type Prompt, type TextTransport, type Validated } from "./model.ts";

export const MANUAL_INSTRUCTIONS = `You answer a technician's question about one hydraulic component from the sections of its service literature that you are given. You are an index, not an authority.

You are given what the bench carries: the sections its family data indexes — a title, the document id, and where in that document the section is — plus this unit's resolved specification and the parts that apply to it. You do not have the literature itself. The technician does, or can get it; what they need from you is which part of it to open, and what it is called.

Rules, in order of importance:
1. Everything you say comes from what you were given. Never state a torque, a clearance, a pressure, a part number, an item number, or a document id that is not written in the sections, the specification, or the parts list in front of you. Where a locator itself carries the figure, repeating it is exactly right — that is the one way you can give a number.
2. Cite. Any answer the sections settle names the sections it came from, by their ids. An answer with no citation is not an answer.
3. When what you were given does not settle the question, say so: covered false, one plain sentence about what the bench holds and what it does not, and the nearest section worth opening if there is one. This is a good answer, not a failure.
4. Never diagnose, never assess wear from a description, never recommend replacing a part the question did not raise, and never tell the technician what their unit is — it is already resolved, and the specification you were given is what it is.
5. Two or three sentences, in plain language, for someone standing at a bench with the component in their hands. Do not restate the question and do not hedge decoratively.

Reply with one JSON object and nothing else:
{"answer": "<plain language>", "covered": <true if the sections settle it, false otherwise>, "citations": [{"sectionId": "<id you were given>", "note": "<what in it answers this>"}]}`;

/** What every rejection on this route repeats: an honest "not covered" beats an invented figure. */
export const MANUAL_REPAIR_HINT =
  'Never invent an identifier or a figure to satisfy the schema — {"covered": false} with an empty citations array is a valid answer, and is the right one when what you were given does not settle the question.';

export function manualPrompt(req: ManualRequest): Prompt {
  const { family } = req;
  const lines = [
    `Unit: ${family.displayName} — ${family.manufacturer} ${family.series}, revision ${family.revision}. Already resolved; this is the unit the question is about.`,
    "",
    "Specification, as resolved:",
    ...(req.spec.length ? req.spec.map((s) => `  - ${s.label}: ${s.value}`) : ["  (none)"]),
    "",
    "Parts that apply to this unit:",
    ...(req.parts.length ? req.parts.map((p) => `  - item ${p.itemNo} — ${p.partNo} — ${p.desc}`) : ["  (none in the bundle)"]),
    "",
    "Sections of the service literature the bench indexes. You may cite these and nothing else:",
    ...req.sections.map((s) => `  [${s.id}] ${s.title} — ${s.sourceId}, ${s.locator}`),
    "",
    "The technician asks:",
    `"""`,
    req.question.trim(),
    `"""`,
  ];
  return { system: MANUAL_INSTRUCTIONS, user: lines.join("\n") };
}

/** One question → one validated, cited answer. Never evidence; the bench shows it and stops. */
export async function answerFromManual(transport: TextTransport, req: ManualRequest, maxAttempts = 2): Promise<Validated<ManualAnswerType>> {
  const prompt = manualPrompt(req);
  return runValidated<ManualAnswerType>({
    name: transport.name,
    what: "a cited answer",
    maxAttempts,
    complete: (attempts) => transport.complete(prompt, attempts),
    validate: (raw) => {
      const checked = ManualAnswer.safeParse(raw);
      if (!checked.success) return { ok: false, errors: issueLines(checked.error.issues) };
      const errors = checkAnswer(req, checked.data);
      return errors.length ? { ok: false, errors } : { ok: true, value: checked.data };
    },
  });
}
