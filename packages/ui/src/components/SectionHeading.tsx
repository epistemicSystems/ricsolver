import * as React from "react";
import { cn } from "../lib/utils";

export interface SectionHeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  /** Heading level. Default `h2`. */
  as?: "h2" | "h3";
  /** Right-aligned content on the same row: a count, a status, an action. */
  trailing?: React.ReactNode;
}

/**
 * The one section heading the screens use: `text-xs font-medium uppercase tracking-wide
 * text-muted-foreground`. Bench-dense; sits above a card, a list, or a table.
 */
export function SectionHeading({ as: Tag = "h2", trailing, className, children, ...props }: SectionHeadingProps) {
  const heading = (
    <Tag className={cn("text-xs font-medium uppercase tracking-wide text-muted-foreground", trailing ? undefined : className)} {...props}>
      {children}
    </Tag>
  );
  if (trailing == null) return heading;
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      {heading}
      {trailing}
    </div>
  );
}
