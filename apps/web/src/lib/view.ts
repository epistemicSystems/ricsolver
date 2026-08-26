import type { BomLine, Diagram, Evidence, FamilyBundle, Kit, Procedure, Provenance, RepairParadigm } from "@resolver/schemas";
import type { FreeformSuggestion } from "@resolver/schemas/freeform";
import type { ManualCitation } from "@resolver/schemas/manual";
import {
  codeEvidence,
  holes,
  isDetermined,
  nextDiscriminator,
  parse,
  referencedPositions,
  resolve,
  type Diagnostic,
  type RepairPacket,
} from "@resolver/core/browser";
import type {
  BomRow,
  DecodeSegment,
  EvidenceItem,
  FreeformSuggestionRow,
  KitRow,
  ManualCitationRow,
  ProcedureRow,
  ProvenanceInfo,
  SessionMethod,
  SessionRow,
  SpecRow,
} from "@resolver/ui";
import type { Session } from "../store/types";

/** Everything a screen shows, derived from the evidence log by calling the pure resolver. */
export interface Derived {
  packet: RepairPacket;
  /** Parser diagnostics for the most recent code-text evidence, so holes can say why. */
  diagnostics: Diagnostic[];
}

export function derive(bundle: FamilyBundle, log: Evidence[]): Derived {
  const packet = resolve(bundle, log);
  const lastCode = [...packet.evidenceTrail].reverse().find((e) => e.kind === "codeText" && typeof e.raw === "string");
  // Re-parsed with the same claim about its extent the resolver used, so the strip explains a tail
  // left open by a partial read rather than reporting it as a settled absence.
  const diagnostics = lastCode ? parse(bundle.grammar, lastCode.raw as string, lastCode.complete === false ? { complete: false } : {}).diagnostics : [];
  return { packet, diagnostics };
}

/** The in-progress code field, decoded as you type: the same resolver over a one-entry log. */
export function liveDecode(bundle: FamilyBundle, text: string): Derived | null {
  const t = text.trim();
  return t ? derive(bundle, [codeEvidence("live", t)]) : null;
}

// ---------------------------------------------------------------------------
// Bench state. Derived, never routed-to blindly (handoff v2 §Interactions).
// ---------------------------------------------------------------------------
export type BenchState = "entry" | "resolving" | "resolved";

export function benchState(packet: RepairPacket, session: Pick<Session, "accepted">): BenchState {
  if (packet.evidenceTrail.length === 0) return "entry";
  if (packet.status === "resolved" && (session.accepted || packet.candidateCount === 1)) return "resolved";
  return "resolving";
}

export const countLabel = (count: number): string => (count === 1 ? "1 variant — fully determined" : `${count.toLocaleString()} variants match`);

/**
 * The question to ask once the repair is resolved but variants remain ("Narrow further — optional"):
 * the resolver's own ranking over every non-optional hole, since `packet.next` is null once
 * nothing the repair needs is open.
 */
export function optionalDiscriminator(bundle: FamilyBundle, packet: RepairPacket) {
  if (packet.status !== "resolved") return null;
  const optional = new Set(bundle.grammar.positions.filter((p) => p.optional).map((p) => p.id));
  const open = new Set(holes(packet.ast).filter((h) => !optional.has(h)));
  return open.size ? nextDiscriminator(bundle, packet.ast, open) : null;
}

/** The paradigm whose packet is one kit number and its contents rather than a piece-part BOM (PRD §5.3, F14). */
export const kitLed = (paradigm: RepairParadigm): boolean => paradigm === "cartridgeKit";

/** The paradigm whose packet leads with the spool — the safety-critical positions — then coil, seals, and kits (PRD §5.3). */
export const spoolLed = (paradigm: RepairParadigm): boolean => paradigm === "valveService";

/** The paradigm that is not rebuilt at all: the packet leads with the replacement code and where to get it (PRD §5.3). */
export const unitLed = (paradigm: RepairParadigm): boolean => paradigm === "replaceUnit";

/** The safety-critical rows of the spec: what a valve packet leads with. */
export const toSafetySpec = (bundle: FamilyBundle, packet: RepairPacket): SpecRow[] => toSpec(bundle, packet).filter((r) => r.safetyCritical);

// ---------------------------------------------------------------------------
// Diagram: which callouts apply, which are still undetermined, which parts a question is about.
// ---------------------------------------------------------------------------
const uniqueItems = (lines: BomLine[]): string[] => [...new Set(lines.map((l) => l.itemNo))];

export function diagramItems(packet: RepairPacket): { active: string[]; undetermined: string[] } {
  const active = uniqueItems(packet.selection.bom);
  const undetermined = uniqueItems(packet.selection.undetermined.bom).filter((i) => !active.includes(i));
  return { active, undetermined };
}

/** Item numbers whose BOM lines depend on any of the given positions: what a discriminator is about. */
export function itemsForPositions(bundle: FamilyBundle, positions: string[]): string[] {
  const wanted = new Set(positions);
  return uniqueItems(bundle.bom.filter((l) => [...referencedPositions(l.appliesWhen)].some((pid) => wanted.has(pid))));
}

