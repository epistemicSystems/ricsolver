import type { FamilyBundle } from "@resolver/schemas";
import type { RepairPacket } from "@resolver/core/browser";
import { Button, CandidateCounter, DecodeStrip, DiscriminatorCard, EvidenceTrail, PacketStatus, SectionHeading } from "@resolver/ui";
import type { Session } from "../../store/types";
import { countLabel, optionalDiscriminator, positionLabel, requiredOpenLabels, toEvidenceItems, toSegments, type Derived } from "../../lib/view";

export interface ResolvingRightProps {
  bundle: FamilyBundle;
  derived: Derived;
  session: Session;
  onPick: (positionId: string, value: string) => void;
  onAnswer: (discriminatorId: string, label: string) => void;
  onLocate: () => void;
  onRetract: (evidenceId: string) => void;
  onOpenPacket: () => void;
}

const revision = (bundle: FamilyBundle) => `${bundle.family.familyId} v${bundle.grammar.version}`;

/** Resolving, right pane: the live decode, the counter, the one question that splits the candidates, the evidence so far. */
export function ResolvingRight({ bundle, derived, session, onPick, onAnswer, onLocate, onRetract, onOpenPacket }: ResolvingRightProps) {
  const { packet, diagnostics } = derived;
  const repairReady = packet.status === "resolved";
  const question = packet.next ?? optionalDiscriminator(bundle, packet);
  const safety = new Set(bundle.grammar.positions.filter((p) => p.safetyCritical).map((p) => p.id));
  return (
    <>
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <SectionHeading trailing={<span className="font-mono text-xs tabular-nums text-muted-foreground">{countLabel(packet.candidateCount)}</span>}>Decode</SectionHeading>
        <DecodeStrip size="lg" segments={toSegments(bundle, packet, diagnostics)} onPick={onPick} />
      </section>
      <CandidateCounter count={packet.candidateCount} status={packet.status} requiredOpen={requiredOpenLabels(bundle, packet)} />
      {repairReady && (
        <>
          <PacketStatus status="resolved" candidateCount={packet.candidateCount} violations={packet.violations} unaccounted={packet.unaccounted} revision={revision(bundle)} />
          <Button size="lg" className="w-full" onClick={onOpenPacket}>
            Open packet
          </Button>
        </>
      )}
      {question && (
        <>
          <SectionHeading>{repairReady ? "Narrow further — optional" : "Next question"}</SectionHeading>
          <DiscriminatorCard
            question={question.question}
            howTo={question.howTo}
            answers={question.answers.map((a) => a.label)}
            targets={question.targets.map((t) => positionLabel(bundle, t))}
            safetyCritical={question.targets.some((t) => safety.has(t))}
            onAnswer={(label) => onAnswer(question.id, label)}
            onLocate={question.diagramAnchor ? onLocate : undefined}
          />
        </>
      )}
      <SectionHeading>Evidence</SectionHeading>
      <EvidenceTrail items={toEvidenceItems(bundle, session.evidence)} onRetract={onRetract} emptyText="No evidence yet." />
    </>
  );
}
