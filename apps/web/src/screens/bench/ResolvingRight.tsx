import * as React from "react";
import type { FamilyBundle } from "@resolver/schemas";
import type { FreeformSuggestion } from "@resolver/schemas/freeform";
import type { RepairPacket } from "@resolver/core/browser";
import { Button, CandidateCounter, DecodeStrip, DiscriminatorCard, EvidenceTrail, FreeformEvidence, PacketStatus, SectionHeading, type FreeformPhase } from "@resolver/ui";
import type { Session } from "../../store/types";
import { AssistError, freeformConfigured, freeformVocabulary, readDescription } from "../../lib/assist";
import { useOnline } from "../../lib/online";
import { countLabel, optionalDiscriminator, positionLabel, requiredOpenLabels, toEvidenceItems, toSegments, toSuggestionRows, type Derived } from "../../lib/view";

export interface ResolvingRightProps {
  bundle: FamilyBundle;
  derived: Derived;
  session: Session;
  onPick: (positionId: string, value: string) => void;
  onAnswer: (discriminatorId: string, label: string) => void;
  onLocate: () => void;
  onRetract: (evidenceId: string) => void;
  onOpenPacket: () => void;
  /** A tapped suggestion. The app turns it into `codeFragment` evidence with `source: "model"`. */
  onSuggestion: (suggestion: Pick<FreeformSuggestion, "positionId" | "value" | "confidence">) => void;
}

const revision = (bundle: FamilyBundle) => `${bundle.family.familyId} v${bundle.grammar.version}`;

/**
 * Freeform evidence (plan Sprint 6.2). A technician describes what is in front of them and each
 * phrase comes back as one box of the code, quoted from their own words. It renders only when a
 * proxy is configured, the bench is online, and there is something open it could speak to — so
 * offline, or on a bench without it, the pane is exactly the pane Sprint 4.3 shipped.
 *
 * Nothing here settles anything: a tap appends evidence, which `resolve` narrows from and a
 * retraction takes back out. Safety-critical boxes are not even in the vocabulary that goes up.
 */
function DescriptionReader({ bundle, packet, onSuggestion }: { bundle: FamilyBundle; packet: RepairPacket; onSuggestion: ResolvingRightProps["onSuggestion"] }) {
  const [phase, setPhase] = React.useState<FreeformPhase>("idle");
  const [text, setText] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<FreeformSuggestion[]>([]);
  const [unmatched, setUnmatched] = React.useState<string[]>([]);
  const [applied, setApplied] = React.useState<string[]>([]);
  const [dismissed, setDismissed] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => abortRef.current?.abort(), []);

  const clear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setText("");
    setSuggestions([]);
    setUnmatched([]);
    setApplied([]);
    setDismissed([]);
  };

  const ask = async (description: string) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setPhase("asking");
    try {
      const read = await readDescription(bundle, packet, description, controller.signal);
      if (controller.signal.aborted) return;
      setSuggestions(read.suggestions);
      setUnmatched(read.unmatched);
      setApplied([]);
      setDismissed([]);
      setPhase("suggested");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof AssistError ? e.message : "The description could not be read.");
      setPhase("idle");
    }
  };

  // Applying one suggestion narrows the others: a constraint can settle a box or drop a value from
  // its domain. A chip that is no longer possible disappears instead of appending evidence that
  // would quietly do nothing — the vocabulary the card shows is always the resolver's current one.
  const open = new Map(freeformVocabulary(bundle, packet).map((p) => [p.id, new Set(p.tokens.map((t) => t.value))]));
  const live = suggestions.filter(
    (s) => !dismissed.includes(s.positionId) && (applied.includes(s.positionId) || open.get(s.positionId)?.has(s.value) === true),
  );
  return (
    <FreeformEvidence
      phase={phase}
      text={text}
      onTextChange={setText}
      onAsk={(description) => void ask(description)}
      onClear={clear}
      suggestions={toSuggestionRows(bundle, live, applied)}
      unmatched={unmatched}
      error={error}
      onApply={(id) => {
        const s = live.find((x) => x.positionId === id);
        if (!s || applied.includes(id)) return;
        setApplied((ids) => [...ids, id]);
        onSuggestion({ positionId: s.positionId, value: s.value, confidence: s.confidence });
      }}
      onDismiss={(id) => setDismissed((ids) => [...ids, id])}
    />
  );
}

/** Resolving, right pane: the live decode, the counter, the one question that splits the candidates, the evidence so far. */
export function ResolvingRight({ bundle, derived, session, onPick, onAnswer, onLocate, onRetract, onOpenPacket, onSuggestion }: ResolvingRightProps) {
  const { packet, diagnostics } = derived;
  const online = useOnline();
  const describable = freeformConfigured() && online && freeformVocabulary(bundle, packet).length > 0;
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
      {describable && <DescriptionReader bundle={bundle} packet={packet} onSuggestion={onSuggestion} />}
      <SectionHeading>Evidence</SectionHeading>
      <EvidenceTrail items={toEvidenceItems(bundle, session.evidence)} onRetract={onRetract} emptyText="No evidence yet." />
    </>
  );
}
