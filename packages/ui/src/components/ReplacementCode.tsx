import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./Button";
import { cn } from "../lib/utils";

export interface ReplacementCodeProps {
  /** The orderable code pretty-printed from the AST, or null while a printed position is still open. */
  code: string | null;
  /** Labels of the positions still open when `code` is null. */
  holes?: string[];
  onCopy?: (code: string) => void;
  className?: string;
}

/** Replacement code (PRD §5.3): the AST printed back into a valid, orderable code. */
export function ReplacementCode({ code, holes = [], onCopy, className }: ReplacementCodeProps) {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      // Clipboard unavailable (insecure context): the code stays selectable on screen.
    }
    onCopy?.(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  if (!code) {
    return (
      <div className={cn("rounded-lg border border-dashed px-4 py-3", className)}>
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Replacement code</div>
        <p className="mt-1 text-sm text-muted-foreground">
          Cannot print yet{holes.length ? ` — ${holes.join(", ")} still undetermined` : ""}. A code is only printed when every printed position is known.
        </p>
      </div>
    );
  }
  return (
    <div className={cn("flex items-center gap-3 rounded-lg border bg-card px-4 py-3", className)}>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Replacement code</div>
        <code className="block select-all truncate font-mono text-xl font-semibold tracking-wide">{code}</code>
      </div>
      <Button variant="outline" size="sm" onClick={copy} aria-label="Copy replacement code">
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
