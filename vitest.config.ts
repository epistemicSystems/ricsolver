import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: {
    alias: {
      "@resolver/schemas": path.resolve(__dirname, "packages/schemas/src/index.ts"),
      "@resolver/core": path.resolve(__dirname, "packages/core/src/index.ts"),
    },
  },
  test: { include: ["packages/**/*.test.ts", "tests/**/*.test.ts"] },
});
