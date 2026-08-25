# @resolver/ui

The resolver design system: Tailwind tokens, shadcn-style primitives (Radix + cva), and the
domain components the three screens are built from (PRD §5, TDD §6).

```tsx
import "@resolver/ui/style.css";
import { AppShell, DecodeStrip, DiscriminatorCard, Diagram } from "@resolver/ui";
```

- **Primitives**: Alert, Badge, Button, Card, Dialog, Input, Label, Popover, Separator, Table, Tabs, Tooltip.
- **Resolver**: AppShell, BomTable, CandidateCounter, CodeInput, DecodeStrip, Diagram, DiscriminatorCard,
  EvidenceTrail, FamilyChip, KitList, PacketStatus, ProcedureList, ProvenanceBadge, ReplacementCode, SpecList.

Domain components take plain view-model props (see each `*Props` interface) — never core types — so the
app maps a `RepairPacket` onto them and the library has no dependency on `@resolver/core`.

Tokens live in `src/styles.css` as CSS variables and in `tailwind.preset.ts` as Tailwind colors
(`bg-primary`, `text-muted-foreground`, plus the domain set `validated` / `draft` / `placeholder` /
`hole` / `safety`). Apps extend the preset and include `src/**` of this package in their Tailwind `content`.

```
pnpm --filter @resolver/ui build       # dist/index.js + dist/index.d.ts + dist/style.css
pnpm --filter @resolver/ui storybook   # catalog at http://localhost:6006
```
