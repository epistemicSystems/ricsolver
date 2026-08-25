import type { FamilyBundle } from "@resolver/schemas";
import type { RepairPacket } from "@resolver/core/browser";
import { BomTable, Button, KitList, PacketStatus, ProcedureList, ReplacementCode, SectionHeading, SpecList } from "@resolver/ui";
import type { Session } from "../../store/types";
import { kitLed, printHoles, requiredOpenLabels, toBomRows, toKitRows, toProcedureRows, toSpec, toUndeterminedBomRows } from "../../lib/view";

export interface ResolvedRightProps {
  bundle: FamilyBundle;
  packet: RepairPacket;
  session: Session;
  selectedItem: string | null;
  onSelect: (itemNo: string | null) => void;
  markMode: boolean;
  onToggleFailed: (itemNo: string) => void;
  onExport: () => void;
  /** Confirmation after an export, e.g. `packet_FX-20-C1-10L-VM.json → bench export folder`. */
  exportedLine: string | null;
  onNewSession: () => void;
}

/** Resolved, right pane: the packet, led by what the family's repair paradigm needs (PRD §5.3, F14). */
export function ResolvedRight({ bundle, packet, session, selectedItem, onSelect, markMode, onToggleFailed, onExport, exportedLine, onNewSession }: ResolvedRightProps) {
  const rows = toBomRows(packet.selection.bom);
  const undetermined = toUndeterminedBomRows(bundle, packet, packet.selection.undetermined.bom);
  const kits = toKitRows(packet.selection.kits);
  const kitsUndetermined = toKitRows(packet.selection.undetermined.kits);
  const failed = session.failedItems.length;
  return (
    <>
      <PacketStatus
        status={packet.status}
        candidateCount={packet.candidateCount}
        requiredOpen={requiredOpenLabels(bundle, packet)}
        violations={packet.violations}
        revision={`${bundle.family.familyId} v${bundle.grammar.version}`}
      />
      <SectionHeading>Specification</SectionHeading>
      <SpecList rows={toSpec(bundle, packet)} />
      {kitLed(bundle.family.repairParadigm) ? (
        <>
          <SectionHeading>Order these kits</SectionHeading>
          <KitList kits={kits} undetermined={kitsUndetermined} lead />
        </>
      ) : (
        <>
          <SectionHeading>Bill of materials</SectionHeading>
          <BomTable
            rows={rows}
            undetermined={undetermined}
            selectedItem={selectedItem}
            failedItems={session.failedItems}
            markFailedMode={markMode}
            onRowClick={(item) => onSelect(selectedItem === item ? null : item)}
            onToggleFailed={onToggleFailed}
          />
          <SectionHeading>Kits</SectionHeading>
          <KitList kits={kits} undetermined={kitsUndetermined} />
        </>
      )}
      <SectionHeading>Procedures</SectionHeading>
      <ProcedureList procedures={toProcedureRows(packet.selection.procedures)} />
      <SectionHeading>Replacement code</SectionHeading>
      <ReplacementCode code={packet.replacementCode} holes={printHoles(bundle, packet)} />
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <SectionHeading>Export</SectionHeading>
        <Button size="lg" className="w-full" onClick={onExport}>
          {failed ? `Export failed-parts list (${failed})` : "Export packet"}
        </Button>
        {exportedLine && <p className="font-mono text-xs text-muted-foreground">{exportedLine}</p>}
      </section>
      <Button variant="ghost" className="w-full" onClick={onNewSession}>
        New session
      </Button>
    </>
  );
}
