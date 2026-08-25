import { Badge } from "./Badge";
import { cn } from "../lib/utils";

export interface CandidateCounterProps {
  /** Number of ASTs still consistent with the evidence. 1 means fully determined. */
  count: number;
  /** Repair-resolved means every position the repair depends on is determined (TDD §4.3). */
  status: "resolved" | "partial";
  /** Labels of positions still open that the repair needs. */
  requiredOpen?: string[];
  className?: string;
}

/** The candidate-set counter from PRD §5.2: "3 variants remain". */
export function CandidateCounter({ count, status, requiredOpen = [], className }: CandidateCounterProps) {
  return (
    <div className={cn("flex items-center gap-4 rounded-lg border bg-card px-4 py-3", className)}>
      <span className="font-mono text-4xl font-semibold tabular-nums leading-none">{count.toLocaleString()}</span>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted-foreground">{count === 1 ? "variant remains" : "variants remain"}</span>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={status === "resolved" ? "validated" : "hole"}>{status === "resolved" ? "repair-resolved" : "partial"}</Badge>
          {requiredOpen.length > 0 && <span className="text-xs text-muted-foreground">still needed: {requiredOpen.join(", ")}</span>}
        </div>
      </div>
    </div>
  );
}
