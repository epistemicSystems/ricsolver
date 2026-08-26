import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";
import type { ReviewDecision } from "@resolver/schemas/review";
import type { NodeMiddleware } from "@resolver/proxy/node";

/**
 * Dev-only write side of /review/<family> (TDD §7.2 step 4, plan Sprint 2.3): the review
 * screen POSTs accept/reject decisions here, @resolver/pipeline applies them to
 * data/families with the same validation `pnpm validate` runs, and Vite's bundled data
 * import reloads the app with the new provenance. A static build has no endpoint — there
 * the screen is a read-only provenance browser.
 */
function reviewWriter(): Plugin {
  return {
    name: "resolver:review-writer",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/__review", (req, res) => {
        void (async () => {
          const json = (code: number, body: unknown) => {
            res.statusCode = code;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(body));
          };
          try {
            if (req.method !== "POST") return json(405, { ok: false, errors: ["POST only"], accepted: 0, findings: [], wrote: [] });
            const familyId = (req.url ?? "").replace(/^\/+/, "").split("?")[0] ?? "";
            if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(familyId)) {
              return json(400, { ok: false, errors: [`bad family id "${familyId}"`], accepted: 0, findings: [], wrote: [] });
            }
            const chunks: Buffer[] = [];
            for await (const chunk of req) chunks.push(chunk as Buffer);
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { reviewer?: unknown; decisions?: unknown };
            if (typeof body.reviewer !== "string" || !Array.isArray(body.decisions)) {
              return json(400, { ok: false, errors: ["expected { reviewer, decisions[] }"], accepted: 0, findings: [], wrote: [] });
            }
            const { applyReviewToDir } = await import("@resolver/pipeline/review-apply");
            const dir = path.resolve(server.config.root, "../../data/families", familyId);
            const result = applyReviewToDir(dir, { reviewer: body.reviewer, decisions: body.decisions as ReviewDecision[] });
            return json(result.ok ? 200 : 422, result);
          } catch (e) {
            return json(500, { ok: false, errors: [e instanceof Error ? e.message : String(e)], accepted: 0, findings: [], wrote: [] });
          }
        })();
      });
    },
  };
}

/**
 * Dev-only mount of the runtime model proxy (TDD §7.1, plan Sprints 6.1 and 6.2), so the whole
 * camera → read → confirm → evidence path — and the two text routes beside it — can be walked
 * before anything is deployed:
 *
 *   ANTHROPIC_API_KEY=… VITE_OCR_URL=/__ocr VITE_FREEFORM_URL=/__ocr/freeform VITE_MANUAL_URL=/__ocr/manual pnpm dev
 *
 * In production those three point at the deployed worker (`packages/proxy`) and nothing of it
 * is bundled here. With no key the mount answers 503 and the bench simply never shows the cards.
 */
function modelProxy(): Plugin {
  return {
    name: "resolver:model-proxy",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      // Registered synchronously so it sits ahead of Vite's SPA fallback; the proxy itself
      // is imported on the first request, so a dev server that never photographs anything
      // never loads it.
      let mounted: NodeMiddleware | null = null;
      server.middlewares.use("/__ocr", (req, res, next) => {
        void (async () => {
          mounted ??= (await import("@resolver/proxy/node")).proxyMiddleware();
          mounted(req, res, next);
        })();
      });
    },
  };
}

/**
 * The bench is a PWA (TDD §6, plan Sprint 4.4): the shell and the bundled family data are
 * precached, so resolution, viewing, and export never touch the network. `prompt`, not
 * `autoUpdate`: a new build waits for "Reload for the update" instead of reloading a session out
 * from under a technician. The worker is only emitted by `vite build`; `pnpm dev` runs without it.
 */
const pwa = VitePWA({
  registerType: "prompt",
  includeAssets: ["icon.svg", "apple-touch-icon.png"],
  manifest: {
    name: "Resolver bench",
    short_name: "Resolver",
    description: "Model code in, verified repair packet out. Resolution runs on the bench, offline.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#183162",
    icons: [
      { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      { src: "icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  },
  workbox: {
    globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
    // The family data rides inside the main chunk (import.meta.glob, eager); leave room for it and for three.js.
    maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
    cleanupOutdatedCaches: true,
    // The dev-only review and OCR endpoints are never pages.
    navigateFallbackDenylist: [/^\/__review/, /^\/__ocr/],
  },
});

export default defineConfig({
  plugins: [react(), reviewWriter(), modelProxy(), pwa],
  resolve: { dedupe: ["react", "react-dom"] },
});
