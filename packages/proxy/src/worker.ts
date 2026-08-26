/**
 * The deployed entry point: a Cloudflare Workers module (`wrangler deploy`), which is also
 * the shape Vercel and Netlify edge functions take. Everything it does is in `handler.ts`;
 * this file only carries the platform's signature and keeps the handler alive across
 * requests in one isolate, so the rate-limit buckets mean something.
 */
import { handlerFromEnv, type ProxyEnv } from "./env.ts";

let handler: ((req: Request) => Promise<Response>) | null = null;

export default {
  async fetch(request: Request, env: ProxyEnv): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname !== "/ocr" && pathname !== "/") {
      return new Response(JSON.stringify({ error: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    }
    try {
      handler ??= handlerFromEnv(env);
    } catch (e) {
      console.error("[ocr]", e instanceof Error ? e.message : e);
      return new Response(JSON.stringify({ error: "the proxy is not configured" }), { status: 503, headers: { "content-type": "application/json" } });
    }
    return handler(request);
  },
};
