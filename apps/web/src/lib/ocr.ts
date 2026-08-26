/**
 * The bench's side of nameplate OCR (TDD §7.1, execution plan Sprint 6.1).
 *
 * A photo goes to the proxy (`packages/proxy`), a validated `OcrRead` comes back, and the
 * technician confirms or corrects it before `Bench.tsx` turns the text into
 * `Evidence{kind:"codeText", source:"ocr"}`. Nothing here writes a fact, and no resolution
 * path imports this file: `resolve(bundle, evidence)` runs the same offline as online.
 *
 * The feature is on only when `VITE_OCR_URL` is built in, and it hides itself when the
 * bench is offline — a shop floor with bad Wi-Fi keeps a working bench with a keyboard.
 * `ocrEndpoint()` reads the env per call rather than at module load so tests can turn the
 * feature on and off around a render.
 */
import { OcrRead } from "@resolver/schemas/ocr";
import type { OcrRequest } from "@resolver/schemas/ocr";
import { OcrMediaType } from "@resolver/schemas/ocr";

export type OcrImage = OcrRequest["image"];

/** POST endpoint of the model proxy. Unset → the camera card never renders. */
export const ocrEndpoint = (): string => ((import.meta.env["VITE_OCR_URL"] as string | undefined) ?? "").trim();
export const ocrConfigured = (): boolean => ocrEndpoint() !== "";

/** Everything the technician should see. Anything else is reported as a failed read. */
export class OcrError extends Error {}

/** The proxy's own ceiling is 5 MB; refuse earlier and say so rather than spend the call. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Long edge after downscaling. A nameplate is text on a small plate; more pixels buy nothing. */
const MAX_EDGE = 1600;

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

const base64Bytes = (data: string): number => Math.floor((data.length * 3) / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);

/**
 * Shrink a phone photo to something worth uploading. This is payload sizing, not image
 * processing: no thresholding, no deskew, no contrast tricks. Sprint 6.1 records the read
 * rate as it is; preprocessing is only justified if that number demands it.
 * Returns null when the browser cannot do it, and the original bytes are sent instead.
 */
async function downscale(file: File): Promise<OcrImage | null> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const comma = dataUrl.indexOf(",");
    if (comma < 0 || !dataUrl.startsWith("data:image/jpeg")) return null;
    return { mediaType: "image/jpeg", data: dataUrl.slice(comma + 1) };
  } catch {
    return null;
  }
}

/** `Blob.arrayBuffer` is not everywhere the bench runs (older iPad Safari); FileReader is. */
async function fileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") return new Uint8Array(await file.arrayBuffer());
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new OcrError("That photograph could not be read from the camera."));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * One camera file → the wire shape. Downscaling also transcodes, which is how an iPad's
 * HEIC becomes a JPEG the proxy accepts; only when the browser cannot decode the file at
 * all does its own declared type have to be one the contract allows.
 */
export async function prepareImage(file: File): Promise<OcrImage> {
  let image = await downscale(file);
  if (!image) {
    const declared = OcrMediaType.safeParse(file.type);
    if (!declared.success) throw new OcrError("That file is not a JPEG, PNG or WebP photograph.");
    image = { mediaType: declared.data, data: toBase64(await fileBytes(file)) };
  }
  if (base64Bytes(image.data) > MAX_IMAGE_BYTES) throw new OcrError("That photograph is too large to send.");
  return image;
}

/** Send one image to the proxy and validate what comes back before anyone sees it. */
export async function readNameplate(image: OcrImage, signal?: AbortSignal): Promise<OcrRead> {
  const endpoint = ocrEndpoint();
  if (!endpoint) throw new OcrError("The nameplate reader is not configured on this bench.");

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image }),
      ...(signal ? { signal } : {}),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new OcrError("The nameplate reader is unreachable.");
  }

  if (!res.ok) {
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after"));
      throw new OcrError(Number.isFinite(retry) && retry > 0 ? `The reader is busy — try again in ${retry}s.` : "The reader is busy — try again shortly.");
    }
    if (res.status === 413) throw new OcrError("That photograph is too large to send.");
    if (res.status === 503) throw new OcrError("The nameplate reader is not configured.");
    throw new OcrError("The nameplate could not be read.");
  }

  const parsed = OcrRead.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new OcrError("The nameplate could not be read.");
  return parsed.data;
}

/** `navigator.onLine` as a store, so the camera card disappears when the network does. */
export function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}
