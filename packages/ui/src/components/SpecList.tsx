import { ShieldAlert } from "lucide-react";
import { cn } from "../lib/utils";

export interface SpecRow {
  id: string;
  label: string;
  /** Token value, or null while the position is a hole. */
  value: string | null;
  meaning: string | null;
  safetyCritical?: boolean;
}

export interface SpecListProps {
  rows: SpecRow[];
  /** Columns on wide screens. Default 2. */
  columns?: 1 | 2;
  className?: string;
}

/** Human-readable spec derived from the AST (PRD §5.3): one row per grammar position. */
export function SpecList({ rows, columns = 2, className }: SpecListProps) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-2", columns === 2 && "sm:grid-cols-2", className)}>
      {rows.map((r) => (
        <div key={r.id} className="flex items-baseline justify-between gap-3 border-b border-dashed py-1.5">
          <dt className="flex items-center gap-1 text-sm text-muted-foreground">
            {r.safetyCritical && <ShieldAlert className="size-3 text-safety" aria-label="safety-critical" />}
            {r.label}
          </dt>
          <dd className="text-right">
            {r.value === null ? (
              <span className="text-sm italic text-muted-foreground">undetermined</span>
            ) : (
              <>
                <span className="font-mono font-semibold">{r.value}</span>
                {r.meaning && <span className="ml-2 text-sm text-muted-foreground">{r.meaning}</span>}
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
