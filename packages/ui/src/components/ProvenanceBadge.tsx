import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { Badge } from "./Badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "./Tooltip";
import { cn } from "../lib/utils";

export type ProvenanceStatus = "validated" | "draft" | "placeholder";

/** The provenance fields the UI shows. Every claim in a packet carries one (TDD §3.1). */
export interface ProvenanceInfo {
  status: ProvenanceStatus;
  sourceId?: string;
  /** "p.12, table 3" or a section id. */
  locator?: string;
  extractedBy?: "human" | "model";
  validatedBy?: string;
  /** ISO date. */
  validatedAt?: string;
}

export interface ProvenanceBadgeProps extends ProvenanceInfo {
  /** Show only the status icon. */
  iconOnly?: boolean;
  className?: string;
}

const ICONS = { validated: CircleCheck, draft: TriangleAlert, placeholder: CircleAlert } as const;

/**
 * Provenance status with the source on hover. `draft` renders as a warning, `placeholder`
 * as an explicit red badge - placeholder data is visible, never silent.
 */
export function ProvenanceBadge({ status, sourceId, locator, extractedBy, validatedBy, validatedAt, iconOnly, className }: ProvenanceBadgeProps) {
  const Icon = ICONS[status];
  const badge = (
    <Badge variant={status} className={cn("cursor-default", className)} aria-label={`provenance: ${status}`}>
      <Icon aria-hidden />
      {!iconOnly && status}
    </Badge>
  );
  if (!sourceId && !locator && !validatedBy && !extractedBy) return badge;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          {sourceId && (
            <>
              <dt className="opacity-70">source</dt>
              <dd>{sourceId}</dd>
            </>
          )}
          {locator && (
            <>
              <dt className="opacity-70">locator</dt>
              <dd>{locator}</dd>
            </>
          )}
          {extractedBy && (
            <>
              <dt className="opacity-70">extracted by</dt>
              <dd>{extractedBy}</dd>
            </>
          )}
          {validatedBy && (
            <>
              <dt className="opacity-70">validated by</dt>
              <dd>
                {validatedBy}
                {validatedAt ? ` · ${validatedAt.slice(0, 10)}` : ""}
              </dd>
            </>
          )}
        </dl>
      </TooltipContent>
    </Tooltip>
  );
}
