/**
 * The model proxy (TDD §9, execution plan Sprint 6.1): one function, rate-limited, so no
 * API key ships to the browser. It speaks the Fetch API and nothing else — no Node, no
 * platform globals — so the same handler runs on Cloudflare, on a Vite dev server through
 * `node.ts`, and in Vitest against plain `Request` objects.
 *
 * It is the only place in the system where a model is reached at runtime, and it is
 * deliberately thin: check the caller, check the payload, transcribe, validate, return.
 * It holds no state about a session, writes nothing, and knows nothing about families —
 * resolution happens on the bench, offline, from evidence the technician confirmed.
 */
import { OcrRequest } from "@resolver/schemas/ocr";
import { Buckets, type RateLimit } from "./limit.ts";
import { readNameplate, type OcrTransport } from "./ocr.ts";

export interface OcrHandlerOptions {
  transport: OcrTransport;
  /** Per-caller bucket. Default: 6 burst, 6/minute — a bench photographs one plate at a time. */
  perClient?: RateLimit;
  /** Whole-function bucket; the spend ceiling. Default: 30 burst, 30/minute. */
  global?: RateLimit;
  /** Refused above this, before the model is reached. Default 5 MB of decoded image. */
  maxImageBytes?: number;
  /**
   * Exact origins allowed to call cross-origin, e.g. `https://bench.example`. A request
   * carrying an `Origin` this list does not hold is refused before any work — a browser
   * would drop the response anyway, but the call would already have cost money. Empty
   * (the default) means same-origin only, which is what the dev server and the CLI are.
   */
  allowedOrigins?: string[];
  /** Test seams. */
  now?: () => number;
  clientKey?: (req: Request) => string;
  onError?: (e: unknown) => void;
}

export const DEFAULT_PER_CLIENT: RateLimit = { capacity: 6, perMinute: 6 };
export const DEFAULT_GLOBAL: RateLimit = { capacity: 30, perMinute: 30 };
export const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Whatever the platform put in front of us; "unknown" collapses to one shared bucket. */
function defaultClientKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  return (
    req.headers.get("cf-connecting-ip") ??
    (forwarded ? (forwarded.split(",")[0] ?? "").trim() || null : null) ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

/** Decoded byte count of a base64 payload, without allocating the bytes. */
export function base64Bytes(data: string): number {
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((data.length * 3) / 4) - padding);
}

export function createOcrHandler(opts: OcrHandlerOptions): (req: Request) => Promise<Response> {
  const perClient = new Buckets(opts.perClient ?? DEFAULT_PER_CLIENT, opts.now);
  const global = new Buckets(opts.global ?? DEFAULT_GLOBAL, opts.now);
  const maxImageBytes = opts.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const allowed = new Set(opts.allowedOrigins ?? []);
  const clientKey = opts.clientKey ?? defaultClientKey;

  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get("origin");
    const cors: Record<string, string> = {};
    if (origin) {
      if (!allowed.has(origin)) return json({ error: "origin not allowed" }, 403, {});
      cors["access-control-allow-origin"] = origin;
      cors["vary"] = "origin";
    }

    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { ...cors, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" },
      });
    }
    if (req.method !== "POST") return json({ error: "POST only" }, 405, cors);
    if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
      return json({ error: "expected content-type: application/json" }, 415, cors);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ error: "body is not JSON" }, 400, cors);
    }
    const parsed = OcrRequest.safeParse(body);
    if (!parsed.success) {
      return json({ error: `not an OcrRequest — ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}` }, 400, cors);
    }
    const { image } = parsed.data;
    if (base64Bytes(image.data) > maxImageBytes) {
      return json({ error: `image is larger than ${Math.round(maxImageBytes / 1024 / 1024)} MB` }, 413, cors);
    }

    // Cheap checks first: a refused caller must never reach the model.
    const gate = global.take("*");
    if (!gate.ok) return json({ error: "the proxy is at its rate limit", retryAfterSeconds: gate.retryAfterSeconds }, 429, { ...cors, "retry-after": String(gate.retryAfterSeconds) });
    const mine = perClient.take(clientKey(req));
    if (!mine.ok) return json({ error: "too many reads from this bench", retryAfterSeconds: mine.retryAfterSeconds }, 429, { ...cors, "retry-after": String(mine.retryAfterSeconds) });

    try {
      const result = await readNameplate(opts.transport, image);
      return json(result.read, 200, cors);
    } catch (e) {
      // The bench degrades to typing the code, so the message stays short and internal
      // detail (keys, model ids, upstream bodies) never crosses the wire.
      opts.onError?.(e);
      return json({ error: "the nameplate could not be read" }, 502, cors);
    }
  };
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "content-type": "application/json" } });
}
