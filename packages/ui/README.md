# @resolver/ui

The resolver design system: Tailwind tokens, shadcn-style primitives (Radix + cva), and the
domain components the bench screens are built from (PRD §5, TDD §6). This package is the source of
the **Resolver Design System** on claude.ai/design; the Fixture Bench handoff was designed on it and
the bench shell, nameplate capture, and diagram treatments from that handoff live here.

```tsx
import "@resolver/ui/style.css";
import { BenchShell, DecodeStrip, DiscriminatorCard, Diagram, buildDiagramSvg } from "@resolver/ui";
```

- **Primitives**: Alert, Badge, Button, Card, Dialog, Input, Label, Popover, SectionHeading, Separator, Table,
  Tabs, Tooltip.
- **Resolver**: AppShell, AskTheManual, BenchShell, BomTable, CandidateCounter, CodeInput, DecodeStrip,
  Diagram, DiagramThreeView, DiscriminatorCard, EvidenceTrail, FamilyChip, FreeformEvidence, KitList,
  NameplateCapture, PacketStatus, ProcedureList, ProvenanceBadge, ReplacementCode, SessionLog, SpecList.

Domain components take plain view-model props (see each `*Props` interface) — never core types — so the
app maps a `RepairPacket` onto them and the library has no dependency on `@resolver/core`.

## Tokens

Tokens live in `src/styles.css` as CSS variables (`:root` and `.dark`, HSL channels) and in
`tailwind.preset.ts` as Tailwind colors (`bg-primary`, `text-muted-foreground`, plus the domain set
`validated` / `draft` / `placeholder` / `hole` / `safety`). Dark mode is the class `dark` on any ancestor.
Apps extend the preset and include `src/**` of this package in their Tailwind `content`.

## Styling idiom: Tailwind utilities, token colors only

`dist/style.css` is consumed by apps that don't run Tailwind and by the claude.ai/design bundle, so it ships
a bounded vocabulary: the classes the components use internally plus the allow-list below. There is no JIT
at runtime — stay inside this list. Colors come from the token vocabulary only; raw palette names like
`bg-blue-500` do not exist in this build.

| Family | Classes that exist |
|---|---|
| Surfaces | `bg-background` `bg-card` `bg-popover` `bg-muted` `bg-secondary` `bg-accent` `bg-primary` `bg-destructive` |
| Text | `text-foreground` `text-muted-foreground` `text-card-foreground` `text-primary` `text-primary-foreground` `text-secondary-foreground` `text-destructive` |
| Borders / rings | `border` `border-border` `border-input` `border-primary` `border-destructive` `ring-ring` `rounded-sm` `rounded-md` `rounded-lg` `rounded-full` |
| Domain status | `bg-validated` `bg-draft` `bg-placeholder` (provenance) · `bg-hole` `border-hole` `text-hole-foreground` (an undetermined position) · `bg-safety` `text-safety` (safety-critical) — each also has `-foreground` |
| Layout | `flex` `grid` `hidden` `flex-col` `flex-wrap` `items-center` `justify-between` `grid-cols-1…6,12` (`md:`/`lg:` variants) `gap-1…16` `p-*` `px-*` `py-*` `m-*` `space-y-*` `w-full` `max-w-xs…7xl` `min-w-0` `overflow-auto` |
| Type | `text-xs` `text-sm` `text-base` `text-lg` `text-xl` `text-2xl` `text-4xl` `font-mono` `font-medium` `font-semibold` `tabular-nums` `uppercase` `tracking-wide` `truncate` |
| Elevation | `shadow-sm` `shadow` `shadow-md` |

The `safelist` in `tailwind.config.ts` is this table, and `.design-sync/conventions.md` repeats it as the
header the design tool reads. Change the three together. Conventions the components follow: part numbers
and model codes are `font-mono font-semibold`; section headings are `SectionHeading` (`text-xs font-medium
uppercase tracking-wide text-muted-foreground`); page content sits in `container` with `py-6`.

## Exploded views: one data file, many renderers

- `Diagram` takes an inline SVG string. Contract (TDD §3.4): callouts are `data-item="<itemNo>"`, anchors are
  `id="anchor-<name>"`; the `.rs-diagram` rules in `styles.css` own the look.
- `buildDiagramSvg(model, { mode: "flat" | "isometric", stamp })` renders that SVG from a `DiagramModel`:
  primitives placed along the shaft axis (the plain-data mirror of the `Diagram` schema). Flat is the printed
  parts sheet; isometric projects the axis at 30° so assembly order reads as depth.
- `DiagramThreeView` renders the same model in three.js — explode/collapse, drag to rotate, the part in
  question highlighted, an ordered-dither pass. `three` is loaded on demand so 2D screens never pay for it;
  without WebGL the view says so and the app should show the 2D `Diagram` instead.

## The bench

`BenchShell` is the iPad-landscape frame: diagram or capture on the left, the evidence-driven stack on the
right, each pane scrolling on its own. It adds `.rs-bench`: every button at least 56px tall, inputs 56px and
16px type, table rows padded for a gloved tap. `NameplateCapture` is the entry pane's photo flow — shutter,
then confirm or correct every character before it becomes evidence. The other two model-assisted cards
follow the same shape: `FreeformEvidence` turns a spoken description into one chip per box of the code,
each quoting the technician's own words and applying only on a tap, and `AskTheManual` answers a question
about a resolved unit with the section it came from. All three have an explicit `phase` and a state for
having failed, because the bench has to keep working when the model is not there. The `Resolver/BenchShell` stories show the
entry, resolving, and resolved (piece-part and cartridge-kit) states composed from the catalog.

```
pnpm --filter @resolver/ui build       # dist/index.js + dist/index.d.ts + dist/style.css
pnpm --filter @resolver/ui storybook   # catalog at http://localhost:6006
pnpm test                              # from the repo root (Vitest projects)
```
