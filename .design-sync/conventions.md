# Building with @resolver/ui

The design system for a hydraulic-repair bench tool: a model code goes in, a verified repair packet comes out. Components are React, styled with Tailwind utilities over CSS-variable tokens. Bench-dense, high-contrast, monospace for anything a technician reads off a nameplate or orders by number.

## Setup

- No provider or theme wrapper is required. Import the stylesheet once and render components directly. `Tooltip` brings its own provider.
- Dark mode: add the class `dark` to any ancestor (usually `<html>`); every token swaps.
- Nothing needs a font file: the type stack is the system sans (`font-sans`) and system mono (`font-mono`).

## Styling idiom: Tailwind utilities, token colors only

Style your own layout with Tailwind classes. Colors must come from the token vocabulary — never raw palette names like `bg-blue-500`, they do not exist in this build. Only the classes below (and the ones components use internally) are shipped; there is no JIT at runtime, so stay inside this list.

| Family | Classes that exist |
|---|---|
| Surfaces | `bg-background` `bg-card` `bg-popover` `bg-muted` `bg-secondary` `bg-accent` `bg-primary` `bg-destructive` |
| Text | `text-foreground` `text-muted-foreground` `text-card-foreground` `text-primary` `text-primary-foreground` `text-secondary-foreground` `text-destructive` |
| Borders / rings | `border` `border-border` `border-input` `border-primary` `border-destructive` `ring-ring` `rounded-sm` `rounded-md` `rounded-lg` `rounded-full` |
| Domain status | `bg-validated` `bg-draft` `bg-placeholder` (provenance) · `bg-hole` `border-hole` `text-hole-foreground` (an undetermined position) · `bg-safety` `text-safety` (safety-critical) — each also has `-foreground` |
| Layout | `flex` `grid` `hidden` `flex-col` `flex-wrap` `items-center` `justify-between` `grid-cols-1…6,12` (`md:`/`lg:` variants) `gap-1…16` `p-*` `px-*` `py-*` `m-*` `space-y-*` `w-full` `max-w-xs…7xl` `min-w-0` `overflow-auto` |
| Type | `text-xs` `text-sm` `text-base` `text-lg` `text-xl` `text-2xl` `text-4xl` `font-mono` `font-medium` `font-semibold` `tabular-nums` `uppercase` `tracking-wide` `truncate` |
| Elevation | `shadow-sm` `shadow` `shadow-md` |

Conventions the components themselves follow: part numbers and model codes are `font-mono font-semibold`; section headings are `SectionHeading` (`text-xs font-medium uppercase tracking-wide text-muted-foreground`); page content sits in `container` with `py-6`.

## Where the truth lives

- `styles.css` imports `_ds_bundle.css`, which holds every token as a CSS variable on `:root` and `.dark` (e.g. `--primary`, `--hole`, `--validated`), the compiled utilities, and the `.rs-diagram` rules that style exploded-view SVGs.
- Each component ships `components/<group>/<Name>/<Name>.d.ts` (the `<Name>Props` contract) and `<Name>.prompt.md` (usage). Groups: `primitives` (Alert, Badge, Button, Card, Dialog, Input, Label, Popover, SectionHeading, Separator, Table, Tabs, Tooltip) and `resolver` (AppShell, BenchShell, BomTable, CandidateCounter, CodeInput, DecodeStrip, Diagram, DiagramThreeView, DiscriminatorCard, EvidenceTrail, FamilyChip, KitList, NameplateCapture, PacketStatus, ProcedureList, ProvenanceBadge, ReplacementCode, SessionLog, SpecList).
- Resolver components take plain data props (strings, numbers, small shapes declared in their `.d.ts`), never framework objects. `Diagram` takes an inline SVG string whose callouts carry `data-item="<itemNo>"` and whose anchors carry `id="anchor-<name>"`.
- Exploded views are one data file, many renderers: `buildDiagramSvg(model, { mode: "flat" | "isometric", stamp })` renders the SVG `Diagram` takes from a `DiagramModel` (primitives along the shaft axis), and `DiagramThreeView` renders the same model in three.js. `BenchShell` is the iPad-landscape two-pane frame (diagram or `NameplateCapture` left, the evidence stack right) with `.rs-bench` density: 56px controls, 16px inputs. Section headings are `SectionHeading`.

## An idiomatic screen

```tsx
<AppShell title="Fixture FX /10" subtitle="resolving" nav="← New session"
  actions={<Button variant="outline">Accept partial packet</Button>}>
  <div className="grid gap-6 lg:grid-cols-2">
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Decode</CardTitle></CardHeader>
        <CardContent>
          <DecodeStrip size="lg" segments={[
            { id: "size", label: "Size (cc)", value: "45", meaning: "45 cc/rev" },
            { id: "rot", label: "Rotation", value: null, safetyCritical: true, required: true,
              domain: [{ value: "R", meaning: "Clockwise" }, { value: "L", meaning: "Counter-clockwise" }] },
          ]} />
        </CardContent>
      </Card>
      <CandidateCounter count={6} status="partial" requiredOpen={["Rotation"]} />
      <DiscriminatorCard safetyCritical question="Which way does the shaft turn?"
        howTo="Look at the rotation arrow cast into the housing." answers={["Clockwise", "Counter-clockwise"]} />
    </div>
    <Diagram svg={explodedViewSvg} activeItems={["1", "7"]} undeterminedItems={["12"]} anchor="anchor-shaft" height={480} />
  </div>
</AppShell>
```
