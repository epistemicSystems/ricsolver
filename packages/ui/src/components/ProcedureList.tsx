import { BookOpen } from "lucide-react";
import { ProvenanceBadge, type ProvenanceInfo } from "./ProvenanceBadge";
import { cn } from "../lib/utils";

export interface ProcedureRow {
  id: string;
  title: string;
  /** Service literature document id. */
  sourceId: string;
  /** Section or page in that document. */
  locator: string;
  provenance: ProvenanceInfo;
  /** Optional link to the section. */
  href?: string;
}

export interface ProcedureListProps {
  procedures: ProcedureRow[];
  emptyText?: string;
  className?: string;
}

/** Procedure references (PRD §5.3): links into the family's service literature, never the text itself. */
export function ProcedureList({ procedures, emptyText = "No procedure references for this variant.", className }: ProcedureListProps) {
  if (procedures.length === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{emptyText}</p>;
  return (
    <ul className={cn("divide-y rounded-lg border bg-card", className)}>
      {procedures.map((p) => (
        <li key={p.id} className="flex items-center gap-3 px-3 py-2">
          <BookOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">
              {p.href ? (
                <a href={p.href} className="underline-offset-4 hover:underline" target="_blank" rel="noreferrer">
                  {p.title}
                </a>
              ) : (
                p.title
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              {p.sourceId} · {p.locator}
            </div>
          </div>
          <ProvenanceBadge {...p.provenance} iconOnly />
        </li>
      ))}
    </ul>
  );
}
