import * as React from "react";
import { cn } from "../lib/utils";

export interface AppShellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Breadcrumb or back link, rendered above the title. */
  nav?: React.ReactNode;
  /** Right-aligned header actions. */
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** Stretch to the viewport height. Default true; turn off when embedding. */
  fullHeight?: boolean;
  className?: string;
  contentClassName?: string;
}

/** Page frame shared by the three screens: sticky header with title, nav, and actions; a container for content. */
export function AppShell({ title, subtitle, nav, actions, children, fullHeight = true, className, contentClassName }: AppShellProps) {
  return (
    <div className={cn("flex flex-col bg-background text-foreground", fullHeight && "min-h-screen", className)}>
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="container flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
          <div className="flex min-w-0 flex-col">
            {nav && <div className="text-xs text-muted-foreground">{nav}</div>}
            <div className="flex items-baseline gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight">{title}</h1>
              {subtitle && <span className="text-sm text-muted-foreground">{subtitle}</span>}
            </div>
          </div>
          {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
        </div>
      </header>
      <main className={cn("container flex-1 py-6", contentClassName)}>{children}</main>
    </div>
  );
}
