import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * "Runtime model features sit on top of the deterministic path, never inside it" is a rule in
 * the repo's CLAUDE.md, and this is the test that keeps it true as the app grows.
 *
 * `lib/ocr.ts` and `lib/assist.ts` are the only modules that speak to the model proxy. Nothing
 * that derives what the bench shows — the resolver call, the view mapping, the session store,
 * the family data, the exports — may import them, so `resolve(bundle, evidence)` is the same
 * function offline, unconfigured, and with the proxy answering. The cards themselves are the
 * exception, and they are named here: adding a fifth importer is a decision, not an accident.
 */
const MODEL_MODULES = /["']\.{1,2}\/(?:\.\.\/)*lib\/(ocr|assist)["']/;

/** The only files allowed to reach the proxy: the three cards, and the screen that appends evidence. */
const ALLOWED = new Set(["screens/bench/EntryPanes.tsx", "screens/bench/ResolvingRight.tsx", "screens/bench/ResolvedRight.tsx", "screens/Bench.tsx"]);

/** Everything the bench derives its state from. None of it may know a model exists. */
const DERIVATION = ["lib/view.ts", "lib/useSession.ts", "lib/route.ts", "lib/csv.ts", "lib/export.ts", "store/session.ts", "store/db.ts", "data/families.ts"];

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* sources(full);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== "test-utils.tsx") yield full;
  }
}

// Vitest supplies __dirname; under jsdom import.meta.url is not a file: URL.
const root = typeof __dirname === "string" ? __dirname : path.resolve(process.cwd(), "apps/web/src");

describe("the model sits on top of the resolver, never inside it", () => {
  it("nothing the bench derives its state from imports a model client", () => {
    const offenders = DERIVATION.filter((rel) => MODEL_MODULES.test(readFileSync(path.join(root, rel), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("only the cards themselves reach the proxy", () => {
    const importers: string[] = [];
    for (const file of sources(root)) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      if (rel === "lib/ocr.ts" || rel === "lib/assist.ts") continue;
      if (MODEL_MODULES.test(readFileSync(file, "utf8")) && !ALLOWED.has(rel)) importers.push(rel);
    }
    expect(importers).toEqual([]);
  });

  it("and the modules that do are switched off by default: no env var, no feature", () => {
    for (const rel of ["lib/ocr.ts", "lib/assist.ts"]) {
      const src = readFileSync(path.join(root, rel), "utf8");
      // Every endpoint is read per call from an env var, so an unset one hides the card and a
      // test can turn the feature on and off around a render.
      expect(src, rel).toMatch(/import\.meta\.env/);
    }
    expect(readFileSync(path.join(root, "lib/assist.ts"), "utf8")).toMatch(/VITE_FREEFORM_URL[\s\S]*VITE_MANUAL_URL/);
  });
});
