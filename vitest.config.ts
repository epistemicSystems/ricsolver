import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Exact-match aliases: a prefix alias for "@resolver/core" would also capture "@resolver/core/browser".
const alias = [
  { find: /^@resolver\/schemas$/, replacement: path.resolve(__dirname, "packages/schemas/src/index.ts") },
  { find: /^@resolver\/schemas\/review$/, replacement: path.resolve(__dirname, "packages/schemas/src/review.ts") },
  { find: /^@resolver\/schemas\/ocr$/, replacement: path.resolve(__dirname, "packages/schemas/src/ocr.ts") },
  { find: /^@resolver\/schemas\/proxy$/, replacement: path.resolve(__dirname, "packages/schemas/src/proxy.ts") },
  { find: /^@resolver\/schemas\/freeform$/, replacement: path.resolve(__dirname, "packages/schemas/src/freeform.ts") },
  { find: /^@resolver\/schemas\/manual$/, replacement: path.resolve(__dirname, "packages/schemas/src/manual.ts") },
  { find: /^@resolver\/schemas\/timing$/, replacement: path.resolve(__dirname, "packages/schemas/src/timing.ts") },
  { find: /^@resolver\/metrics\/(.*)$/, replacement: path.resolve(__dirname, "packages/metrics/src") + "/$1.ts" },
  { find: /^@resolver\/proxy\/(.*)$/, replacement: path.resolve(__dirname, "packages/proxy/src") + "/$1.ts" },
  { find: /^@resolver\/pipeline\/(.*)$/, replacement: path.resolve(__dirname, "packages/pipeline/src") + "/$1.ts" },
  { find: /^@resolver\/core\/browser$/, replacement: path.resolve(__dirname, "packages/core/src/browser.ts") },
  { find: /^@resolver\/core$/, replacement: path.resolve(__dirname, "packages/core/src/index.ts") },
  { find: /^@resolver\/ui$/, replacement: path.resolve(__dirname, "packages/ui/src/index.ts") },
];

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "core",
          include: ["packages/core/**/*.test.ts", "packages/schemas/**/*.test.ts", "tests/**/*.test.ts"],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "ui",
          environment: "jsdom",
          include: ["packages/ui/src/**/*.test.tsx", "apps/web/src/**/*.test.tsx", "apps/decoder/src/**/*.test.tsx"],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
    ],
  },
});
