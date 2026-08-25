import type { Config } from "tailwindcss";
import preset from "../../packages/ui/tailwind.preset";

// Preflight, tokens, and the component utilities come from @resolver/ui/style.css;
// this build only adds the utilities the app's own layout glue uses.
export default {
  presets: [preset],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  corePlugins: { preflight: false },
} satisfies Config;
