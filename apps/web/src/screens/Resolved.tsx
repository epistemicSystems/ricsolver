import * as React from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Download, Printer, Wrench } from "lucide-react";
import {
  AppShell,
  BomTable,
  Button,
  Diagram,
  KitList,
  PacketStatus,
  ProcedureList,
  ReplacementCode,
  SpecList,
} from "@resolver/ui";
import { useSessionStore } from "../store/session";
import { useSession } from "../lib/useSession";
import {
  formatDuration,
  paradigmOrder,
  printHoles,
  requiredOpenLabels,
  toBomRows,
  toKitRows,
  toProcedureRows,
  toSpec,
  toUndeterminedBomRows,
  type SectionKey,
} from "../lib/view";

function Section({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Resolved (PRD §5.3): the packet, led by what the family's repair paradigm needs (F14). */
export function ResolvedScreen() {
  const { sessionId } = useParams();
  const { session, family, derived } = useSession(sessionId);
  const toggleFailed = useSessionStore((s) => s.toggleFailed);
  const [markFailed, setMarkFailed] = React.useState(false);
  const [selectedItem, setSelectedItem] = React.useState<string | null>(null);

  if (!session || !family || !derived) return <Navigate to="/" replace />;
  const { packet } = derived;
  const bundle = family.bundle;
  const paradigm = bundle.family.repairParadigm;
  const rows = toBomRows(packet.selection.bom);
  const undetermined = toUndeterminedBomRows(bundle, packet, packet.selection.undetermined.bom);
  const failedRows = rows.filter((r) => session.failedItems.includes(r.itemNo));

  const exportPacket = () => {
    const payload = {
      ...packet,
      session: { id: session.id, familyId: session.familyId, startedAt: session.startedAt, resolvedAt: session.resolvedAt, failedItems: session.failedItems },
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `packet-${bundle.family.familyId}-${session.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sections: Record<SectionKey, React.ReactNode> = {
    diagram: (
      <Diagram
        svg={family.diagramSvg}
        activeItems={rows.map((r) => r.itemNo)}
        undeterminedItems={undetermined.map((r) => r.itemNo)}
        failedItems={session.failedItems}
        selectedItem={selectedItem}
        onItemClick={(item) => (markFailed ? toggleFailed(session.id, item) : setSelectedItem((cur) => (cur === item ? null : item)))}
        title={markFailed ? "Tap a callout to mark it failed" : "Exploded view"}
        height={440}
      />
    ),
    bom: (
      <Section
        title="Bill of materials"
        actions={
          <Button variant={markFailed ? "destructive" : "outline"} size="sm" onClick={() => setMarkFailed((m) => !m)}>
            <Wrench /> {markFailed ? "Done marking" : "Mark failed parts"}
          </Button>
        }
      >
        <BomTable
          rows={rows}
          undetermined={undetermined}
          markFailedMode={markFailed}
          failedItems={session.failedItems}
          selectedItem={selectedItem}
          onRowClick={(item) => setSelectedItem((cur) => (cur === item ? null : item))}
          onToggleFailed={(item) => toggleFailed(session.id, item)}
        />
      </Section>
    ),
    kits: (
      <Section title="Kits">
        <KitList kits={toKitRows(packet.selection.kits)} undetermined={toKitRows(packet.selection.undetermined.kits)} lead={paradigm === "cartridgeKit"} />
      </Section>
    ),
    procedures: (
      <Section title="Procedure references">
        <ProcedureList procedures={toProcedureRows(packet.selection.procedures)} />
      </Section>
    ),
    spec: (
      <Section title="Specification">
        <SpecList rows={toSpec(bundle, packet)} />
      </Section>
    ),
    replacement: <ReplacementCode code={packet.replacementCode} holes={printHoles(bundle, packet)} />,
  };

  return (
    <AppShell
      title={bundle.family.displayName}
      subtitle={packet.status === "resolved" ? "repair packet" : "partial packet"}
      nav={
        <Link to={`/session/${session.id}`} className="hover:underline">
          ← Back to resolving
        </Link>
      }
      actions={
        <>
          <span className="text-xs text-muted-foreground">{formatDuration(session.startedAt, session.resolvedAt)}</span>
          <Button variant="outline" onClick={exportPacket}>
            <Download /> Export JSON
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer /> Print
          </Button>
        </>
      }
    >
      <div className="space-y-8">
        <PacketStatus
          status={packet.status}
          candidateCount={packet.candidateCount}
          requiredOpen={requiredOpenLabels(bundle, packet)}
          violations={packet.violations}
          revision={`${bundle.family.familyId} v${bundle.grammar.version}`}
        />
        {failedRows.length > 0 && (
          <Section title="Failed parts list">
            <ul className="divide-y rounded-lg border bg-card">
              {failedRows.map((r) => (
                <li key={`${r.itemNo}:${r.partNo}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="font-mono font-semibold">{r.partNo}</span>
                  <span className="flex-1 truncate">{r.desc}</span>
                  <span className="font-mono tabular-nums">× {r.qty}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {paradigmOrder(paradigm).map((key) => (
          <React.Fragment key={key}>{sections[key]}</React.Fragment>
        ))}
      </div>
    </AppShell>
  );
}
