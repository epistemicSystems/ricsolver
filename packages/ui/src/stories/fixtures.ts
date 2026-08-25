/**
 * Story fixtures. Content mirrors data/families/fixture-tiny — the synthetic family the
 * whole repo tests against — so nothing here pretends to be a real part number.
 */
import type { BomRow } from "../components/BomTable";
import type { DecodeSegment } from "../components/DecodeStrip";
import type { EvidenceItem } from "../components/EvidenceTrail";
import type { KitRow } from "../components/KitList";
import type { ProcedureRow } from "../components/ProcedureList";
import type { ProvenanceInfo } from "../components/ProvenanceBadge";
import type { SpecRow } from "../components/SpecList";

export const validated: ProvenanceInfo = {
  status: "validated",
  sourceId: "fixture",
  locator: "synthetic",
  extractedBy: "human",
  validatedBy: "fixture",
  validatedAt: "2026-01-01T00:00:00Z",
};
export const draft: ProvenanceInfo = { status: "draft", sourceId: "RE 92711", locator: "p. 14, table 6", extractedBy: "model" };
export const placeholder: ProvenanceInfo = { status: "placeholder", sourceId: "distributor", locator: "gated parts list; number withheld", extractedBy: "human" };

/** FX 20 C1/10L-VM, fully determined. */
export const segmentsFull: DecodeSegment[] = [
  { id: "type", label: "Type", value: "FX", meaning: "Fixture axial piston pump" },
  { id: "size", label: "Size (cc)", separatorBefore: " ", value: "20", meaning: "20 cc/rev" },
  { id: "control", label: "Control", separatorBefore: " ", value: "C1", meaning: "Load sensing, variant 1" },
  { id: "rev", label: "Series revision", separatorBefore: "/", value: "10", meaning: "Series 10" },
  { id: "rot", label: "Rotation", value: "L", meaning: "Counter-clockwise", safetyCritical: true },
  { id: "seals", label: "Seals", separatorBefore: "-", value: "V", meaning: "FKM" },
  { id: "ports", label: "Ports", value: "M", meaning: "Metric ports", optional: true },
];

/** FX 45 ?/10-N: control unreadable, rotation missing, ports absent (optional). */
export const segmentsPartial: DecodeSegment[] = [
  { id: "type", label: "Type", value: "FX", meaning: "Fixture axial piston pump" },
  { id: "size", label: "Size (cc)", separatorBefore: " ", value: "45", meaning: "45 cc/rev" },
  {
    id: "control",
    label: "Control",
    separatorBefore: " ",
    value: null,
    domain: [
      { value: "A", meaning: "Pressure control" },
      { value: "B", meaning: "Flow control" },
      { value: "C1", meaning: "Load sensing, variant 1" },
    ],
    message: 'unrecognized Control at "?/10"',
  },
  { id: "rev", label: "Series revision", separatorBefore: "/", value: "10", meaning: "Series 10" },
  {
    id: "rot",
    label: "Rotation",
    value: null,
    domain: [
      { value: "R", meaning: "Clockwise" },
      { value: "L", meaning: "Counter-clockwise" },
    ],
    safetyCritical: true,
    required: true,
    message: "missing Rotation",
  },
  { id: "seals", label: "Seals", separatorBefore: "-", value: "N", meaning: "NBR" },
  { id: "ports", label: "Ports", value: null, optional: true, domain: [{ value: "M", meaning: "Metric ports" }, { value: "S", meaning: "SAE ports" }] },
];

export const bomRows: BomRow[] = [
  { itemNo: "1", partNo: "FX-HSG-20", desc: "Housing, size 20", qty: 1, provenance: validated },
  { itemNo: "7", partNo: "FX-SEAL-V", desc: "Shaft seal, FKM", qty: 1, provenance: validated },
  { itemNo: "12", partNo: "FX-VP-L", desc: "Valve plate, CCW", qty: 1, provenance: validated, notes: "Match rotation arrow on housing." },
  { itemNo: "20", partNo: "FX-BRG", desc: "Bearing", qty: 2, provenance: draft },
];

export const bomUndetermined: BomRow[] = [
  { itemNo: "12", partNo: "FX-VP-R", desc: "Valve plate, CW", qty: 1, provenance: validated, reason: "needs Rotation" },
  { itemNo: "12", partNo: "FX-VP-L", desc: "Valve plate, CCW", qty: 1, provenance: validated, reason: "needs Rotation" },
];

export const kits: KitRow[] = [{ kitId: "seal-v", partNo: "FX-SK-V", name: "Seal kit, FKM", includes: ["7"], provenance: validated }];
export const kitsUndetermined: KitRow[] = [
  { kitId: "seal-n", partNo: "FX-SK-N", name: "Seal kit, NBR", includes: ["7"], provenance: validated },
  { kitId: "seal-v", partNo: "FX-SK-V", name: "Seal kit, FKM", includes: ["7"], provenance: validated },
];

