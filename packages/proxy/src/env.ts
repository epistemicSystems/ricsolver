/**
 * Environment → handler. One place where deployment configuration is read, so the worker,
 * the dev-server mount, and any other host all get the same limits and the same failure
 * when a key is missing (TDD §9: "Key in environment").
 */
import { createOcrHandler, DEFAULT_GLOBAL, DEFAULT_MAX_IMAGE_BYTES, DEFAULT_PER_CLIENT } from "./handler.ts";
import { anthropicOcr } from "./ocr.ts";

export interface ProxyEnv {
  /** Required. The proxy exists so this never reaches a browser. */
  ANTHROPIC_API_KEY?: string | undefined;
  /** Default `claude-opus-5`; whatever runs is recorded with every accuracy run. */
  OCR_MODEL?: string | undefined;
  /** Comma-separated exact origins allowed cross-origin. Unset → same-origin only. */
  OCR_ALLOWED_ORIGINS?: string | undefined;
  OCR_RATE_BURST?: string | undefined;
  OCR_RATE_PER_MINUTE?: string | undefined;
  OCR_GLOBAL_BURST?: string | undefined;
  OCR_GLOBAL_PER_MINUTE?: string | undefined;
  OCR_MAX_IMAGE_BYTES?: string | undefined;
}

const num = (raw: string | undefined, fallback: number): number => {
  const n = raw === undefined || raw.trim() === "" ? Number.NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function handlerFromEnv(env: ProxyEnv): (req: Request) => Promise<Response> {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set — the OCR proxy has no credentials");
  return createOcrHandler({
    transport: anthropicOcr(env.OCR_MODEL ? { apiKey, model: env.OCR_MODEL } : { apiKey }),
    perClient: { capacity: num(env.OCR_RATE_BURST, DEFAULT_PER_CLIENT.capacity), perMinute: num(env.OCR_RATE_PER_MINUTE, DEFAULT_PER_CLIENT.perMinute) },
    global: { capacity: num(env.OCR_GLOBAL_BURST, DEFAULT_GLOBAL.capacity), perMinute: num(env.OCR_GLOBAL_PER_MINUTE, DEFAULT_GLOBAL.perMinute) },
    maxImageBytes: num(env.OCR_MAX_IMAGE_BYTES, DEFAULT_MAX_IMAGE_BYTES),
    allowedOrigins: (env.OCR_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    onError: (e) => console.error("[ocr]", e instanceof Error ? e.message : e),
  });
}
