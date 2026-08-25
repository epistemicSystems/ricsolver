import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import dts from "vite-plugin-dts";

export default defineConfig({
  plugins: [
    react(),
    dts({
      tsconfigPath: "./tsconfig.json",
      include: ["src"],
      exclude: ["src/**/*.stories.tsx", "src/**/*.test.tsx", "src/stories/**"],
      outDir: "dist",
    }),
  ],
  build: {
    lib: { entry: "src/index.ts", formats: ["es"], fileName: "index", cssFileName: "style" },
    cssCodeSplit: false,
    sourcemap: true,
    // three stays external and is only reached through DiagramThreeView's dynamic import, so the
    // consumer's bundler loads it on demand and dedupes it with its own copy.
    rollupOptions: { external: ["react", "react-dom", "react/jsx-runtime", "react-dom/client", "three", /^three\//] },
  },
});
