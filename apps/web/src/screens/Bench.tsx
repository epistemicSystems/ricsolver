import * as React from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import type { Evidence } from "@resolver/schemas";
import { answerEvidence, codeEvidence } from "@resolver/core/browser";
import { BenchShell } from "@resolver/ui";
import { families, findFamily, type LoadedFamily } from "../data/families";
import { benchFamilies, type BenchFamily } from "../data/library";
import { timingCsv, timingCsvFileName } from "../lib/csv";
import { downloadJson, downloadText } from "../lib/export";
import { suggestionEvidence } from "../lib/assist";
import { newId } from "../lib/ids";
import { currentFamilies, familyForCode } from "../lib/route";
import { useSession } from "../lib/useSession";
import { benchState, exportFileName, toBomRows, toSessionRows, type BenchState, type Derived } from "../lib/view";
import { usePwaStore } from "../store/pwa";
import { useSessionStore, type Session } from "../store/session";
import { DiagramPane } from "./bench/DiagramPane";
import { EntryLeft, EntryRight } from "./bench/EntryPanes";
import { ResolvedRight } from "./bench/ResolvedRight";
import { ResolvingRight } from "./bench/ResolvingRight";

const RIGHT_LABEL: Record<BenchState, string> = { entry: "Entry", resolving: "Resolving", resolved: "Resolved" };

const bundleFor = (familyId: string) => findFamily(familyId)?.bundle;

const familyEvidence = (id: string, familyId: string): Evidence => ({ id, kind: "familyGuess", source: "manual", confidence: 1, implies: { always: true }, raw: familyId });

/**
 * The bench (handoff v2): one persistent two-pane frame. Entry, resolving, and resolved are
 * derived from the session's evidence by the resolver, never routed to blindly — retracting
 * evidence moves the bench backwards through the same frame.
 */
export function BenchScreen({ packetRoute = false }: { packetRoute?: boolean }) {
  const { sessionId } = useParams();
  const { session, family, derived } = useSession(sessionId);
  if (sessionId && (!session || !family || !derived)) return <Navigate to="/" replace />;
  const bench = family ?? currentFamilies[0] ?? families[0];
  if (!bench) return <p className="p-4 text-sm text-muted-foreground">No family data is bundled with this build.</p>;
  return <BenchSession key={session?.id ?? "entry"} session={session} family={bench} derived={derived} packetRoute={packetRoute} />;
}

interface BenchSessionProps {
  session: Session | undefined;
  family: LoadedFamily;
  derived: Derived | null;
  packetRoute: boolean;
}

