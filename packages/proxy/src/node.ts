/**
 * Node adapter: the same Fetch handler, mounted as connect middleware. This is how the
 * bench reaches the proxy in `pnpm dev` (apps/web `vite.config.ts`), so the whole camera →
 * read → confirm → evidence path — and the two text routes with it — can be walked locally
 * before anything is deployed. Connect strips the mount prefix, which is why `/` is the
 * reader's path too (`routeOf`): `/__ocr` arrives here as `/`, `/__ocr/manual` as `/manual`.
 *
 * Without `ANTHROPIC_API_KEY` the mount is not an error: it answers 503, every model-assisted
 * card on the bench stays hidden, and the technician types the code. The deterministic path
 * never depends on this file existing.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { handlerFromEnv, type ProxyEnv } from "./env.ts";

export type NodeMiddleware = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;

export function proxyMiddleware(env: ProxyEnv = process.env as ProxyEnv): NodeMiddleware {
  let handler: ((req: Request) => Promise<Response>) | null = null;
  let configError: string | null = null;
  try {
    handler = handlerFromEnv(env);
  } catch (e) {
    configError = e instanceof Error ? e.message : String(e);
  }

  return (req, res) => {
    void (async () => {
      if (!handler) {
        res.statusCode = 503;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: configError ?? "the proxy is not configured" }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = Buffer.concat(chunks);

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        for (const v of Array.isArray(value) ? value : [value]) headers.append(key, v);
      }
      const method = req.method ?? "GET";
      const request = new Request(`http://localhost${req.url ?? "/"}`, {
        method,
        headers,
        ...(method === "GET" || method === "HEAD" || body.length === 0 ? {} : { body }),
      });

      const response = await handler(request);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    })().catch((e: unknown) => {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
    });
  };
}
