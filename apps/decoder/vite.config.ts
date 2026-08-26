import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// DECODER_BASE lets the Pages workflow serve from /<repo>/ (e.g. "/ricsolver/").
export default defineConfig({
  base: process.env.DECODER_BASE ?? "/",
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
});
