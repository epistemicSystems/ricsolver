/**
 * The nameplate-OCR wire contract (TDD §7.1, execution plan Sprint 6.1).
 *
 * One photo in, one transcription out. The model is a *reader*, never a resolver: it
 * transcribes the characters stamped on the plate and marks what it cannot read with `?`,
 * which is exactly what the grammar treats as a hole. It never completes a code, never
 * corrects one against a family, and never returns a part number — everything downstream
 * of the read is `parse`/`narrow`/`select` on evidence the technician confirmed.
 *
 * The same three definitions are used by all three sides, so no side can drift:
 *   - the bench (`apps/web/src/lib/ocr.ts`) validates what came back before showing it,
 *   - the proxy (`packages/proxy`) validates what the model produced before returning it,
 *   - the accuracy harness (`packages/proxy/src/eval.ts`) scores reads against goldens.
 *
 * Nothing here is a fact. An `OcrRead` becomes `Evidence{kind:"codeText", source:"ocr"}`
 * only after a human confirms or corrects the text on the confirm screen.
 */
import { z } from "zod";

/** What a camera on a bench actually produces; anything else is refused at the door. */
export const OcrMediaType = z.enum(["image/jpeg", "image/png", "image/webp"]);
export type OcrMediaType = z.infer<typeof OcrMediaType>;

export const OcrRequest = z.object({
  image: z.object({
    mediaType: OcrMediaType,
    /** Base64, no data: prefix and no newlines. */
    data: z.string().min(1),
  }),
});
export type OcrRequest = z.infer<typeof OcrRequest>;

export const OcrRead = z.object({
  /**
   * The model code as printed, with `?` for every character the photo does not settle.
   * Whitespace and separators are transcribed as they appear; the resolver normalizes.
   */
  text: z.string().min(1),
  /** The model's own confidence in the read, 0–1. Shown to the technician, never acted on. */
  confidence: z.number().min(0).max(1),
  /**
   * Could the end of the code be seen? False when the plate runs off the frame, its tail is
   * under paint, or the code wraps somewhere the photograph does not follow.
   *
   * This is an observation about the photograph, like `?` — not a judgement about the code. It
   * matters because a grammar's optional boxes carry a "(without code)" token: on a whole code
   * a box with nothing printed at it is *absent*, but on a clipped one it is merely unread, and
   * settling it would claim a unit the photograph never showed. `Evidence.complete` carries the
   * answer into `parse`, which leaves everything past the reading open for the resolver to ask
   * about. The technician confirms it on the bench alongside the characters themselves.
   */
  complete: z.boolean(),
  /**
   * Other legible lines on the plate — serial, date, patent, distributor stickers. Shown
   * as context so a serial number is never silently folded into the code.
   */
  otherLines: z.array(z.string()),
});
export type OcrRead = z.infer<typeof OcrRead>;

/** Every non-200 from the proxy. `retryAfterSeconds` is set when a limiter refused. */
export const OcrFailure = z.object({
  error: z.string().min(1),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type OcrFailure = z.infer<typeof OcrFailure>;
