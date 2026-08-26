import { ChevronRight } from "lucide-react";
import { Badge } from "./Badge";
import { cn } from "../lib/utils";

/** How a session began: a typed code, a confirmed nameplate read, or the family alone (no readable code). */
export type SessionMethod = "typed" | "ocr" | "family";

export interface SessionRow {
  id: string;
  /** Family display name, e.g. `Fixture FX /10`. */
  family: string;
  /** The code the session started from, or null when it started from the family alone. */
  code: string | null;
  method: SessionMethod;
  /** Session start, already formatted for display — the app owns date formatting. */
  started: string;
  /** Time from start to repair-resolved, e.g. `1m 12s`; null while the session is still open. */
  duration: string | null;
  /** The replacement code the packet printed, when one did. */
  replacementCode: string | null;
}

export interface SessionLogProps {
  rows: SessionRow[];
  /** Called with the session id to reopen it. Omit to render read-only. */
  onOpen?: (id: string) => void;
  emptyText?: string;
  className?: string;
}

const METHOD_LABEL: Record<SessionMethod, string> = { typed: "typed code", ocr: "nameplate photo", family: "family only" };

/**
 * The bench log (TDD §6 Timing): one row per session with its time to repair-resolved — the
 * north-star metric made visible on the bench. Rows reopen their session; the app exports the
 * same rows as CSV.
 */
export function SessionLog({ rows, onOpen, emptyText = "No sessions on this bench yet.", className }: SessionLogProps) {
  if (rows.length === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{emptyText}</p>;
  return (
    <ol className={cn("divide-y rounded-lg border bg-card", className)}>
      {rows.map((r) => {
        const identity = r.code ?? METHOD_LABEL[r.method];
        const outcome = r.replacementCode && r.replacementCode !== r.code ? ` → ${r.replacementCode}` : "";
        const body = (
          <>
            <span className="w-28 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{r.started}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{r.family}</span>
              <span className="block truncate font-mono text-xs text-muted-foreground">
                {identity}
                {outcome}
              </span>
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums">{r.duration ?? "—"}</span>
            {r.duration ? <Badge variant="validated">resolved</Badge> : <Badge variant="outline">open</Badge>}
            {onOpen && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
          </>
        );
        return (
          <li key={r.id}>
            {onOpen ? (
              <button
                type="button"
                className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onOpen(r.id)}
              >
                {body}
              </button>
            ) : (
              <div className="flex items-center gap-3 px-3 py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
