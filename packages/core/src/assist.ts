/**
 * What a model may be told about a packet (execution plan Sprint 6.2).
 *
 * These are pure functions of (bundle, packet): the *rail*, not the call. No model is
 * reached from here and none ever will be — `packages/core` has no I/O, and the runtime
 * features sit on top of it. They live here because the bench and every harness that
 * exercises the same prompts have to build the identical request, for the same reason
 * `checkSuggestions` lives beside the schema it checks: two implementations of a safety
 * rule are one implementation and one liability.
 *
 * The rule `freeformVocabulary` encodes is the whole safety argument for freeform evidence:
 *
 *   - only positions that are still holes — there is nothing to suggest about a settled box;
 *   - only the tokens still in their domains, so the model's option set *is* the resolver's
 *     current state and a suggestion can never name something `narrow` has already ruled out;
 *   - never a `safetyCritical` position. A transcription may settle one of those — a
 *     technician confirms characters they can see stamped on the plate — but an
 *     interpretation of prose may not. Those are asked, with the discriminator's `howTo`.
 *
 * The schema types are imported as types only, so nothing of the wire contract is loaded at
 * runtime by a resolver that never speaks to a model.
 */
import type { FamilyBundle } from "@resolver/schemas";
import type { FreeformPosition, FreeformRequest } from "@resolver/schemas/freeform";
import type { ManualRequest, ManualSection } from "@resolver/schemas/manual";
import { isDetermined } from "./ast.js";
import type { RepairPacket } from "./resolve.js";

/** The boxes a description may speak to, with the values each may still take. */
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

/** Null when nothing is open: there is no question to ask, so there is no request to make. */
export function freeformRequest(bundle: FamilyBundle, packet: RepairPacket, text: string): FreeformRequest | null {
  const vocabulary = freeformVocabulary(bundle, packet);
  if (vocabulary.length === 0) return null;
  const { displayName, manufacturer, series } = bundle.family;
  return { text: text.trim(), family: { displayName, manufacturer, series }, vocabulary };
}

/** The sections the bundle indexes — the whole of what a question can be answered from. */
export const manualSections = (bundle: FamilyBundle): ManualSection[] =>
  bundle.procedures.map((p) => ({ id: p.id, title: p.title, sourceId: p.sourceId, locator: p.locator }));

/** Null when the family indexes no literature at all; there is then nothing to ask. */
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