function BenchSession({ session, family, derived, packetRoute }: BenchSessionProps) {
  const navigate = useNavigate();
  const start = useSessionStore((s) => s.start);
  const append = useSessionStore((s) => s.append);
  const retract = useSessionStore((s) => s.retract);
  const accept = useSessionStore((s) => s.accept);
  const markResolved = useSessionStore((s) => s.markResolved);
  const toggleFailed = useSessionStore((s) => s.toggleFailed);
  const sessions = useSessionStore((s) => s.sessions);
  const cached = usePwaStore((s) => s.cached);
  const updateReady = usePwaStore((s) => s.updateReady);
  const applyUpdate = usePwaStore((s) => s.applyUpdate);

  const { bundle } = family;
  const packet = derived?.packet ?? null;
  const state: BenchState = session && packet ? benchState(packet, session) : "entry";

  const [selectedItem, setSelectedItem] = React.useState<string | null>(null);
  const [markMode, setMarkMode] = React.useState(false);
  const [anchorHold, setAnchorHold] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [exportedLine, setExportedLine] = React.useState<string | null>(null);
  const [timingLine, setTimingLine] = React.useState<string | null>(null);
  // The bench log is an entry-pane view; it re-resolves every session, so only build it there.
  const logRows = React.useMemo(() => (state === "entry" ? toSessionRows(Object.values(sessions), bundleFor) : []), [sessions, state]);

  // Landing on /session/:id/packet is the same act as pressing "Open packet".
  React.useEffect(() => {
    if (packetRoute && session && !session.accepted) accept(session.id);
  }, [packetRoute, session, accept]);
  // First repair-resolved moment: the north-star timing.
  React.useEffect(() => {
    if (session && packet?.status === "resolved" && !session.resolvedAt) markResolved(session.id);
  }, [session, packet, markResolved]);
  // Leaving the resolved state (a retraction) ends mark mode.
  React.useEffect(() => {
    if (state !== "resolved") setMarkMode(false);
  }, [state]);

  const begin = (familyId: string, evidence: Evidence[]) => navigate(`/session/${start(familyId, evidence)}`);
  /** In a session, evidence appends to it; on entry, a code picks its family (design code → revision directory) and starts one. */
  const add = (evidence: Evidence) => {
    if (session) return append(session.id, evidence);
    const target = typeof evidence.raw === "string" ? familyForCode(evidence.raw) : undefined;
    return begin((target ?? family).bundle.family.familyId, [evidence]);
  };

  const submitCode = (code: string) => add(codeEvidence(newId(), code));
  /**
   * A confirmed nameplate read: the photo is how it arrived, the confidence is what to distrust,
   * and `complete` is whether the technician could see where the code ends. A photograph that
   * clipped the tail settles nothing past it — see `Evidence.complete`.
   */
  const useOcr = (text: string, confidence: number, complete: boolean) => add({ ...codeEvidence(newId(), text, "ocr", complete), confidence });
  const pickFamily = (f: BenchFamily) => {
    if (!f.familyId) {
      setNote(`Only ${families.map((x) => x.bundle.family.displayName).join(", ")} is loaded on this bench — other families sync from the library.`);
      return;
    }
    setNote(null);
    begin(f.familyId, [familyEvidence(newId(), f.familyId)]);
  };

  const locate = () => {
    // Clearing the anchor for a frame and restoring it re-runs the diagram's zoom.
    setAnchorHold(true);
    window.setTimeout(() => setAnchorHold(false), 60);
  };
  const exportPacket = () => {
    if (!session || !packet) return;
    const failedParts = toBomRows(packet.selection.bom).filter((r) => session.failedItems.includes(r.itemNo));
    const filename = exportFileName(packet, failedParts.length > 0);
    downloadJson(filename, {
      ...packet,
      session: { id: session.id, familyId: session.familyId, startedAt: session.startedAt, resolvedAt: session.resolvedAt, failedItems: session.failedItems },
      failedParts,
      exportedAt: new Date().toISOString(),
    });
    setExportedLine(`${filename} → bench export folder`);
  };
  const exportTiming = () => {
    const filename = timingCsvFileName(new Date());
    downloadText(filename, timingCsv(Object.values(sessions), bundleFor), "text/csv");
    setTimingLine(`${filename} → bench export folder`);
  };

  const anchor = state === "resolving" && !anchorHold ? (packet?.next?.diagramAnchor ?? null) : null;

  const left =
    state === "entry" || !session || !packet ? (
      <EntryLeft families={benchFamilies} note={note} onUseCode={useOcr} onPickFamily={pickFamily} />
    ) : (
      <DiagramPane
        family={family}
        packet={packet}
        state={state}
        failedItems={session.failedItems}
        selectedItem={selectedItem}
        onSelect={setSelectedItem}
        markMode={markMode}
        onToggleMarkMode={() => setMarkMode((m) => !m)}
        onToggleFailed={(item) => toggleFailed(session.id, item)}
        anchor={anchor}
      />
    );

  let right: React.ReactNode;
  if (state === "entry" || !session || !derived || !packet) {
    right = (
      <EntryRight
        defaultFamily={family}
        onSubmit={submitCode}
        sessions={logRows}
        onOpenSession={(id) => navigate(`/session/${id}`)}
        onExportTiming={exportTiming}
        timingLine={timingLine}
        offline={{ cached, updateReady, onApplyUpdate: applyUpdate }}
      />
    );
  } else if (state === "resolving") {
    right = (
      <ResolvingRight
        bundle={bundle}
        derived={derived}
        session={session}
        onPick={(pid, value) => append(session.id, { id: newId(), kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: [pid, value] } })}
        onAnswer={(discriminatorId, label) => {
          const d = bundle.discriminators.find((x) => x.id === discriminatorId);
          if (d) append(session.id, answerEvidence(newId(), d, label));
        }}
        onLocate={locate}
        onRetract={(id) => retract(session.id, id)}
        onOpenPacket={() => {
          accept(session.id);
          navigate(`/session/${session.id}/packet`);
        }}
        onSuggestion={(s) => append(session.id, suggestionEvidence(newId(), s))}
      />
    );
  } else {
    right = (
      <ResolvedRight
        bundle={bundle}
        packet={packet}
        session={session}
        selectedItem={selectedItem}
        onSelect={setSelectedItem}
        markMode={markMode}
        onToggleFailed={(item) => toggleFailed(session.id, item)}
        onExport={exportPacket}
        exportedLine={exportedLine}
        onNewSession={() => navigate("/")}
      />
    );
  }

  return <BenchShell leftLabel="Diagram pane" rightLabel={RIGHT_LABEL[state]} left={left} right={right} />;
}
