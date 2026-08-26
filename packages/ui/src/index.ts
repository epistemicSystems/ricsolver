/**
 * @resolver/ui — the resolver design system.
 *
 * Primitives are shadcn-style (Radix + Tailwind + cva). Domain components take plain
 * view-model props (strings, numbers, small shapes declared here), never core types,
 * so the app maps a RepairPacket onto them and the library stays dependency-free.
 */
import "./styles.css";

export { cn } from "./lib/utils";
export type { DiagramModel, DiagramPart, DiagramPrimitive } from "./lib/diagram-model";
export { buildDiagramSvg, DIAGRAM_SVG_VIEWBOX, type DiagramSvgMode, type DiagramSvgOptions } from "./lib/diagram-svg";

// Primitives
export * from "./components/Alert";
export * from "./components/Badge";
export * from "./components/Button";
export * from "./components/Card";
export * from "./components/Dialog";
export * from "./components/Input";
export * from "./components/Label";
export * from "./components/Popover";
export * from "./components/SectionHeading";
export * from "./components/Separator";
export * from "./components/Table";
export * from "./components/Tabs";
export * from "./components/Tooltip";

// Resolver
export * from "./components/AppShell";
export * from "./components/AskTheManual";
export * from "./components/BenchShell";
export * from "./components/BomTable";
export * from "./components/CandidateCounter";
export * from "./components/CodeInput";
export * from "./components/DecodeStrip";
export * from "./components/Diagram";
export * from "./components/DiagramThreeView";
export * from "./components/DiscriminatorCard";
export * from "./components/EvidenceTrail";
export * from "./components/FamilyChip";
export * from "./components/FreeformEvidence";
export * from "./components/KitList";
export * from "./components/NameplateCapture";
export * from "./components/PacketStatus";
export * from "./components/ProcedureList";
export * from "./components/ProvenanceBadge";
export * from "./components/ReplacementCode";
export * from "./components/SessionLog";
export * from "./components/SpecList";
