/**
 * The bench's side of the two text features (TDD §7.1, execution plan Sprint 6.2):
 * freeform evidence while a unit is being narrowed, ask-the-manual once its packet stands.
 *
 * Both sit on the model proxy (`packages/proxy`) and both are switched by their own env var,
 * so a bench can have one, the other, both, or — the default — neither. Offline, they hide.
 * No resolution path imports this file: `resolve(bundle, evidence)` is unchanged whether the
 * proxy answers, refuses, or does not exist.
 *
 * The two rules that make them safe live here, not in the model:
 *
 *   - **The vocabulary is the resolver's own state.** `freeformVocabulary` offers only boxes
 *     that are still holes, only the tokens still in their domains, and never a safety-critical
 *     box — a transcription may settle those, an interpretation of prose may not. Whatever
 *     comes back is checked against that same request again here, because a proxy is a network
 *     service and this is the last place before the evidence log.
 *   - **An answer is display only.** `askTheManual` returns text and citations for the screen.
 *     Nothing in this file writes evidence; `suggestionEvidence` is the one conversion, and it
 *     runs when a technician taps a chip.
 */
import type { Evidence, FamilyBundle } from "@resolver/schemas";
import { FreeformSuggestions, checkSuggestions, type FreeformPosition, type FreeformRequest, type FreeformSuggestion, type FreeformSuggestions as Suggestions } from "@resolver/schemas/freeform";
import { ManualAnswer, checkAnswer, type ManualRequest, type ManualSection } from "@resolver/schemas/manual";
import { isDetermined, type RepairPacket } from "@resolver/core/browser";

/** Each feature's only switch. Unset → its card never renders, on any screen. */
const env = (key: string): string => ((import.meta.env[key] as string | undefined) ?? "").trim();
export const freeformEndpoint = (): string => env("VITE_FREEFORM_URL");
export const freeformConfigured = (): boolean => freeformEndpoint() !== "";
export const manualEndpoint = (): string => env("VITE_MANUAL_URL");
export const manualConfigured = (): boolean => manualEndpoint() !== "";

/** Everything the technician should see. Anything else is reported as the feature failing. */
export class AssistError extends Error {}

/** One POST to the proxy, with what the technician is told for each way it can go wrong. */
async function ask<T>(endpoint: string, body: unknown, parse: (raw: unknown) => T, labels: { busy: string; failed: string }, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new AssistError(`${labels.failed} The bench could not reach it.`);
  }
  if (!res.ok) {
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after"));
      throw new AssistError(Number.isFinite(retry) && retry > 0 ? `${labels.busy} Try again in ${retry}s.` : `${labels.busy} Try again shortly.`);
    }
    if (res.status === 503) throw new AssistError(`${labels.failed} It is not configured on this bench.`);
    throw new AssistError(labels.failed);
  }
  return parse(await res.json().catch(() => null));
}

// ---------------------------------------------------------------------------
// Freeform evidence.
// ---------------------------------------------------------------------------

/**
 * The boxes a description may speak to: still open, not safety-critical, and carrying only
 * the values `narrow` has left in their domains. This is the model's entire option set, and
 * it is the resolver's current state — so a suggestion can never reopen something already
 * settled or name something already ruled out.
 */
export function freeformVocabulary(bundle: FamilyBundle, packet: RepairPacket): FreeformPosition[] {
  const out: FreeformPosition[] = [];
  for (const p of bundle.grammar.positions) {
    if (p.safetyCritical) continue;
    const slot = packet.ast[p.id];
    if (!slot || isDetermined(slot)) continue;
    out.push({ id: p.id, label: p.label, tokens: slot.domain.map((t) => ({ value: t.value, meaning: t.meaning })) });
  }
  return out;
}

export function freeformRequest(bundle: FamilyBundle, packet: RepairPacket, text: string): FreeformRequest | null {
  const vocabulary = freeformVocabulary(bundle, packet);
  if (vocabulary.length === 0) return null;
  const { displayName, manufacturer, series } = bundle.family;
  return { text: text.trim(), family: { displayName, manufacturer, series }, vocabulary };
}

/** One description → suggestions, re-checked here against the very request that went out. */
export async function readDescription(bundle: FamilyBundle, packet: RepairPacket, text: string, signal?: AbortSignal): Promise<Suggestions> {
  const endpoint = freeformEndpoint();
  if (!endpoint) throw new AssistError("Reading a description is not configured on this bench.");
  const request = freeformRequest(bundle, packet, text);
  if (!request) throw new AssistError("Every box this description could speak to is already settled.");
  return ask(
    endpoint,
    request,
    (raw) => {
      const parsed = FreeformSuggestions.safeParse(raw);
      if (!parsed.success) throw new AssistError("The description could not be read.");
      // The proxy checked this too. It is checked again because what arrives here is one
      // tap away from the evidence log, and a value outside the grammar must never get that far.
      if (checkSuggestions(request, parsed.data).length > 0) throw new AssistError("The description could not be read.");
      return parsed.data;
    },
    { busy: "The assistant is busy.", failed: "The description could not be read." },
    signal,
  );
}

/**
 * A tapped suggestion, as evidence. `source: "model"` and the model's own confidence, because
 * the mapping from words to token is the model's claim — the technician's claim is the words.
 * From here it is evidence like any other: it narrows, it shows in the trail, it retracts.
 */
export const suggestionEvidence = (id: string, s: Pick<FreeformSuggestion, "positionId" | "value" | "confidence">): Evidence => ({
  id,
  kind: "codeFragment",
  source: "model",
  confidence: s.confidence,
  implies: { eq: [s.positionId, s.value] },
  raw: { suggested: s.positionId },
});

// ---------------------------------------------------------------------------
// Ask-the-manual.
// ---------------------------------------------------------------------------

/** The sections the bundle indexes — the whole of what a question can be answered from. */
export const manualSections = (bundle: FamilyBundle): ManualSection[] =>
  bundle.procedures.map((p) => ({ id: p.id, title: p.title, sourceId: p.sourceId, locator: p.locator }));

export function manualRequest(bundle: FamilyBundle, packet: RepairPacket, question: string): ManualRequest | null {
  const sections = manualSections(bundle);
  if (sections.length === 0) return null;
  const { displayName, manufacturer, series, revision } = bundle.family;
  return {
    question: question.trim(),
    family: { displayName, manufacturer, series, revision },
    spec: packet.spec.filter((s) => s.value !== null).map((s) => ({ label: s.label, value: s.meaning ? `${s.value} — ${s.meaning}` : String(s.value) })),
    parts: packet.selection.bom.map((l) => ({ itemNo: l.itemNo, partNo: l.partNo, desc: l.desc })),
    sections,
  };
}

/** One question → one cited answer. Display only: nothing here becomes evidence, ever. */
export async function askTheManual(bundle: FamilyBundle, packet: RepairPacket, question: string, signal?: AbortSignal): Promise<ManualAnswer> {
  const endpoint = manualEndpoint();
  if (!endpoint) throw new AssistError("Asking the manual is not configured on this bench.");
  const request = manualRequest(bundle, packet, question);
  if (!request) throw new AssistError("This family's data indexes no sections to ask.");
  return ask(
    endpoint,
    request,
    (raw) => {
      const parsed = ManualAnswer.safeParse(raw);
      if (!parsed.success) throw new AssistError("The question could not be answered.");
      if (checkAnswer(request, parsed.data).length > 0) throw new AssistError("The question could not be answered.");
      return parsed.data;
    },
    { busy: "The assistant is busy.", failed: "The question could not be answered." },
    signal,
  );
}
