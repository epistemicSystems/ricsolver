import * as React from "react";
import { ShieldAlert } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";
import { cn } from "../lib/utils";

/** One legal token for a hole. */
export interface DecodeOption {
  value: string;
  meaning?: string;
}

/** One grammar position as the strip renders it: determined (has `value`) or a hole. */
export interface DecodeSegment {
  /** Position id from the grammar; stable, referenced by predicates. */
  id: string;
  /** Position label, e.g. "Size (cc)". */
  label: string;
  /** Separator printed before this position in the code, e.g. "/" or "-". */
  separatorBefore?: string;
  /** The determined token value. Null or absent means the position is a hole; "" is a determined "(without code)" token, drawn as a dash. */
  value?: string | null;
  /** Human-readable meaning of the determined token. */
  meaning?: string | null;
  /** Remaining legal tokens for a hole. Tappable when `onPick` is set. */
  domain?: DecodeOption[];
  /** Optional positions may legitimately stay open. */
  optional?: boolean;
  /** Safety-critical positions must be determined before any packet issues. */
  safetyCritical?: boolean;
  /** Open AND needed for this repair (in the required set). */
  required?: boolean;
  /** Parser diagnostic for this position, e.g. `unrecognized Control at "?/10"`. */
  message?: string;
}

/** Holes with more legal tokens than this show a count instead of the list; the picker still lists them all. */
const DOMAIN_PREVIEW = 8;

export interface DecodeStripProps {
  segments: DecodeSegment[];
  /** Called when the user picks a token for a hole. Omit to render read-only. */
  onPick?: (positionId: string, value: string) => void;
  /** Show the position label under each segment. Default true. */
  showLabels?: boolean;
  size?: "default" | "lg";
  className?: string;
}

/**
 * The live decode strip (PRD §5.2): the model code rendered as labeled segments in
 * position order, parsed positions filled, holes highlighted. A hole with a domain
 * opens a picker; the pick becomes manual `codeFragment` evidence in the app.
 */
export function DecodeStrip({ segments, onPick, showLabels = true, size = "default", className }: DecodeStripProps) {
  return (
    <div className={cn("flex flex-wrap items-start gap-y-3", className)} role="list" aria-label="decoded model code">
      {segments.map((s, i) => {
        const sep = (s.separatorBefore ?? "").trim();
        return (
          <React.Fragment key={s.id}>
            {i > 0 &&
              (sep ? (
                <span aria-hidden className={cn("mx-1 self-start font-mono text-muted-foreground", size === "lg" ? "text-2xl leading-10" : "text-lg leading-8")}>
                  {sep}
                </span>
              ) : (
                <span aria-hidden className="w-2" />
              ))}
            <Segment segment={s} onPick={onPick} showLabel={showLabels} size={size} />
          </React.Fragment>
        );
      })}
    </div>
  );
}

function Segment({ segment: s, onPick, showLabel, size }: { segment: DecodeSegment; onPick?: DecodeStripProps["onPick"]; showLabel: boolean; size: "default" | "lg" }) {
  const [open, setOpen] = React.useState(false);
  const determined = s.value != null;
  const domain = s.domain ?? [];
  const interactive = !!onPick && !determined && domain.length > 0;
  const softHole = !!s.optional && !s.required;

  const chipBase = cn(
    "inline-flex min-w-[2.5rem] items-center justify-center rounded-md border px-2 font-mono font-semibold tracking-wide",
    size === "lg" ? "h-10 text-xl" : "h-8 text-base",
  );

  let chip: React.ReactNode;
  if (determined) {
    chip = (
      <span className={cn(chipBase, "border-border bg-card text-foreground")} title={s.meaning ?? undefined}>
        {s.value === "" ? "—" : s.value}
      </span>
    );
  } else {
    const holeClass = cn(
      chipBase,
      "border-dashed",
      softHole ? "border-muted-foreground/40 text-muted-foreground" : "border-hole bg-hole/10 text-hole-foreground",
      s.required && "ring-2 ring-hole/50",
      interactive && "cursor-pointer hover:bg-hole/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    );
    const glyph = softHole ? "–" : "?";
    chip = interactive ? (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={holeClass} aria-label={`${s.label}: choose a value`}>
            {glyph}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto min-w-[11rem] p-1">
          <p className="px-2 py-1 text-xs text-muted-foreground">{s.label}</p>
          <ul className="max-h-64 overflow-y-auto">
            {domain.map((opt) => (
              <li key={opt.value}>
                <button
                  type="button"
                  onClick={() => {
                    onPick?.(s.id, opt.value);
                    setOpen(false);
                  }}
                  className="flex w-full items-baseline gap-3 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <span className="min-w-[2rem] font-mono font-semibold">{opt.value}</span>
                  {opt.meaning && <span className="text-muted-foreground">{opt.meaning}</span>}
                </button>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    ) : (
      <span className={holeClass} aria-label={`${s.label}: undetermined`}>
        {glyph}
      </span>
    );
  }

  return (
    <div role="listitem" className="flex flex-col items-center gap-1">
      {chip}
      {showLabel && (
        <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-muted-foreground">
          {s.safetyCritical && <ShieldAlert className="size-3 text-safety" aria-label="safety-critical" />}
          {s.label}
        </span>
      )}
      {determined && s.meaning && <span className="max-w-[9rem] text-center text-xs text-foreground/80">{s.meaning}</span>}
      {!determined && domain.length > 0 && (
        <span className="max-w-[9rem] text-center font-mono text-[11px] text-muted-foreground">
          {domain.length > DOMAIN_PREVIEW ? `${domain.length} possible` : domain.map((d) => d.value).join(" · ")}
        </span>
      )}
      {s.message && <span className="max-w-[10rem] text-center text-[11px] text-destructive">{s.message}</span>}
    </div>
  );
}