export const partLabel = (diagram: Diagram | null, itemNo: string): string =>
  diagram?.parts.find((p) => p.itemNo === itemNo)?.label.toLowerCase() ?? `item ${itemNo}`;

// ---------------------------------------------------------------------------
// Packet → component view-models.
// ---------------------------------------------------------------------------
export function positionLabel(bundle: FamilyBundle, id: string): string {
  return bundle.grammar.positions.find((p) => p.id === id)?.label ?? id;
}

export const toProvenance = (p: Provenance): ProvenanceInfo => ({
  status: p.status,
  sourceId: p.sourceId,
  locator: p.locator,
  extractedBy: p.extractedBy,
  validatedBy: p.validatedBy,
  validatedAt: p.validatedAt,
});

export function toSegments(bundle: FamilyBundle, packet: RepairPacket, diagnostics: Diagnostic[]): DecodeSegment[] {
  const required = new Set(packet.requiredOpen);
  return bundle.grammar.positions.map((p) => {
    const slot = packet.ast[p.id];
    const diag = diagnostics.find((d) => d.position === p.id);
    const base: DecodeSegment = {
      id: p.id,
      label: p.label,
      separatorBefore: p.separatorBefore,
      optional: p.optional,
      safetyCritical: p.safetyCritical,
      required: required.has(p.id),
      message: diag?.message,
    };
    if (slot && isDetermined(slot)) return { ...base, value: slot.token.value, meaning: slot.token.meaning };
    const domain = slot && !isDetermined(slot) ? slot.domain : p.tokens;
    return { ...base, value: null, domain: domain.map((t) => ({ value: t.value, meaning: t.meaning })) };
  });
}

export function toSpec(bundle: FamilyBundle, packet: RepairPacket): SpecRow[] {
  return packet.spec.map((s) => ({ ...s, safetyCritical: bundle.grammar.positions.find((p) => p.id === s.id)?.safetyCritical }));
}

export const requiredOpenLabels = (bundle: FamilyBundle, packet: RepairPacket): string[] =>
  packet.requiredOpen.map((pid) => positionLabel(bundle, pid));

/** Positions the printer needs (non-optional) that are still holes. */
export const printHoles = (bundle: FamilyBundle, packet: RepairPacket): string[] =>
  bundle.grammar.positions.filter((p) => !p.optional && !isDetermined(packet.ast[p.id])).map((p) => p.label);

function needs(bundle: FamilyBundle, packet: RepairPacket, x: { appliesWhen: BomLine["appliesWhen"] }): string {
  const open = [...referencedPositions(x.appliesWhen)].filter((pid) => !isDetermined(packet.ast[pid]));
  return open.length ? `needs ${open.map((pid) => positionLabel(bundle, pid)).join(", ")}` : "";
}

const bomRow = (l: BomLine): BomRow => ({ itemNo: l.itemNo, partNo: l.partNo, desc: l.desc, qty: l.qty, notes: l.notes, provenance: toProvenance(l.provenance) });

export const toBomRows = (lines: BomLine[]): BomRow[] => lines.map(bomRow);

export const toUndeterminedBomRows = (bundle: FamilyBundle, packet: RepairPacket, lines: BomLine[]): BomRow[] =>
  lines.map((l) => ({ ...bomRow(l), reason: needs(bundle, packet, l) }));

export const toKitRows = (kits: Kit[]): KitRow[] =>
  kits.map((k) => ({ kitId: k.kitId, partNo: k.partNo, name: k.name, includes: k.includes, provenance: toProvenance(k.provenance) }));

export const toProcedureRows = (ps: Procedure[]): ProcedureRow[] =>
  ps.map((p) => ({ id: p.id, title: p.title, sourceId: p.sourceId, locator: p.locator, provenance: toProvenance(p.provenance) }));

// ---------------------------------------------------------------------------
// The model-assisted cards (plan Sprint 6.2). Both map a wire shape onto component
// props against the family's own data — a suggestion's meaning and a citation's
// locator come from the bundle, never from what the model said they were.
// ---------------------------------------------------------------------------

/** Suggestions → chips. `applied` marks the ones already tapped; dismissed ones are filtered out. */
export function toSuggestionRows(bundle: FamilyBundle, suggestions: FreeformSuggestion[], applied: string[] = []): FreeformSuggestionRow[] {
  return suggestions.map((s) => {
    const token = bundle.grammar.positions.find((p) => p.id === s.positionId)?.tokens.find((t) => t.value === s.value);
    return {
      id: s.positionId,
      positionLabel: positionLabel(bundle, s.positionId),
      value: s.value,
      meaning: token?.meaning ?? s.value,
      quote: s.quote,
      why: s.why,
      confidence: s.confidence,
      applied: applied.includes(s.positionId),
    };
  });
}

/** Citations → rows, titled and located from `procedures.json` rather than from the answer. */
export function toCitationRows(bundle: FamilyBundle, citations: ManualCitation[]): ManualCitationRow[] {
  return citations.flatMap((c) => {
    const p = bundle.procedures.find((x) => x.id === c.sectionId);
    if (!p) return [];
    return [{ sectionId: p.id, title: p.title, sourceId: p.sourceId, locator: p.locator, ...(c.note ? { note: c.note } : {}) }];
  });
}

