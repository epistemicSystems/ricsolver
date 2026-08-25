import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { BenchShell } from "./BenchShell";
import { BomTable } from "./BomTable";
import { Button } from "./Button";
import { CandidateCounter } from "./CandidateCounter";
import { Card } from "./Card";
import { CodeInput } from "./CodeInput";
import { DecodeStrip } from "./DecodeStrip";
import { Diagram } from "./Diagram";
import { DiagramThreeView } from "./DiagramThreeView";
import { DiscriminatorCard } from "./DiscriminatorCard";
import { EvidenceTrail } from "./EvidenceTrail";
import { FamilyChip } from "./FamilyChip";
import { KitList } from "./KitList";
import { NameplateCapture, type NameplateCapturePhase } from "./NameplateCapture";
import { PacketStatus } from "./PacketStatus";
import { ProcedureList, type ProcedureRow } from "./ProcedureList";
import { ReplacementCode } from "./ReplacementCode";
import { SectionHeading } from "./SectionHeading";
import { SpecList } from "./SpecList";
import { buildDiagramSvg } from "../lib/diagram-svg";
import {
  bomRows,
  cartridgeKits,
  diagramModel,
  evidence,
  familyChips,
  kitsWithPlaceholder,
  procedures,
  segmentsPartial,
  spec,
  validated,
} from "../stories/fixtures";

/**
 * The bench shell (iPad landscape, 1366×1024): one persistent two-pane frame across the three
 * screens. Diagram or capture on the left, the evidence-driven stack on the right. Each story is
 * one state of the same shell; every pane is composed from the catalog's components.
 */
const meta = {
  title: "Resolver/BenchShell",
  component: BenchShell,
  parameters: { layout: "fullscreen" },
  args: { leftLabel: "Diagram pane" },
} satisfies Meta<typeof BenchShell>;

export default meta;
type Story = StoryObj<typeof meta>;

const act = fn();
const DIAGRAM_HEIGHT = "calc(100vh - 320px)";
const isometricSvg = buildDiagramSvg(diagramModel, { stamp: "FX" });
const cartridgeProcedures: ProcedureRow[] = [
  { id: "cart-swap", title: "Cartridge replacement", sourceId: "fixture-service-manual", locator: "§3.4", provenance: validated },
];

/** Left pane while resolving or resolved: the exploded view with a 2D/3D toggle, and the mark-failed bar on a resolved piece-part packet. */
function DiagramPane(props: {
  threeD?: boolean;
  markBar?: boolean;
  active: string[];
  undetermined?: string[];
  selected?: string | null;
  anchor?: string | null;
  threeHighlight?: string[];
  threeLabel?: string;
  threeAnchor?: string | null;
}) {
  const [threeD, setThreeD] = React.useState(props.threeD ?? false);
  const [marking, setMarking] = React.useState(false);
  const [failed, setFailed] = React.useState<string[]>([]);
  const [selected, setSelected] = React.useState<string | null>(props.selected ?? null);
  const summary = failed.length
    ? `${failed.length} part${failed.length > 1 ? "s" : ""} marked failed`
    : marking
      ? "tap callouts or BOM rows to mark"
      : "";
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        {props.markBar && (
          <div className="flex items-center gap-2">
            <Button variant={marking ? "default" : "outline"} onClick={() => setMarking((m) => !m)}>
              {marking ? "Done marking" : "Mark failed parts"}
            </Button>
            <span className="font-mono text-xs text-muted-foreground">{summary}</span>
          </div>
        )}
        <div className="ml-auto">
          <Button variant="outline" onClick={() => setThreeD((t) => !t)}>
            {threeD ? "2D diagram" : "3D view"}
          </Button>
        </div>
      </div>
      {threeD ? (
        <>
          <DiagramThreeView
            diagram={diagramModel}
            exploded
            highlightItems={selected ? [selected] : props.threeHighlight}
            label={selected ? `${selected} · ${diagramModel.parts.find((p) => p.itemNo === selected)?.label.toLowerCase()} — selected` : props.threeLabel}
            anchor={props.threeAnchor}
            height={DIAGRAM_HEIGHT}
          />
          <p className="text-xs text-muted-foreground">
            Instructional view — one-finger drag to rotate; the part in question is highlighted and the assembly explodes along the shaft axis.
            Callout taps and failed-part marking live in the 2D view.
          </p>
        </>
      ) : (
        <>
          <Diagram
            svg={isometricSvg}
            title="Fixture FX /10 — exploded view"
            activeItems={props.active}
            undeterminedItems={props.undetermined}
            failedItems={failed}
            selectedItem={selected}
            anchor={props.anchor}
            onItemClick={(item) =>
              marking ? setFailed((f) => (f.includes(item) ? f.filter((x) => x !== item) : [...f, item])) : setSelected((cur) => (cur === item ? null : item))
            }
            height={DIAGRAM_HEIGHT}
          />
          <p className="text-xs text-muted-foreground">Callouts are tappable — tap to see the part number and its source. Tap again to clear.</p>
        </>
      )}
    </>
  );
}