export const procedures: ProcedureRow[] = [
  { id: "shaft-seal", title: "Shaft seal replacement", sourceId: "fixture-service-manual", locator: "§4.2", provenance: validated },
  { id: "valve-plate", title: "Valve plate orientation and torque", sourceId: "fixture-service-manual", locator: "§6.1, table 3", provenance: draft },
];

export const spec: SpecRow[] = [
  { id: "type", label: "Type", value: "FX", meaning: "Fixture axial piston pump" },
  { id: "size", label: "Size (cc)", value: "20", meaning: "20 cc/rev" },
  { id: "control", label: "Control", value: "C1", meaning: "Load sensing, variant 1" },
  { id: "rev", label: "Series revision", value: "10", meaning: "Series 10" },
  { id: "rot", label: "Rotation", value: "L", meaning: "Counter-clockwise", safetyCritical: true },
  { id: "seals", label: "Seals", value: "V", meaning: "FKM" },
  { id: "ports", label: "Ports", value: null, meaning: null },
];

export const evidence: EvidenceItem[] = [
  { id: "e1", kind: "codeText", source: "ocr", confidence: 0.82, summary: 'Code "FX 45 ?/10-N"' },
  { id: "e2", kind: "discriminatorAnswer", source: "manual", confidence: 1, summary: "Which way does the shaft turn? → Clockwise" },
  { id: "e3", kind: "codeFragment", source: "manual", confidence: 1, summary: "Control = C1", retracted: true },
  { id: "e4", kind: "attribute", source: "model", confidence: 0.6, summary: "splined shaft, SAE B (suggested)" },
];

export const diagramSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480" role="img" aria-label="Fixture FX exploded view">
  <defs>
    <marker id="fx-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" class="rs-arrow"/>
    </marker>
  </defs>
  <line x1="30" y1="240" x2="770" y2="240" class="rs-centreline"/>
  <g id="anchor-shaft" class="rs-anchor">
    <rect x="60" y="222" width="190" height="36" rx="6" class="rs-part"/>
    <path d="M72 230 h22 M72 240 h22 M72 250 h22" class="rs-detail"/>
    <path d="M120 205 a45 45 0 0 1 70 -10" class="rs-rotation" marker-end="url(#fx-arrow)"/>
    <text x="155" y="180" text-anchor="middle" class="rs-note">rotation</text>
  </g>
  <g id="anchor-seal" class="rs-anchor">
    <ellipse cx="268" cy="240" rx="9" ry="42" class="rs-part rs-seal"/>
  </g>
  <ellipse cx="302" cy="240" rx="9" ry="54" class="rs-part"/>
  <ellipse cx="524" cy="240" rx="9" ry="54" class="rs-part"/>
  <rect x="330" y="150" width="170" height="180" rx="18" class="rs-part rs-housing"/>
  <text x="415" y="250" text-anchor="middle" class="rs-stamp">FX</text>
  <ellipse cx="584" cy="240" rx="12" ry="72" class="rs-part"/>
  <rect x="626" y="180" width="120" height="120" rx="10" class="rs-part"/>
  <circle cx="666" cy="220" r="10" class="rs-port"/>
  <circle cx="706" cy="260" r="10" class="rs-port"/>
  <g id="item-1" data-item="1">
    <line x1="415" y1="150" x2="415" y2="92" class="rs-leader"/>
    <circle cx="415" cy="72" r="18" class="rs-callout"/>
    <text x="415" y="77" text-anchor="middle" class="rs-callout-label">1</text>
  </g>
  <g id="item-7" data-item="7">
    <line x1="268" y1="282" x2="232" y2="352" class="rs-leader"/>
    <circle cx="222" cy="370" r="18" class="rs-callout"/>
    <text x="222" y="375" text-anchor="middle" class="rs-callout-label">7</text>
  </g>
  <g id="item-20" data-item="20">
    <line x1="302" y1="294" x2="330" y2="398" class="rs-leader"/>
    <line x1="524" y1="294" x2="360" y2="404" class="rs-leader"/>
    <circle cx="345" cy="416" r="18" class="rs-callout"/>
    <text x="345" y="421" text-anchor="middle" class="rs-callout-label">20</text>
  </g>
  <g id="item-12" data-item="12">
    <line x1="584" y1="168" x2="606" y2="92" class="rs-leader"/>
    <circle cx="612" cy="72" r="18" class="rs-callout"/>
    <text x="612" y="77" text-anchor="middle" class="rs-callout-label">12</text>
  </g>
</svg>`;
