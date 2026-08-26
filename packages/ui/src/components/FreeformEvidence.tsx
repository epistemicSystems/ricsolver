import * as React from "react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { SectionHeading } from "./SectionHeading";
import { cn } from "../lib/utils";

/** `idle`: the description field. `asking`: the words are with the model. `suggested`: chips to tap. */
export type FreeformPhase = "idle" | "asking" | "suggested";

/** One mapping from the technician's words onto one box of the code. Never applied on its own. */
export interface FreeformSuggestionRow {
  /** Stable key — the position id, since a box takes at most one suggestion. */
  id: string;
  /** "Shaft", "Ports" — the box, as the decode strip labels it. */
  positionLabel: string;
  /** The value as the code prints it. Empty means the box is left empty on purpose. */
  value: string;
  /** What that value means, from the family's own grammar. */
  meaning: string;
  /** The technician's own words this was read from, verbatim. */
  quote: string;
  /** One line: how those words mean that value. What the technician judges. */
  why: string;
  /** The model's own probability, 0–1. */
  confidence: number;
  /** Already tapped: the chip stays, spent, so the trail on the right is the only record that matters. */
  applied?: boolean;
}

export interface FreeformEvidenceProps {
  phase: FreeformPhase;
  /** What the technician typed. */
  text?: string;
  onTextChange?: (text: string) => void;
  /** Send the description to be read. */
  onAsk?: (text: string) => void;
  /** Back to an empty field. */
  onClear?: () => void;
  suggestions?: FreeformSuggestionRow[];
  /** Phrases the family's vocabulary has no box for, in the technician's words. */
  unmatched?: string[];
  /** Called with the row id; the app turns it into `codeFragment` evidence with `source: "model"`. */
  onApply?: (id: string) => void;
  onDismiss?: (id: string) => void;
  /** What went wrong with the last attempt. The card stays usable; the questions below still work. */
  error?: string | null;
  /** Default "Describe the unit". */
  title?: string;
  placeholder?: string;
  /** What the wire contract accepts (`FreeformRequest.text`), so a long description is stopped in the field. */
  maxLength?: number;
  className?: string;
}

/** Below this the chip says so out loud. Nothing is applied automatically at any confidence. */
const UNCERTAIN_BELOW = 0.5;

const printedValue = (value: string): string => (value === "" ? "(left empty)" : value);

/**
 * Freeform evidence (PRD §5.2, TDD §7.1): the technician says what is in their hands —
 * "splined shaft, SAE B flange, rear ports" — and each phrase comes back as one box of the
 * code, quoted from their own words, for them to tap or ignore.
 *
 * Every suggestion is a proposal. Nothing here settles anything: a tap appends evidence like
 * any other observation, the resolver narrows from it, and a retraction takes it back out.
 * Safety-critical boxes are never suggested — those are asked, with the instruction for
 * taking the observation — so this card can only ever save questions, never answer them.
 */
export function FreeformEvidence({
  phase,
  text = "",
  onTextChange,
  onAsk,
  onClear,
  suggestions = [],
  unmatched = [],
  onApply,
  onDismiss,
  error,
  title = "Describe the unit",
  placeholder = "Splined shaft, SAE B flange, rear ports…",
  maxLength = 2000,
  className,
}: FreeformEvidenceProps) {
  const id = React.useId();
  const asking = phase === "asking";
  return (
    <section className={cn("space-y-3 rounded-lg border border-border bg-card p-4", className)} aria-label={title}>
      <SectionHeading>{title}</SectionHeading>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !asking) onAsk?.(text.trim());
        }}
      >
        <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          What can you see on the unit?
        </label>
        <textarea
          id={id}
          className="flex min-h-[72px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          value={text}
          placeholder={placeholder}
          maxLength={maxLength}
          spellCheck={false}
          disabled={asking}
          onChange={(e) => onTextChange?.(e.target.value)}
        />
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-[2]" disabled={!text.trim() || asking}>
            {asking ? "Reading your description…" : "Read this description"}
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
          {error} Answer the question below instead — the bench does not need this.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Your words are matched against this family's own vocabulary, and only against the boxes still open. Nothing is applied until you tap it, and
          safety-critical boxes are never suggested — the bench asks about those, with the instruction for taking the observation.
        </p>
      )}

      {phase === "suggested" && suggestions.length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          Nothing in that description matched a box that is still open. The question below is the way in.
        </p>
      )}

      {suggestions.length > 0 && (
        <ol className="divide-y rounded-lg border bg-card">
          {suggestions.map((s) => (
            <li key={s.id} className="space-y-2 px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 flex-1 truncate text-sm">
                  <span className="text-muted-foreground">{s.positionLabel} = </span>
                  <span className="font-mono font-semibold">{printedValue(s.value)}</span>
                  <span className="text-muted-foreground"> — {s.meaning}</span>
                </p>
                <span className="flex shrink-0 items-center gap-1">
                  {s.confidence < UNCERTAIN_BELOW && <Badge variant="hole">uncertain</Badge>}
                  <span className="w-9 text-right font-mono text-xs text-muted-foreground">{Math.round(s.confidence * 100)}%</span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                From “{s.quote}” — {s.why}
              </p>
              {s.applied ? (
                <Badge variant="secondary">applied — it is in the evidence trail</Badge>
              ) : (
                <div className="flex gap-2">
                  <Button size="sm" className="flex-[2]" onClick={() => onApply?.(s.id)}>
                    Apply: {s.positionLabel} = {printedValue(s.value)}
                  </Button>
                  <Button size="sm" variant="ghost" className="flex-1" onClick={() => onDismiss?.(s.id)}>
                    Not that
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {unmatched.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">No box for this — kept out of the evidence rather than forced into it:</p>
          {unmatched.map((phrase) => (
            <p key={phrase} className="text-xs text-muted-foreground">
              “{phrase}”
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
