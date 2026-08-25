import { Undo2 } from "lucide-react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { cn } from "../lib/utils";

export type EvidenceKind = "codeText" | "codeFragment" | "discriminatorAnswer" | "attribute" | "familyGuess";
export type EvidenceSource = "manual" | "ocr" | "model";

export interface EvidenceItem {
  id: string;
  kind: EvidenceKind;
  source: EvidenceSource;
  /** 0–1. */
  confidence: number;
  /** One line describing what was observed, e.g. `Rotation → Clockwise`. */
  summary: string;
  /** Retracted entries stay in the trail, struck through: the log is append-only. */
  retracted?: boolean;
}

export interface EvidenceTrailProps {
  items: EvidenceItem[];
  /** Called with the evidence id to retract. Omit to render read-only. */
  onRetract?: (id: string) => void;
  emptyText?: string;
  className?: string;
}

const KIND_LABEL: Record<EvidenceKind, string> = {
  codeText: "code",
  codeFragment: "fragment",
  discriminatorAnswer: "observation",
  attribute: "attribute",
  familyGuess: "family",
};

/** The evidence trail (PRD §5.2): every input, in order, each removable by retraction. */
export function EvidenceTrail({ items, onRetract, emptyText = "No evidence yet.", className }: EvidenceTrailProps) {
  if (items.length === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{emptyText}</p>;
  return (
    <ol className={cn("divide-y rounded-lg border bg-card", className)}>
      {items.map((e, i) => (
        <li key={e.id} className={cn("flex items-center gap-3 px-3 py-2", e.retracted && "text-muted-foreground")}>
          <span className="w-5 shrink-0 font-mono text-xs text-muted-foreground">{i + 1}</span>
          <span className={cn("min-w-0 flex-1 truncate text-sm", e.retracted && "line-through")}>{e.summary}</span>
          <span className="flex shrink-0 items-center gap-1">
            <Badge variant="secondary">{KIND_LABEL[e.kind]}</Badge>
            <Badge variant="outline">{e.source}</Badge>
            <span className="w-9 text-right font-mono text-xs text-muted-foreground">{Math.round(e.confidence * 100)}%</span>
          </span>
          {e.retracted ? (
            <Badge variant="outline" className="shrink-0">
              retracted
            </Badge>
          ) : (
            onRetract && (
              <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Retract: ${e.summary}`} onClick={() => onRetract(e.id)}>
                <Undo2 />
              </Button>
            )
          )}
        </li>
      ))}
    </ol>
  );
}
