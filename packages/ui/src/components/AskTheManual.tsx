import * as React from "react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Input } from "./Input";
import { SectionHeading } from "./SectionHeading";
import { cn } from "../lib/utils";

/** `idle`: the question field. `asking`: the question is with the model. `answered`: the reply. */
export type AskManualPhase = "idle" | "asking" | "answered";

/** One section of the family's literature, as the answer points at it. */
export interface ManualCitationRow {
  sectionId: string;
  title: string;
  /** The document id — `AX438768117869en-000101`, `RE 23178/2019-01`. */
  sourceId: string;
  /** Where in that document: "p. 2, exploded view", "§4.2". */
  locator: string;
  /** What in that section answers the question, if the answer said. */
  note?: string;
}

export interface AskTheManualProps {
  phase: AskManualPhase;
  question?: string;
  onQuestionChange?: (question: string) => void;
  onAsk?: (question: string) => void;
  /** Back to an empty field. */
  onClear?: () => void;
  /** The answer in plain language. Display only — it is never evidence and never re-enters the packet. */
  answer?: string | null;
  /** Did the indexed sections settle it? False is a real answer, and is shown as one. */
  covered?: boolean;
  citations?: ManualCitationRow[];
  /** How many sections this family's bundle indexes: what the question is being put to. */
  sectionCount?: number;
  error?: string | null;
  /** Default "Ask the manual". */
  title?: string;
  placeholder?: string;
  /** What the wire contract accepts (`ManualRequest.question`), so a long one is stopped in the field. */
  maxLength?: number;
  className?: string;
}

/**
 * Ask-the-manual (PRD §5.3, TDD §7.1): on a resolved packet only, a question about this unit
 * answered from the sections the family's data indexes, always with the section named.
 *
 * What the bench carries is the index — each section's title, its document, and where in that
 * document it is — not the literature itself. So an answer's job is to say which page to open
 * and what it is called, and to say plainly when nothing indexed covers the question. It is
 * never evidence: the packet above does not move, whatever is said here.
 */
export function AskTheManual({
  phase,
  question = "",
  onQuestionChange,
  onAsk,
  onClear,
  answer,
  covered = true,
  citations = [],
  sectionCount,
  error,
  title = "Ask the manual",
  placeholder = "What torque do the cover screws take?",
  maxLength = 500,
  className,
}: AskTheManualProps) {
  const id = React.useId();
  const asking = phase === "asking";
  return (
    <section className={cn("space-y-3 rounded-lg border border-border bg-card p-4", className)} aria-label={title}>
      <SectionHeading trailing={sectionCount != null ? <span className="font-mono text-xs tabular-nums text-muted-foreground">{sectionCount} sections indexed</span> : undefined}>
        {title}
      </SectionHeading>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim() && !asking) onAsk?.(question.trim());
        }}
      >
        <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Your question about this unit
        </label>
        <Input id={id} value={question} placeholder={placeholder} maxLength={maxLength} autoComplete="off" disabled={asking} onChange={(e) => onQuestionChange?.(e.target.value)} />
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-[2]" disabled={!question.trim() || asking}>
            {asking ? "Looking through the sections…" : "Ask"}
          </Button>
          {phase !== "idle" && (
            <Button type="button" size="lg" variant="outline" className="flex-1" onClick={onClear}>
              Clear
            </Button>
          )}
        </div>
      </form>

      {error ? (
        <p className="text-xs text-destructive" role="status">
          {error} The sections are listed under Procedures above — the packet does not depend on this.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Answered from the sections this bench indexes — their titles and where they are, not the literature itself. Nothing said here is evidence: the
          packet above does not change.
        </p>
      )}

      {phase === "answered" && answer && (
        <div className="space-y-2 rounded-md border border-border p-3">
          {!covered && <Badge variant="hole">not in the indexed sections</Badge>}
          <p className="text-sm" role="status">
            {answer}
          </p>
          {citations.length > 0 ? (
            <ol className="space-y-1">
              {citations.map((c) => (
                <li key={c.sectionId} className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{c.title}</span> — <span className="font-mono">{c.sourceId}</span>, {c.locator}
                  {c.note ? ` · ${c.note}` : ""}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">No section cited — read this as a pointer to look elsewhere, not as an answer from the manual.</p>
          )}
        </div>
      )}
    </section>
  );
}
