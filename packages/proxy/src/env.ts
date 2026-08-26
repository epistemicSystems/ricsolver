/**
 * Environment → handler. One place where deployment configuration is read, so the worker,
 * the dev-server mount, and any other host all get the same limits and the same failure
 * when a key is missing (TDD §9: "Key in environment").
 *
 * One key powers all three routes. The bench decides which of them it will use — each
 * feature has its own `VITE_*` switch and hides itself when it is unset — so a deployment
 * that wants only the nameplate reader configures only that on the bench, and the routes it
 * never calls cost nothing.
 */
import { createProxyHandler, DEFAULT_GLOBAL, DEFAULT_MAX_IMAGE_BYTES, DEFAULT_MAX_TEXT_BYTES, DEFAULT_PER_CLIENT } from "./handler.ts";
import { anthropicText } from "./model.ts";
import { anthropicOcr } from "./ocr.ts";
import { FREEFORM_REPAIR_HINT } from "./freeform.ts";

export interface ProxyEnv {
  /** Required. The proxy exists so this never reaches a browser. */
  ANTHROPIC_API_KEY?: string | undefined;
  /** Default `claude-opus-5`; whatever runs is recorded with every accuracy run. */
  OCR_MODEL?: string | undefined;
  /** The text routes (freeform evidence, ask-the-manual). Default `claude-opus-5`. */
  ASSIST_MODEL?: string | undefined;
  /** Comma-separated exact origins allowed cross-origin, for every route. Unset → same-origin only. */
  PROXY_ALLOWED_ORIGINS?: string | undefined;
  /** Per-caller and whole-function token buckets, shared across the three routes. */
  PROXY_RATE_BURST?: string | undefined;
  PROXY_RATE_PER_MINUTE?: string | undefined;
  PROXY_GLOBAL_BURST?: string | undefined;
  PROXY_GLOBAL_PER_MINUTE?: string | undefined;
  OCR_MAX_IMAGE_BYTES?: string | undefined;
  ASSIST_MAX_TEXT_BYTES?: string | undefined;
}

const num = (raw: string | undefined, fallback: number): number => {
  const n = raw === undefined || raw.trim() === "" ? Number.NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function handlerFromEnv(env: ProxyEnv): (req: Request) => Promise<Response> {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set — the model proxy has no credentials");
  return createProxyHandler({
    transport: anthropicOcr(env.OCR_MODEL ? { apiKey, model: env.OCR_MODEL } : { apiKey }),
    // The two text routes share a transport; each supplies its own system prompt, and the
    // repair hint that matters most is the one that says an empty answer is a legal answer.
    textTransport: anthropicText({ apiKey, ...(env.ASSIST_MODEL ? { model: env.ASSIST_MODEL } : {}), repairHint: FREEFORM_REPAIR_HINT }),
    perClient: { capacity: num(env.PROXY_RATE_BURST, DEFAULT_PER_CLIENT.capacity), perMinute: num(env.PROXY_RATE_PER_MINUTE, DEFAULT_PER_CLIENT.perMinute) },
    global: { capacity: num(env.PROXY_GLOBAL_BURST, DEFAULT_GLOBAL.capacity), perMinute: num(env.PROXY_GLOBAL_PER_MINUTE, DEFAULT_GLOBAL.perMinute) },
    maxImageBytes: num(env.OCR_MAX_IMAGE_BYTES, DEFAULT_MAX_IMAGE_BYTES),
    maxTextBytes: num(env.ASSIST_MAX_TEXT_BYTES, DEFAULT_MAX_TEXT_BYTES),
    allowedOrigins: (env.PROXY_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    onError: (e) => console.error("[proxy]", e instanceof Error ? e.message : e),
  });
}
