import type { Config } from "tailwindcss";
import preset from "./tailwind.preset";

const TOKEN_COLORS =
  "background|foreground|card|card-foreground|popover|popover-foreground|primary|primary-foreground|secondary|secondary-foreground|muted|muted-foreground|accent|accent-foreground|destructive|destructive-foreground|border|input|ring|validated|validated-foreground|draft|draft-foreground|placeholder|placeholder-foreground|hole|hole-foreground|safety|safety-foreground";

export default {
  presets: [preset],
  content: ["./src/**/*.{ts,tsx}", "./.storybook/**/*.{ts,tsx}"],
  // The compiled stylesheet is consumed by apps that don't run Tailwind themselves (and by the
  // claude.ai/design bundle), so ship a bounded layout vocabulary alongside the component styles.
  safelist: [
    { pattern: /^(flex|grid|block|inline-flex|inline-block|hidden|contents)$/ },
    { pattern: /^(flex-(row|col|wrap|1|none|auto)|items-(start|center|end|stretch|baseline)|justify-(start|center|end|between|around)|self-(start|center|end|stretch)|shrink-0|grow)$/ },
    { pattern: /^grid-cols-(1|2|3|4|5|6|12)$/, variants: ["md", "lg"] },
    { pattern: /^col-span-(1|2|3|4|6|12)$/ },
    { pattern: /^(gap|gap-x|gap-y|p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|space-x|space-y)-(0|0\.5|1|1\.5|2|3|4|5|6|8|10|12|16)$/ },
    { pattern: /^(w|h|min-w|min-h|max-w|max-h)-(full|screen|fit|auto|px|0|4|6|8|10|12|16|20|24|32|40|48|64|80|96|xs|sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)$/ },
    { pattern: /^text-(xs|sm|base|lg|xl|2xl|3xl|4xl|left|center|right)$/ },
    { pattern: /^font-(sans|mono|normal|medium|semibold|bold)$/ },
    { pattern: /^(leading|tracking)-(tight|snug|normal|relaxed|wide)$/ },
    { pattern: new RegExp(`^(bg|text|border|ring)-(${TOKEN_COLORS})$`), variants: ["hover"] },
    { pattern: /^rounded(-(sm|md|lg|xl|full|none))?$/ },
    { pattern: /^border(-(t|b|l|r|2|0))?$/ },
    { pattern: /^shadow(-(sm|md|lg|none))?$/ },
    { pattern: /^(overflow|overflow-x|overflow-y)-(auto|hidden|scroll|visible)$/ },
    { pattern: /^(truncate|whitespace-nowrap|break-words|uppercase|capitalize|tabular-nums|sr-only|cursor-pointer|select-none|divide-y|divide-x|underline|line-through)$/ },
    { pattern: /^(sticky|relative|absolute|fixed|inset-0|top-0|bottom-0|left-0|right-0|z-10|z-50)$/ },
    { pattern: /^opacity-(50|60|70|80|100)$/ },
  ],
} satisfies Config;
