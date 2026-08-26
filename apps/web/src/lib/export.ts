/** Hand a text document to the browser as a download. No-op where the Blob URL API is missing (tests). */
export function downloadText(filename: string, text: string, type: string): void {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return;
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** A JSON document, pretty-printed, as a download. */
export const downloadJson = (filename: string, payload: unknown): void =>
  downloadText(filename, JSON.stringify(payload, null, 2), "application/json");
