import * as React from "react";
import { Button } from "./Button";
import { Input } from "./Input";
import { SectionHeading } from "./SectionHeading";
import { cn } from "../lib/utils";

/** `idle`: viewfinder and shutter. `reading`: the photo is with the model. `confirm`: the read, editable. */
export type NameplateCapturePhase = "idle" | "reading" | "confirm";

export interface NameplateCaptureProps {
  phase: NameplateCapturePhase;
  /** The text read from the photo. Unreadable characters stay as `?`; the resolver asks about them. */
  text?: string;
  /** OCR confidence 0–1, shown so the technician knows how much to distrust the read. */
  confidence?: number | null;
  /** Other lines the photo showed — serial, date code, sticker. Context only; never evidence. */
  otherLines?: string[];
  /** What went wrong with the last attempt. The card stays usable; the code can be typed instead. */
  error?: string | null;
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
  /** Back to the viewfinder. During `reading` this is the cancel. */
  onRetake?: () => void;
  className?: string;
}

const DEFAULT_CAPTION: Record<NameplateCapturePhase, string> = {
  idle: "camera viewfinder — aim at the nameplate",
  reading: "captured — frame 1",
  confirm: "captured — frame 1",
};

/**
 * Nameplate capture (bench entry, PRD §5.1): photograph the nameplate, then confirm or correct
 * every character before it becomes evidence. The photo is read for the nameplate text only —
 * nothing is identified from pictures of the housing.
 */
export function NameplateCapture({
  phase,
  text = "",
  confidence,
  otherLines,
  error,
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
  const caption = viewfinderLabel ?? DEFAULT_CAPTION[phase];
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
          {error ? (
            <p className="text-xs text-destructive" role="status">
              {error} Type the code instead — the bench does not need the camera.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">The photo is read for the nameplate text only. You confirm every character before it is used.</p>
          )}
        </div>
      ) : phase === "reading" ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
            Reading the nameplate…
          </p>
          <Button type="button" size="lg" variant="outline" className="w-full" onClick={onRetake}>
            Cancel
          </Button>
          <p className="text-xs text-muted-foreground">Only the photograph is sent, and only to read its text. Nothing is stored.</p>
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
          {otherLines && otherLines.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Also on the plate — not part of the code:</p>
              {otherLines.map((line) => (
                <p key={line} className="font-mono text-xs text-muted-foreground">
                  {line}
                </p>
              ))}
            </div>
          )}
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
