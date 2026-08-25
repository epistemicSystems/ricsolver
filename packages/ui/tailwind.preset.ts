import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/**
 * The resolver design tokens as a Tailwind preset. Every color is a CSS variable
 * defined in src/styles.css, so themes swap without rebuilding the utilities.
 *
 * Beyond the shadcn set, the domain tokens encode the vocabulary the PRD fixes:
 *   validated / draft / placeholder  provenance status (TDD §3.1 UI rule)
 *   hole                             an undetermined position in the decode strip
 *   safety                           safety-critical positions and rotation cues
 */
const preset = {
  darkMode: ["class"],
  content: [],
  theme: {
    container: { center: true, padding: "1.5rem", screens: { "2xl": "1440px" } },
    extend: {
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "Liberation Mono", "monospace"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        validated: { DEFAULT: "hsl(var(--validated))", foreground: "hsl(var(--validated-foreground))" },
        draft: { DEFAULT: "hsl(var(--draft))", foreground: "hsl(var(--draft-foreground))" },
        placeholder: { DEFAULT: "hsl(var(--placeholder))", foreground: "hsl(var(--placeholder-foreground))" },
        hole: { DEFAULT: "hsl(var(--hole))", foreground: "hsl(var(--hole-foreground))" },
        safety: { DEFAULT: "hsl(var(--safety))", foreground: "hsl(var(--safety-foreground))" },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [animate],
} satisfies Partial<Config>;

export default preset;
