import * as React from "react";
import { Button } from "./Button";
import { Input } from "./Input";
import { SectionHeading } from "./SectionHeading";
import { cn } from "../lib/utils";

export type NameplateCapturePhase = "idle" | "confirm";

export interface NameplateCaptureProps {
  /** `idle`: viewfinder and shutter. `confirm`: the OCR read, editable, with use / retake. */
  phase: NameplateCapturePhase;
  /** The text read from the photo. Unreadable characters stay as `?`; the resolver asks about them. */
  text?: string;
  /** OCR confidence 0–1, shown so the technician knows how much to distrust the read. */
  confidence?: number | null;
  /** Replace the placeholder viewfinder with a live `<video>` or the captured frame. */
  viewfinder?: React.ReactNode;
  /** Caption inside the placeholder viewfinder. Defaults per phase. */
  viewfinderLabel?: string;
  /** Default "Nameplate capture". */
  title?: string;
  onCapture?: () => void;
  onTextChange?: (text: string) => void;
  /** Called with the confirmed text; the app turns it into `codeText` evidence with `source: "ocr"`. */
  onUse?: (text: string) => void;
  onRetake?: () => void;
  className?: string;
}

/**
 * Nameplate capture (bench entry, PRD §5.1): photograph the nameplate, then confirm or correct
 * every character before it becomes evidence. The photo is read for the nameplate text only —
 * nothing is identified from pictures of the housing.
 */
export function NameplateCapture({
  phase,
  text = "",
  confidence,
  viewfinder,
  viewfinderLabel,
  title = "Nameplate capture",
  onCapture,
  onTextChange,
  onUse,
  onRetake,
  className,
}: NameplateCaptureProps) {
  const id = React.useId();
  const caption = viewfinderLabel ?? (phase === "idle" ? "camera viewfinder — aim at the nameplate" : "captured — frame 1");
  return (
    <section className={cn("flex flex-col space-y-3 rounded-lg border border-border bg-card p-4", className)} aria-label={title}>
      <SectionHeading>{title}</SectionHeading>
      <div className="rs-viewfinder flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-md bg-muted">
        {viewfinder ?? <span className="font-mono text-sm text-muted-foreground">{caption}</span>}
      </div>
      {phase === "idle" ? (
        <div className="space-y-2">
          <Button size="lg" className="w-full" onClick={onCapture}>
            Photograph the nameplate
          </Button>
          <p className="text-xs text-muted-foreground">The photo is read for the nameplate text only. You confirm every character before it is used.</p>
        </div>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) onUse?.(text.trim());
          }}
        >
          <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Read from photo — confirm or correct
          </label>
          <Input id={id} mono value={text} onChange={(e) => onTextChange?.(e.target.value)} autoComplete="off" spellCheck={false} />
          <p className="font-mono text-xs text-muted-foreground">
            {confidence != null ? `OCR confidence ${confidence.toFixed(2)} — ` : ""}unreadable characters stay as ?; the resolver asks about them.
          </p>
          <div className="flex gap-2">
            <Button type="submit" size="lg" className="flex-[2]" disabled={!text.trim()}>
              Use this code
            </Button>
            <Button type="button" size="lg" variant="outline" className="flex-1" onClick={onRetake}>
              Retake
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
