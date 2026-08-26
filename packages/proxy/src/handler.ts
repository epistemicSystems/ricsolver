/**
 * The model proxy (TDD §9, execution plan Sprints 6.1 and 6.2): one function, rate-limited,
 * so no API key ships to the browser. It speaks the Fetch API and nothing else — no Node, no
 * platform globals — so the same handler runs on Cloudflare, on a Vite dev server through
 * `node.ts`, and in Vitest against plain `Request` objects.
 *
 * Three routes, one gate. `/ocr` reads a nameplate photograph, `/freeform` maps a spoken
 * description onto a family's vocabulary, `/manual` answers a question from the sections a
 * bundle indexes. Every one of them is deliberately thin: check the caller, check the
 * payload, ask, validate, return. The proxy holds no state about a session, writes nothing,
 * and knows nothing about families — resolution happens on the bench, offline, from evidence
 * the technician confirmed.
 *
 * Order matters and is asserted in `tests/proxy.test.ts`: method, content type, size, schema,
 * origin, rate limit, *then* the model. Everything past that point costs money.
 */
import type { ZodError } from "zod";
import { FreeformRequest } from "@resolver/schemas/freeform";
import { ManualRequest } from "@resolver/schemas/manual";
import { OcrRequest } from "@resolver/schemas/ocr";
import { Buckets, type RateLimit } from "./limit.ts";
import { suggestFromDescription } from "./freeform.ts";
import { answerFromManual } from "./manual.ts";
import { readNameplate, type OcrTransport } from "./ocr.ts";
import type { TextTransport } from "./model.ts";

export interface ProxyHandlerOptions {
  /** The nameplate reader (`/ocr`). Omitted, that route answers 503 and the bench hides its card. */
  transport?: OcrTransport;
  /** Freeform evidence and ask-the-manual (`/freeform`, `/manual`). Same story when omitted. */
  textTransport?: TextTransport;
  /** Per-caller bucket, across all three routes. Default: 6 burst, 6/minute — a bench works one unit at a time. */
  perClient?: RateLimit;
  /** Whole-function bucket; the spend ceiling. Default: 30 burst, 30/minute. */
  global?: RateLimit;
  /** Refused above this, before the model is reached. Default 5 MB of decoded image. */
  maxImageBytes?: number;
  /** The same for a text route's whole request body. Default 64 KB — a description, not a document. */
  maxTextBytes?: number;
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

/** Sprint 6.1's name for the one-route proxy; kept because that is what it is. */
export type OcrHandlerOptions = ProxyHandlerOptions;

export const DEFAULT_PER_CLIENT: RateLimit = { capacity: 6, perMinute: 6 };
export const DEFAULT_GLOBAL: RateLimit = { capacity: 30, perMinute: 30 };
export const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_TEXT_BYTES = 64 * 1024;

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

/** `/ocr` and `/` are the reader; the dev-server mount strips its prefix, so `/` has to mean something. */
export type ProxyRoute = "ocr" | "freeform" | "manual";

export function routeOf(url: string): ProxyRoute | null {
  const path = new URL(url).pathname.replace(/\/+$/, "");
  if (path === "" || path === "/ocr") return "ocr";
  if (path === "/freeform") return "freeform";
  if (path === "/manual") return "manual";
  return null;
}

/** What the bench is told when a route's model call failed. Short, constant, and never upstream detail. */
const FAILURE: Record<ProxyRoute, string> = {
  ocr: "the nameplate could not be read",
  freeform: "the description could not be read",
  manual: "the question could not be answered",
};

export function createProxyHandler(opts: ProxyHandlerOptions): (req: Request) => Promise<Response> {
  const perClient = new Buckets(opts.perClient ?? DEFAULT_PER_CLIENT, opts.now);
  const global = new Buckets(opts.global ?? DEFAULT_GLOBAL, opts.now);
  const maxImageBytes = opts.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const maxTextBytes = opts.maxTextBytes ?? DEFAULT_MAX_TEXT_BYTES;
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
    const route = routeOf(req.url);
    if (!route) return json({ error: "not found" }, 404, cors);
    if (req.method !== "POST") return json({ error: "POST only" }, 405, cors);
    if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
      return json({ error: "expected content-type: application/json" }, 415, cors);
    }

    const raw = await req.text();
    // A text route's whole body is capped; the reader's cap is on the decoded image, because
    // base64 of a legal photograph is far larger than anything a question needs.
    if (route !== "ocr" && new TextEncoder().encode(raw).length > maxTextBytes) {
      return json({ error: `that is more than ${Math.round(maxTextBytes / 1024)} KB of request — ask a shorter question` }, 413, cors);
    }
    let body: unknown;
    try {
      body = JSON.parse(raw) as unknown;
    } catch {
      return json({ error: "body is not JSON" }, 400, cors);
    }

    const rejected = (what: string, error: ZodError): Response =>
      json({ error: `not ${what} — ${error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}` }, 400, cors);
    /** The buckets, spent together: cheap checks first, so a refused caller never reaches the model. */
    const spend = (): Response | null => {
      const all = global.take("*");
      if (!all.ok) return json({ error: "the proxy is at its rate limit", retryAfterSeconds: all.retryAfterSeconds }, 429, { ...cors, "retry-after": String(all.retryAfterSeconds) });
      const mine = perClient.take(clientKey(req));
      if (!mine.ok) return json({ error: "too many reads from this bench", retryAfterSeconds: mine.retryAfterSeconds }, 429, { ...cors, "retry-after": String(mine.retryAfterSeconds) });
      return null;
    };
    // The bench degrades to typing the code and reading the manual itself, so the message stays
    // short and internal detail (keys, model ids, upstream bodies) never crosses the wire.
    const failed = (e: unknown): Response => {
      opts.onError?.(e);
      return json({ error: FAILURE[route] }, 502, cors);
    };
    const unconfigured = (): Response => json({ error: "the proxy is not configured for that" }, 503, cors);

    if (route === "ocr") {
      const parsed = OcrRequest.safeParse(body);
      if (!parsed.success) return rejected("an OcrRequest", parsed.error);
      const { image } = parsed.data;
      if (base64Bytes(image.data) > maxImageBytes) {
        return json({ error: `image is larger than ${Math.round(maxImageBytes / 1024 / 1024)} MB` }, 413, cors);
      }
      if (!opts.transport) return unconfigured();
      const limited = spend();
      if (limited) return limited;
      try {
        return json((await readNameplate(opts.transport, image)).read, 200, cors);
      } catch (e) {
        return failed(e);
      }
    }

    if (route === "freeform") {
      const parsed = FreeformRequest.safeParse(body);
      if (!parsed.success) return rejected("a FreeformRequest", parsed.error);
      if (!opts.textTransport) return unconfigured();
      const limited = spend();
      if (limited) return limited;
      try {
        return json((await suggestFromDescription(opts.textTransport, parsed.data)).value, 200, cors);
      } catch (e) {
        return failed(e);
      }
    }

    const parsed = ManualRequest.safeParse(body);
    if (!parsed.success) return rejected("a ManualRequest", parsed.error);
    if (!opts.textTransport) return unconfigured();
    const limited = spend();
    if (limited) return limited;
    try {
      return json((await answerFromManual(opts.textTransport, parsed.data)).value, 200, cors);
    } catch (e) {
      return failed(e);
    }
  };
}

/** Sprint 6.1's entry point: the same handler, and `/freeform` and `/manual` answer 503 unless configured. */
export const createOcrHandler = createProxyHandler;

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "content-type": "application/json" } });
}
