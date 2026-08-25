import * as React from "react";
import { AppShell } from "./AppShell";
import { cn } from "../lib/utils";

export interface BenchShellProps {
  /** Default "Resolver". */
  title?: React.ReactNode;
  /** Default "Fixture bench". */
  subtitle?: React.ReactNode;
  nav?: React.ReactNode;
  actions?: React.ReactNode;
  /** Left pane: the exploded view while resolving, nameplate capture and family chips on entry. */
  left: React.ReactNode;
  /** Right pane: the evidence-driven stack (decode strip, counter, question, evidence, packet). */
  right: React.ReactNode;
  /** `data-screen-label` on each pane, e.g. "Diagram pane" / "Resolving". */
  leftLabel?: string;
  rightLabel?: string;
  /** Left pane share of the width, in percent. Default 58. */
  split?: number;
  /** CSS height of the pane row. Default `calc(100vh - 110px)`: the viewport minus the shell header and container padding. */
  paneHeight?: number | string;
  className?: string;
}

/**
 * The bench shell (iPad landscape): a persistent two-pane frame over `AppShell`. The diagram or
 * capture pane on the left, the evidence-driven stack on the right, each scrolling on its own.
 * Adds the `rs-bench` density rules — 56px touch targets and 16px inputs for gloved hands.
 */
export function BenchShell({
  title = "Resolver",
  subtitle = "Fixture bench",
  nav,
  actions,
  left,
  right,
  leftLabel,
  rightLabel,
  split = 58,
  paneHeight = "calc(100vh - 110px)",
  className,
}: BenchShellProps) {
  const share = Math.min(90, Math.max(10, split));
  return (
    <AppShell title={title} subtitle={subtitle} nav={nav} actions={actions} className={cn("rs-bench", className)}>
      <div className="grid gap-4" style={{ gridTemplateColumns: `minmax(0, ${share}fr) minmax(0, ${100 - share}fr)`, height: paneHeight }}>
        <div className="flex min-w-0 flex-col gap-3 overflow-auto [&>*]:shrink-0" data-screen-label={leftLabel}>
          {left}
        </div>
        <div className="flex min-w-0 flex-col gap-3 overflow-auto pr-0.5 [&>*]:shrink-0" data-screen-label={rightLabel}>
          {right}
        </div>
      </div>
    </AppShell>
  );
}
