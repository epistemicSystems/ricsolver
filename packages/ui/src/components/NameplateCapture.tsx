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
  /**
   * Whether the end of the code is visible. Starts as what the read reported and is the
   * technician's to correct: they can tilt the plate to the light, and the photograph cannot.
   * Unchecked, every position after the last character read stays open and the resolver asks.
   */
  complete?: boolean;
  onCompleteChange?: (complete: boolean) => void;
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
  /** Called with the confirmed text and extent; the app turns it into `codeText` evidence with `source: "ocr"`. */
  onUse?: (text: string, complete: boolean) => void;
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
  complete = true,
  onCompleteChange,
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
            if (text.trim()) onUse?.(text.trim(), complete);
          }}
        >
          <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Read from photo — confirm or correct
          </label>
          <Input id={id} mono value={text} onChange={(e) => onTextChange?.(e.target.value)} autoComplete="off" spellCheck={false} />
          <p className="font-mono text-xs text-muted-foreground">
            {confidence != null ? `OCR confidence ${confidence.toFixed(2)} — ` : ""}unreadable characters stay as ?; the resolver asks about them.
          </p>
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={complete}
              onChange={(e) => onCompleteChange?.(e.target.checked)}
            />
            <span>
              The code ends here — nothing is cut off by the edge of the plate, the edge of the photo, or paint.
              {!complete && " Positions after the last character read will stay open, and the resolver will ask about them."}
            </span>
          </label>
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
