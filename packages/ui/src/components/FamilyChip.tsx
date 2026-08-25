import * as React from "react";
import { Badge } from "./Badge";
import { cn } from "../lib/utils";

/** What "resolved" means for a family (PRD §4). Drives the resolved screen's lead section. */
export type RepairParadigm = "piecePart" | "cartridgeKit" | "replaceUnit" | "valveService";

export const PARADIGM_LABEL: Record<RepairParadigm, string> = {
  piecePart: "piece-part",
  cartridgeKit: "cartridge kit",
  replaceUnit: "replace unit",
  valveService: "valve service",
};

export interface FamilyChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  displayName: string;
  manufacturer?: string;
  series?: string;
  revision?: string;
  paradigm?: RepairParadigm;
  selected?: boolean;
}

/** Preset chip for a supported family (PRD §5.1). Selecting one is itself evidence. */
export const FamilyChip = React.forwardRef<HTMLButtonElement, FamilyChipProps>(
  ({ displayName, manufacturer, series, revision, paradigm, selected, className, ...props }, ref) => {
    const meta = [manufacturer, series, revision && `rev ${revision}`].filter(Boolean).join(" · ");
    return (
      <button
        ref={ref}
        type="button"
        aria-pressed={selected}
        className={cn(
          "flex flex-col items-start gap-1 rounded-lg border px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card",
          className,
        )}
        {...props}
      >
        <span className="text-sm font-medium leading-tight">{displayName}</span>
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {meta && <span>{meta}</span>}
          {paradigm && (
            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
              {PARADIGM_LABEL[paradigm]}
            </Badge>
          )}
        </span>
      </button>
    );
  },
);
FamilyChip.displayName = "FamilyChip";