function summarize(bundle: FamilyBundle, e: Evidence): string {
  if (e.kind === "codeText" && typeof e.raw === "string") return `Code "${e.raw}" (${e.source === "ocr" ? "nameplate photo" : "typed"})`;
  if (e.kind === "familyGuess") return `Family: ${bundle.family.displayName}`;
  if (e.kind === "discriminatorAnswer" && e.raw && typeof e.raw === "object" && "discriminator" in e.raw) {
    const raw = e.raw as { discriminator: string; label: string };
    const d = bundle.discriminators.find((x) => x.id === raw.discriminator);
    return `${d?.question ?? raw.discriminator} → ${raw.label}`;
  }
  if ("eq" in e.implies) {
    const [pid, v] = e.implies.eq;
    const tok = bundle.grammar.positions.find((p) => p.id === pid)?.tokens.find((t) => t.value === v);
    return `${positionLabel(bundle, pid)} = ${v}${tok ? ` (${tok.meaning})` : ""}`;
  }
  if ("in" in e.implies) return `${positionLabel(bundle, e.implies.in[0])} ∈ {${e.implies.in[1].join(", ")}}`;
  return e.kind;
}

/** The full log for display: retraction markers fold into a `retracted` flag on their target. */
export function toEvidenceItems(bundle: FamilyBundle, log: Evidence[]): EvidenceItem[] {
  const retracted = new Set(log.filter((e) => e.retracts).map((e) => e.retracts!));
  return log
    .filter((e) => !e.retracts)
    .map((e) => ({ id: e.id, kind: e.kind, source: e.source, confidence: e.confidence, summary: summarize(bundle, e), retracted: retracted.has(e.id) }));
}

// ---------------------------------------------------------------------------
// Export.
// ---------------------------------------------------------------------------

/** `packet_FX-20-C1-10L-VM.json`, or `failed-parts_…` when marks are being exported. */
export function exportFileName(packet: RepairPacket, failedParts: boolean): string {
  const base = packet.replacementCode ? packet.replacementCode.replace(/[ /]/g, "-") : `${packet.familyId}-partial`;
  return `${failedParts ? "failed-parts" : "packet"}_${base}.json`;
}

// ---------------------------------------------------------------------------
// Sessions → the bench log (TDD §6 Timing). The north-star number is seconds from `startedAt`
// to the first repair-resolved moment; everything else on a row is read back from the log.
// ---------------------------------------------------------------------------
export type BundleLookup = (familyId: string) => FamilyBundle | undefined;

/** Seconds from start to repair-resolved, or null while the session is still open. */
export function secondsToResolve(session: Pick<Session, "startedAt" | "resolvedAt">): number | null {
  if (!session.resolvedAt) return null;
  return Math.max(0, Math.round((new Date(session.resolvedAt).getTime() - new Date(session.startedAt).getTime()) / 1000));
}

export const formatSeconds = (s: number): string => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);

export function formatDuration(startedAt: string, endedAt: string | null): string {
  const s = secondsToResolve({ startedAt, resolvedAt: endedAt });
  return s === null ? "not yet resolved" : `resolved in ${formatSeconds(s)}`;
}

/** How the session began, from its first entry: a typed code, a confirmed nameplate read, or the family alone. */
export function sessionMethod(session: Pick<Session, "evidence">): SessionMethod {
  const first = session.evidence[0];
  if (first?.kind === "codeText") return first.source === "ocr" ? "ocr" : "typed";
  return "family";
}

/** The code the session works from: the latest code text still in force, or null when none is. */
export function sessionCode(trail: Evidence[]): string | null {
  const last = [...trail].reverse().find((e) => e.kind === "codeText" && typeof e.raw === "string");
  return last ? (last.raw as string) : null;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** `2026-08-25` in local time — the bench's own calendar day, not UTC's. */
export const localDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** `2026-08-25 14:02` in local time: the log's date column, the same in every locale. */
export function formatStarted(iso: string): string {
  const d = new Date(iso);
  return `${localDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** The bench log, newest first; each session is resolved once more so its row can name the replacement code. */
export function toSessionRows(sessions: Session[], bundleFor: BundleLookup): SessionRow[] {
  return [...sessions]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((s) => {
      const bundle = bundleFor(s.familyId);
      const packet = bundle ? resolve(bundle, s.evidence) : null;
      const seconds = secondsToResolve(s);
      return {
        id: s.id,
        family: bundle?.family.displayName ?? s.familyId,
        code: sessionCode(packet?.evidenceTrail ?? []),
        method: sessionMethod(s),
        started: formatStarted(s.startedAt),
        duration: seconds === null ? null : formatSeconds(seconds),
        replacementCode: packet?.replacementCode ?? null,
      };
    });
}

/** `3 sessions · 2 resolved`. */
export function sessionCountLabel(rows: SessionRow[]): string {
  const resolved = rows.filter((r) => r.duration !== null).length;
  return `${rows.length} ${rows.length === 1 ? "session" : "sessions"} · ${resolved} resolved`;
}
