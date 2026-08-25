import type { BomLine, Evidence, FamilyBundle, Kit, Procedure, Provenance, RepairParadigm } from "@resolver/schemas";
import { isDetermined, parse, referencedPositions, resolve, type Diagnostic, type RepairPacket } from "@resolver/core/browser";
import type { BomRow, DecodeSegment, EvidenceItem, KitRow, ProcedureRow, ProvenanceInfo, SpecRow } from "@resolver/ui";

/** Everything a screen shows, derived from the evidence log by calling the pure resolver. */
export interface Derived {
  packet: RepairPacket;
  /** Parser diagnostics for the most recent code-text evidence, so holes can say why. */
  diagnostics: Diagnostic[];
}

export function derive(bundle: FamilyBundle, log: Evidence[]): Derived {
  const packet = resolve(bundle, log);
  const lastCode = [...packet.evidenceTrail].reverse().find((e) => e.kind === "codeText" && typeof e.raw === "string");
  const diagnostics = lastCode ? parse(bundle.grammar, lastCode.raw as string).diagnostics : [];
  return { packet, diagnostics };
}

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

function summarize(bundle: FamilyBundle, e: Evidence): string {
  if (e.kind === "codeText" && typeof e.raw === "string") return `Code "${e.raw}"`;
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

export type SectionKey = "diagram" | "bom" | "kits" | "procedures" | "spec" | "replacement";

/** The resolved screen leads with what the family's repair paradigm needs (PRD §5.3, F14). */
export function paradigmOrder(paradigm: RepairParadigm): SectionKey[] {
  switch (paradigm) {
    case "cartridgeKit":
      return ["kits", "diagram", "bom", "procedures", "spec", "replacement"];
    case "replaceUnit":
      return ["replacement", "spec", "diagram", "bom", "kits", "procedures"];
    case "valveService":
      return ["spec", "kits", "bom", "diagram", "procedures", "replacement"];
    case "piecePart":
    default:
      return ["diagram", "bom", "kits", "procedures", "spec", "replacement"];
  }
}

export function formatDuration(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return "not yet resolved";
  const ms = Math.max(0, new Date(endedAt).getTime() - new Date(startedAt).getTime());
  const s = Math.round(ms / 1000);
  return s < 60 ? `resolved in ${s}s` : `resolved in ${Math.floor(s / 60)}m ${s % 60}s`;
}
