import * as React from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { answerEvidence } from "@resolver/core/browser";
import {
  AppShell,
  BomTable,
  Button,
  CandidateCounter,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DecodeStrip,
  Diagram,
  DiscriminatorCard,
  EvidenceTrail,
  PacketStatus,
} from "@resolver/ui";
import { useSessionStore } from "../store/session";
import { useSession } from "../lib/useSession";
import { newId } from "../lib/ids";
import { positionLabel, requiredOpenLabels, toBomRows, toEvidenceItems, toSegments, toUndeterminedBomRows } from "../lib/view";

/** Resolving (PRD §5.2): live decode strip, candidate counter, next discriminator, evidence trail, diagram. */
export function ResolvingScreen() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { session, family, derived } = useSession(sessionId);
  const addEvidence = useSessionStore((s) => s.addEvidence);
  const retract = useSessionStore((s) => s.retract);
  const markResolved = useSessionStore((s) => s.markResolved);
  const acceptPartial = useSessionStore((s) => s.acceptPartial);
  const [selectedItem, setSelectedItem] = React.useState<string | null>(null);
  const [diagramKey, setDiagramKey] = React.useState(0);

  const resolved = derived?.packet.status === "resolved";
  React.useEffect(() => {
    if (session && resolved && !session.resolvedAt) markResolved(session.id);
  }, [session, resolved, markResolved]);

  if (!session || !family || !derived) return <Navigate to="/" replace />;
  const { packet, diagnostics } = derived;
  const bundle = family.bundle;
  const next = packet.next;
  const safety = new Set(bundle.grammar.positions.filter((p) => p.safetyCritical).map((p) => p.id));
  const rows = toBomRows(packet.selection.bom);
  const undetermined = toUndeterminedBomRows(bundle, packet, packet.selection.undetermined.bom);

  return (
    <AppShell
      title={bundle.family.displayName}
      subtitle="resolving"
      nav={
        <Link to="/" className="hover:underline">
          ← New session
        </Link>
      }
      actions={
        resolved ? (
          <Button onClick={() => navigate("packet")}>
            <CircleCheck /> View packet
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              acceptPartial(session.id);
              navigate("packet");
            }}
          >
            Accept partial packet
          </Button>
        )
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Decode</CardTitle>
            </CardHeader>
            <CardContent>
              <DecodeStrip
                segments={toSegments(bundle, packet, diagnostics)}
                size="lg"
                onPick={(pid, value) =>
                  addEvidence(session.id, { id: newId(), kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: [pid, value] } })
                }
              />
            </CardContent>
          </Card>

          <PacketStatus
            status={packet.status}
            candidateCount={packet.candidateCount}
            requiredOpen={requiredOpenLabels(bundle, packet)}
            violations={packet.violations}
            revision={`${bundle.family.familyId} v${bundle.grammar.version}`}
          />
          <CandidateCounter count={packet.candidateCount} status={packet.status} requiredOpen={requiredOpenLabels(bundle, packet)} />

          {next && (
            <DiscriminatorCard
              question={next.question}
              howTo={next.howTo}
              answers={next.answers.map((a) => a.label)}
              targets={next.targets.map((t) => positionLabel(bundle, t))}
              safetyCritical={next.targets.some((t) => safety.has(t))}
              onAnswer={(label) => addEvidence(session.id, answerEvidence(newId(), next, label))}
              onLocate={next.diagramAnchor && family.diagramSvg ? () => setDiagramKey((k) => k + 1) : undefined}
            />
          )}

          <section className="space-y-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Evidence</h2>
            <EvidenceTrail items={toEvidenceItems(bundle, session.evidence)} onRetract={(id) => retract(session.id, id)} />
          </section>
        </div>

        <div className="space-y-4">
          <Diagram
            key={diagramKey}
            svg={family.diagramSvg}
            activeItems={rows.map((r) => r.itemNo)}
            undeterminedItems={undetermined.map((r) => r.itemNo)}
            selectedItem={selectedItem}
            anchor={next?.diagramAnchor ?? null}
            onItemClick={(item) => setSelectedItem((cur) => (cur === item ? null : item))}
            title="Exploded view"
            height={480}
          />
          {selectedItem && (
            <Card>
              <CardHeader>
                <CardTitle>Item {selectedItem}</CardTitle>
              </CardHeader>
              <CardContent>
                <BomTable
                  rows={rows.filter((r) => r.itemNo === selectedItem)}
                  undetermined={undetermined.filter((r) => r.itemNo === selectedItem)}
                  emptyText="No BOM line applies to this callout for the current evidence."
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
