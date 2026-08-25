import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import uiTailwind from "../../../packages/ui/tailwind.config";

/**
 * The app runs no Tailwind of its own: only the classes @resolver/ui ships exist. Its README
 * allow-list IS the `safelist` in packages/ui/tailwind.config.ts, so every class the app writes
 * must satisfy one of those entries. Component-internal classes are not the app's to use.
 */
type Entry = string | { pattern: RegExp; variants?: string[] };
const entries = (uiTailwind as { safelist: Entry[] }).safelist;

function allowed(cls: string): boolean {
  const colon = cls.indexOf(":");
  const variant = colon === -1 ? null : cls.slice(0, colon);
  const rest = colon === -1 ? cls : cls.slice(colon + 1);
  return entries.some((e) => {
    if (typeof e === "string") return variant === null && e === cls;
    if (variant === null) return e.pattern.test(cls);
    return !!e.variants?.includes(variant) && e.pattern.test(rest);
  });
}

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* sources(full);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== "test-utils.tsx") yield full;
  }
}

// Vitest supplies __dirname; under jsdom import.meta.url is not a file: URL.
const root = typeof __dirname === "string" ? __dirname : path.resolve(process.cwd(), "apps/web/src");

describe("apps/web stays inside the @resolver/ui allow-list", () => {
  it("every className the app writes is a listed class", () => {
    const offenders: string[] = [];
    for (const file of sources(root)) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/className="([^"]*)"/g)) {
        for (const cls of m[1]!.split(/\s+/).filter(Boolean)) if (!allowed(cls)) offenders.push(`${path.relative(root, file)}: ${cls}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("classes are only written as string literals, so the check above sees all of them", () => {
    const dynamic: string[] = [];
    for (const file of sources(root)) {
      const src = readFileSync(file, "utf8");
      if (/className=\{/.test(src) || /\bcn\(/.test(src)) dynamic.push(path.relative(root, file));
    }
    expect(dynamic).toEqual([]);
  });
});
