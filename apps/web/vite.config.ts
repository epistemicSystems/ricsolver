import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import type { ReviewDecision } from "@resolver/schemas/review";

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

export default defineConfig({
  plugins: [react(), reviewWriter()],
  resolve: { dedupe: ["react", "react-dom"] },
});