/** Entry, left: photograph the nameplate, or start from a family when there is no readable code. */
function EntryLeft({ phase: initial }: { phase: NameplateCapturePhase }) {
  const [phase, setPhase] = React.useState<NameplateCapturePhase>(initial);
  const [text, setText] = React.useState("FX 45 ?/10-N");
  const [note, setNote] = React.useState<string | null>(null);
  return (
    <>
      <NameplateCapture
        phase={phase}
        text={text}
        confidence={0.82}
        onCapture={() => setPhase("confirm")}
        onRetake={() => setPhase("idle")}
        onTextChange={setText}
        onUse={act}
      />
      <Card className="space-y-3 p-4 shadow-none">
        <SectionHeading>No readable code — start from the family</SectionHeading>
        <div className="grid grid-cols-2 gap-2">
          {familyChips.map((f, i) => (
            <FamilyChip
              key={f.displayName}
              className="w-full"
              {...f}
              onClick={() => (i === 0 ? act() : setNote("Only Fixture FX /10 is loaded on this bench — other families sync from the library."))}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Picking a family is evidence: it opens the full variant set and the resolver asks it down. Nothing is identified from photos of the housing.
        </p>
        {note && <p className="font-mono text-xs text-destructive">{note}</p>}
      </Card>
    </>
  );
}

/** Entry, right: type or paste a code. */
function EntryRight() {
  const [code, setCode] = React.useState("");
  return (
    <Card className="space-y-2 p-4 shadow-none">
      <CodeInput
        value={code}
        onChange={setCode}
        onSubmit={act}
        label="Model code — type or paste from the nameplate"
        placeholder="FX 20 C1/10L-VM"
        submitLabel="Decode"
        examples={["FX 20 C1/10L-VM", "FX 45 ?/10-N"]}
      />
      <p className="text-xs text-muted-foreground">
        Use <span className="font-mono font-semibold">?</span> for characters you cannot read. The strip above decodes as you type; unknown positions
        become questions — never guesses.
      </p>
    </Card>
  );
}

/** Resolving, right: the live decode, the counter, the one question that splits the candidates, the evidence so far. */
const resolvingRight = (
  <>
    <Card className="space-y-2 p-4 shadow-none">
      <SectionHeading trailing={<span className="font-mono text-xs tabular-nums text-muted-foreground">12 variants match</span>}>Decode</SectionHeading>
      <DecodeStrip size="lg" segments={segmentsPartial} onPick={act} />
    </Card>
    <CandidateCounter count={12} status="partial" requiredOpen={["Rotation"]} />
    <SectionHeading>Next question</SectionHeading>
    <DiscriminatorCard
      safetyCritical
      question="Which way does the shaft turn viewed from the shaft end?"
      howTo="Look at the rotation arrow cast into the housing — or bump the drive and watch the shaft, viewed from the shaft end."
      answers={["Clockwise", "Counter-clockwise"]}
      targets={["Rotation"]}
      onAnswer={act}
      onLocate={act}
    />
    <SectionHeading>Evidence</SectionHeading>
    <EvidenceTrail items={evidence.slice(0, 1)} onRetract={act} emptyText="No evidence yet." />
  </>
);

/** Resolved, right: the packet, led by what the family's repair paradigm needs. */
function ResolvedRight({ paradigm }: { paradigm: "piecePart" | "cartridgeKit" }) {
  const [exported, setExported] = React.useState(false);
  return (
    <>
      <PacketStatus status="resolved" candidateCount={1} revision="rev 3" />
      <SectionHeading>Specification</SectionHeading>
      <SpecList rows={spec} />
      {paradigm === "cartridgeKit" ? (
        <>
          <SectionHeading>Order these kits</SectionHeading>
          <KitList kits={cartridgeKits} lead />
        </>
      ) : (
        <>
          <SectionHeading>Bill of materials</SectionHeading>
          <BomTable rows={bomRows} selectedItem="12" onRowClick={act} onToggleFailed={act} />
          <SectionHeading>Kits</SectionHeading>
          <KitList kits={kitsWithPlaceholder} />
        </>
      )}
      <SectionHeading>Procedures</SectionHeading>
      <ProcedureList procedures={paradigm === "cartridgeKit" ? cartridgeProcedures : procedures} />
      <SectionHeading>Replacement code</SectionHeading>
      <ReplacementCode code="FX 20 C1/10L-VM" onCopy={act} />
      <Card className="space-y-2 p-4 shadow-none">
        <SectionHeading>Export</SectionHeading>
        <Button size="lg" className="w-full" onClick={() => setExported(true)}>
          Export packet
        </Button>
        {exported && <p className="font-mono text-xs text-muted-foreground">packet_FX-20-C1-10L-VM.json → bench export folder</p>}
      </Card>
      <Button variant="ghost" className="w-full" onClick={act}>
        New session
      </Button>
    </>
  );
}

/** Entry: no evidence yet. Photograph the nameplate, type a code, or start from a family chip. */
export const Entry: Story = {
  args: { left: <EntryLeft phase="idle" />, right: <EntryRight />, rightLabel: "Entry" },
};

/** Entry after the shutter: the OCR read is shown for confirmation, unreadable characters as `?`. */
export const EntryConfirmPhoto: Story = {
  args: { left: <EntryLeft phase="confirm" />, right: <EntryRight />, rightLabel: "Entry" },
};

/** Resolving: rotation is still open, so item 12 is undetermined and the diagram zooms to the shaft for the observation. */
export const Resolving: Story = {
  args: {
    left: (
      <DiagramPane active={["1", "7", "20"]} undetermined={["12"]} anchor="anchor-shaft" threeHighlight={["12"]} threeLabel="Rotation — in question" threeAnchor="shaft" />
    ),
    right: resolvingRight,
    rightLabel: "Resolving",
  },
};

/** Resolved, piece-part family: mark failed parts on the diagram or the BOM; the export follows the marks. */
export const ResolvedPiecePart: Story = {
  args: {
    left: <DiagramPane markBar active={["1", "7", "12", "20"]} selected="12" threeHighlight={["12"]} threeLabel="12 · valve plate — selected" />,
    right: <ResolvedRight paradigm="piecePart" />,
    rightLabel: "Resolved",
  },
};

/** Resolved, cartridge-kit family: the kit leads; there is no piece-part BOM to mark. */
export const ResolvedCartridgeKit: Story = {
  args: {
    left: <DiagramPane active={["1", "7", "12", "20"]} threeHighlight={["12"]} threeLabel="12 · valve plate — selected" />,
    right: <ResolvedRight paradigm="cartridgeKit" />,
    rightLabel: "Resolved",
  },
};

/** The 3D treatment while resolving: the part in question highlighted, the camera eased to the shaft. */
export const ThreeView: Story = {
  args: {
    left: (
      <DiagramPane threeD active={["1", "7", "20"]} undetermined={["12"]} anchor="anchor-shaft" threeHighlight={["12"]} threeLabel="Rotation — in question" threeAnchor="shaft" />
    ),
    right: resolvingRight,
    rightLabel: "Resolving",
  },
};

/** Every token swaps under a `dark` ancestor; the bench is otherwise unchanged. */
export const Dark: Story = {
  args: ResolvedPiecePart.args,
  decorators: [
    (Story) => (
      <div className="dark">
        <Story />
      </div>
    ),
  ],
};
