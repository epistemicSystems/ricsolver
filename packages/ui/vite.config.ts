import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Plain app-style config: what Storybook picks up. The library build lives in vite.lib.config.ts
// so Storybook never inherits `build.lib`.
export default defineConfig({
  plugins: [react()],
});
