import { ProvenanceBadge, type ProvenanceInfo } from "./ProvenanceBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./Table";
import { cn } from "../lib/utils";

export interface BomRow {
  /** Callout number on the exploded view. Several rows can share one (variants of a part). */
  itemNo: string;
  partNo: string;
  desc: string;
  qty: number;
  provenance: ProvenanceInfo;
  notes?: string;
  /** For undetermined rows: what is still needed, e.g. "needs Size (cc)". */
  reason?: string;
}

export interface BomTableProps {
  /** Lines whose predicate evaluated true. */
  rows: BomRow[];
  /** Lines whose predicate is still unknown. Shown, never emitted. */
  undetermined?: BomRow[];
  selectedItem?: string | null;
  /** Item numbers marked failed (mark-failed mode). */
  failedItems?: string[];
  /** Show a checkbox column for marking failed parts. */
  markFailedMode?: boolean;
  onRowClick?: (itemNo: string) => void;
  onToggleFailed?: (itemNo: string) => void;
  emptyText?: string;
  className?: string;
}

/**
 * The piece-part BOM (PRD §5.3): applicable lines with provenance, plus the undetermined
 * lines set apart so a technician sees what evidence is still missing.
 */
export function BomTable({ rows, undetermined = [], selectedItem = null, failedItems = [], markFailedMode = false, onRowClick, onToggleFailed, emptyText = "No applicable lines yet.", className }: BomTableProps) {
  const failed = new Set(failedItems);
  if (rows.length === 0 && undetermined.length === 0) return <p className={cn("text-sm text-muted-foreground", className)}>{emptyText}</p>;
  return (
    <Table className={className}>
      <TableHeader>
        <TableRow>
          {markFailedMode && (
            <TableHead className="w-10">
              <span className="sr-only">Failed</span>
            </TableHead>
          )}
          <TableHead className="w-14">Item</TableHead>
          <TableHead>Part no.</TableHead>
          <TableHead>Description</TableHead>
          <TableHead className="w-12 text-right">Qty</TableHead>
          <TableHead className="w-28">Provenance</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => {
          const isFailed = failed.has(r.itemNo);
          return (
            <TableRow
              key={`${r.itemNo}:${r.partNo}`}
              data-state={selectedItem === r.itemNo ? "selected" : undefined}
              className={cn(onRowClick && "cursor-pointer", isFailed && "bg-destructive/10")}
              onClick={() => onRowClick?.(r.itemNo)}
            >
              {markFailedMode && (
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    className="size-4 accent-destructive"
                    checked={isFailed}
                    aria-label={`Mark item ${r.itemNo} failed`}
                    onChange={() => onToggleFailed?.(r.itemNo)}
                  />
                </TableCell>
              )}
              <TableCell className="font-mono text-muted-foreground">{r.itemNo}</TableCell>
              <TableCell className="font-mono font-semibold">{r.partNo}</TableCell>
              <TableCell>
                {r.desc}
                {r.notes && <span className="block text-xs text-muted-foreground">{r.notes}</span>}
              </TableCell>
              <TableCell className="text-right font-mono tabular-nums">{r.qty}</TableCell>
              <TableCell>
                <ProvenanceBadge {...r.provenance} />
              </TableCell>
            </TableRow>
          );
        })}
        {undetermined.length > 0 && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={markFailedMode ? 6 : 5} className="bg-muted/60 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Undetermined · withheld until the evidence decides
            </TableCell>
          </TableRow>
        )}
        {undetermined.map((r) => (
          <TableRow key={`u:${r.itemNo}:${r.partNo}`} className="text-muted-foreground hover:bg-transparent">
            {markFailedMode && <TableCell />}
            <TableCell className="font-mono">{r.itemNo}</TableCell>
            <TableCell className="font-mono">{r.partNo}</TableCell>
            <TableCell>
              {r.desc}
              {r.reason && <span className="block text-xs text-hole-foreground/80">{r.reason}</span>}
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums">{r.qty}</TableCell>
            <TableCell>
              <ProvenanceBadge {...r.provenance} iconOnly />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
