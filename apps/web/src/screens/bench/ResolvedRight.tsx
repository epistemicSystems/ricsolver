import type { FamilyBundle } from "@resolver/schemas";
import type { RepairPacket } from "@resolver/core/browser";
import { BomTable, Button, KitList, PacketStatus, ProcedureList, ReplacementCode, SectionHeading, SpecList } from "@resolver/ui";
import type { Session } from "../../store/types";
import { kitLed, printHoles, requiredOpenLabels, spoolLed, toBomRows, toKitRows, toProcedureRows, toSafetySpec, toSpec, toUndeterminedBomRows, unitLed } from "../../lib/view";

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

/**
 * Resolved, right pane: the packet, led by what the family's repair paradigm needs (PRD §5.3, F14):
 * piecePart leads with the BOM, cartridgeKit with the kit number, valveService with the spool —
 * the safety-critical positions and their note — then the service parts (coil, seals) and kits,
 * and replaceUnit with the replacement code itself, because the unit is not rebuilt at all.
 */
export function ResolvedRight({ bundle, packet, session, selectedItem, onSelect, markMode, onToggleFailed, onExport, exportedLine, onNewSession }: ResolvedRightProps) {
  const rows = toBomRows(packet.selection.bom);
  const undetermined = toUndeterminedBomRows(bundle, packet, packet.selection.undetermined.bom);
  const kits = toKitRows(packet.selection.kits);
  const kitsUndetermined = toKitRows(packet.selection.undetermined.kits);
  const failed = session.failedItems.length;
  const paradigm = bundle.family.repairParadigm;
  // A replace-unit family carries no parts list; if one is ever authored it is still shown, demoted
  // below the code, rather than silently dropped.
  const hasParts = bundle.bom.length > 0 || bundle.kits.length > 0;
  const replacement = <ReplacementCode code={packet.replacementCode} holes={printHoles(bundle, packet)} />;
  return (
    <>
      <PacketStatus
        status={packet.status}
        candidateCount={packet.candidateCount}
        requiredOpen={requiredOpenLabels(bundle, packet)}
        violations={packet.violations}
        unaccounted={packet.unaccounted}
        revision={`${bundle.family.familyId} v${bundle.grammar.version}`}
      />
      {unitLed(paradigm) && (
        <>
          <SectionHeading>Replacement unit</SectionHeading>
          {replacement}
          <p className="text-xs text-muted-foreground">
            This family is replaced, not rebuilt: order the complete unit by the code above. The specification below is what a substitute has to
            match — the resolver will not call the packet resolved until every box the code needs is determined.
          </p>
        </>
      )}
      {spoolLed(paradigm) && (
        <>
          <SectionHeading>Spool</SectionHeading>
          <SpecList rows={toSafetySpec(bundle, packet)} />
          <p className="text-xs text-safety">
            Safety-critical: the spool symbol and spring return decide what the valve does when it is switched and when power is lost. Confirm them
            against the name plate before ordering; the resolver never fills them in from other evidence.
          </p>
          <SectionHeading>Service parts</SectionHeading>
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
          <KitList kits={kits} undetermined={kitsUndetermined} lead />
        </>
      )}
      {kitLed(paradigm) && (
        <>
          <SectionHeading>Order these kits</SectionHeading>
          <KitList kits={kits} undetermined={kitsUndetermined} lead />
        </>
      )}
      <SectionHeading>Specification</SectionHeading>
      <SpecList rows={toSpec(bundle, packet)} />
      {spoolLed(paradigm) || kitLed(paradigm) || (unitLed(paradigm) && !hasParts) ? null : (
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
      {unitLed(paradigm) ? null : (
        <>
          <SectionHeading>Replacement code</SectionHeading>
          {replacement}
        </>
      )}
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
