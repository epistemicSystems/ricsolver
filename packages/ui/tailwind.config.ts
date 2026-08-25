import type { Config } from "tailwindcss";
import preset from "./tailwind.preset";

/**
 * The compiled stylesheet is consumed by apps that don't run Tailwind themselves and by the
 * claude.ai/design bundle, so it ships a bounded layout vocabulary alongside the component
 * styles. The safelist below IS the allow-list published in README.md ("Styling idiom") and
 * in .design-sync/conventions.md — change the three together.
 */
const STEPS = "0|0\\.5|1|1\\.5|2|3|4|5|6|8|10|12|16";
const DOMAIN = "validated|draft|placeholder|hole|safety";

export default {
  presets: [preset],
  content: ["./src/**/*.{ts,tsx}", "./.storybook/**/*.{ts,tsx}"],
  safelist: [
    // Surfaces
    { pattern: /^bg-(background|card|popover|muted|secondary|accent|primary|destructive)$/ },
    // Text
    { pattern: /^text-(foreground|muted-foreground|card-foreground|primary|primary-foreground|secondary-foreground|destructive)$/ },
    // Borders / rings
    "border",
    { pattern: /^border-(border|input|primary|destructive)$/ },
    "ring-ring",
    { pattern: /^rounded-(sm|md|lg|full)$/ },
    // Domain status: provenance (validated / draft / placeholder), an undetermined position (hole),
    // safety-critical (safety) — each with its -foreground pair.
    { pattern: new RegExp(`^(bg|text)-(${DOMAIN})(-foreground)?$`) },
    "border-hole",
    // Layout
    { pattern: /^(flex|grid|hidden|flex-col|flex-wrap|items-center|justify-between|w-full|min-w-0|overflow-auto)$/ },
    { pattern: /^grid-cols-(1|2|3|4|5|6|12)$/, variants: ["md", "lg"] },
    { pattern: new RegExp(`^(gap|p|px|py|m|space-y)-(${STEPS})$`) },
    { pattern: /^max-w-(xs|sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)$/ },
    // Type
    { pattern: /^text-(xs|sm|base|lg|xl|2xl|4xl)$/ },
    { pattern: /^(font-mono|font-medium|font-semibold|tabular-nums|uppercase|tracking-wide|truncate)$/ },
    // Elevation
    { pattern: /^shadow(-(sm|md))?$/ },
  ],
} satisfies Config;
