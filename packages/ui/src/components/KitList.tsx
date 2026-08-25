import { Package } from "lucide-react";
import { ProvenanceBadge, type ProvenanceInfo } from "./ProvenanceBadge";
import { cn } from "../lib/utils";

export interface KitRow {
  kitId: string;
  partNo: string;
  name: string;
  /** Item numbers the kit covers. */
  includes: string[];
  provenance: ProvenanceInfo;
}

export interface KitListProps {
  kits: KitRow[];
  /** Kits whose predicate is still unknown. */
  undetermined?: KitRow[];
  /** Lead treatment: larger part numbers, for kit-first paradigms (cartridgeKit, valveService). */
  lead?: boolean;
  emptyText?: string;
  className?: string;
}

/** Applicable kits (seal kit, rotating group…). Leads the resolved screen for cartridge-kit families. */
export function KitList({ kits, undetermined = [], lead = false, emptyText = "No applicable kits.", className }: KitListProps) {
  if (kits.length === 0 && undetermined.length === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{emptyText}</p>;
  return (
    <ul className={cn("grid gap-3", lead ? "grid-cols-1" : "sm:grid-cols-2", className)}>
      {kits.map((k) => (
        <li key={k.kitId} className="flex items-start gap-3 rounded-lg border bg-card p-4">
          <Package className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className={cn("font-mono font-semibold", lead ? "text-2xl" : "text-base")}>{k.partNo}</div>
            <div className="text-sm">{k.name}</div>
            {k.includes.length > 0 && <div className="mt-1 text-xs text-muted-foreground">covers items {k.includes.join(", ")}</div>}
          </div>
          <ProvenanceBadge {...k.provenance} />
        </li>
      ))}
      {undetermined.map((k) => (
        <li key={`u:${k.kitId}`} className="flex items-start gap-3 rounded-lg border border-dashed border-hole/60 p-4 text-muted-foreground">
          <Package className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="font-mono">{k.partNo}</div>
            <div className="text-sm">{k.name}</div>
            <div className="mt-1 text-xs">undetermined · withheld</div>
          </div>
          <ProvenanceBadge {...k.provenance} iconOnly />
        </li>
      ))}
    </ul>
  );
}
