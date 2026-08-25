<!-- Extracted verbatim from docs/design/RicSolver-claude-design-handoff-v2.zip (design_handoff_bench_app/README.md), the Claude Design handoff that specified the bench. The zip itself is not committed; this README is the spec. Implemented in apps/web on 2026-08-25. -->

# Handoff: Bench Shell integration into `apps/web`

## Overview

This handoff wires the **bench experience** into the RicSolver web app. The previous handoff
(Fixture Bench) has already been implemented at the component level: `packages/ui` ships
`BenchShell`, `NameplateCapture`, `Diagram`, `DiagramThreeView`, `buildDiagramSvg`, the `.rs-bench` /
`.rs-diagram` / `.rs-three-label` / `.rs-viewfinder` styles, and Storybook stories for every state.

What has **not** been implemented is the app itself: `apps/web`'s three screens (`Entry.tsx`,
`Resolving.tsx`, `Resolved.tsx`) still render the older desktop `AppShell` layout, use the static
`data/families/fixture-tiny/diagram.svg`, have no nameplate-capture flow, no 2D/3D diagram toggle,
and keep mark-failed inside the resolved packet page only.

The task: rebuild the three screens as **one persistent two-pane bench session** on `BenchShell`,
driven by the real `@resolver/core` resolver and the session store, matching the behavior of the
`Bench Shell.dc.html` prototype in this bundle.

## About the Design Files

The files in this bundle are **design references created in HTML** — working prototypes showing
intended look and behavior, not production code to copy directly. Recreate them in the existing
environment: **Vite + React + TypeScript + react-router + zustand**, composing from `@resolver/ui`
and `@resolver/core`. Where the prototype fakes the resolver with a toy parser, use the real one —
the prototype's parsing/BOM logic is illustrative only; `packages/core` is the source of truth.

- `Bench Shell.dc.html` — the full prototype: entry, resolving, resolved (piece-part and
  cartridge-kit), nameplate capture, 2D/3D toggle, mark-failed, export, dark mode. Its logic class
  (bottom `<script>`) documents every interaction precisely.
- `Diagram Treatments.dc.html` — the three diagram treatments explored (flat dithered / isometric /
  three.js) with rationale. Isometric is the shipped default; the three.js view is the toggle.
- `diagram-render.js` — reference 2D renderer. Already ported to the repo as
  `packages/ui/src/lib/diagram-svg.ts` (`buildDiagramSvg`); included for comparison only.
- `fx-three-view.js` — reference 3D renderer (vanilla web component). Already ported as
  `packages/ui/src/components/DiagramThreeView.tsx`; included for the exact camera/easing constants.
- `diagram.json` — the `DiagramModel` data file for `fixture-tiny`. **This one ships**: it belongs at
  `data/families/fixture-tiny/diagram.json` (see Data below).

## Fidelity

**High-fidelity.** Colors, spacing, and type all come from the design-system tokens already in
`packages/ui/src/styles.css` — no new tokens are needed. Match the layouts and interaction details
below exactly; components should be used as published, not restyled.

## Screens / Views

All three states live inside one `BenchShell` frame (iPad landscape, designed at 1366×1024).
The frame never remounts between states — only pane contents swap.

### Shell frame (all states)

- `BenchShell` with `title="Resolver"`, `subtitle="Fixture bench"`.
- Two panes: **left 58fr / right 42fr**, `gap: 16px`, pane height `calc(100vh − 110px)`, each pane
  scrolls independently (`overflow: auto`, `min-width: 0`).
- `.rs-bench` density (already in the component): buttons ≥ 56px tall, inputs 56px / 16px type,
  table cells 10px vertical padding. Everything is sized for a gloved tap.
- `data-screen-label` on each pane: left `"Diagram pane"`, right `"Entry" | "Resolving" | "Resolved"`.

### State 1 — Entry (no evidence yet)

**Left pane**, two stacked cards:

1. **Nameplate capture** — `NameplateCapture` component, phases `idle` → `confirm`.
   - Idle: viewfinder placeholder (`.rs-viewfinder`, min-height 300px, caption
     `camera viewfinder — aim at the nameplate`), full-width lg button **"Photograph the nameplate"**,
     helper: *"The photo is read for the nameplate text only. You confirm every character before it
     is used."*
   - Confirm: mono `Input` pre-filled with the OCR read (prototype uses `FX 45 ?/10-N`), mono caption
     `OCR confidence 0.82 — unreadable characters stay as ?; the resolver asks about them.`, then
     **"Use this code"** (flex 2) + **"Retake"** (outline, flex 1).
   - "Use this code" appends `Evidence{kind:"codeText", source:"ocr", confidence:0.82}` and starts
     the session. Real OCR is a later sprint (execution plan 6.1) — for now the confirm phase can be
     entered with a stub read; the confirmation UI is the contract.
2. **"No readable code — start from the family"** — `FamilyChip` grid (`grid-cols-2 gap-2`), the four
   fixture families. Picking the loaded family (`fixture-tiny`) starts a session with
   `Evidence{kind:"family"}`. Picking any other shows a mono destructive note:
   *"Only Fixture FX /10 is loaded on this bench — other families sync from the library."*
   Helper below the grid: *"Picking a family is evidence: it opens the full variant set and the
   resolver asks it down. Nothing is identified from photos of the housing."*

**Right pane:**

- **Decode card** (appears as soon as the code field has text): section heading "Decode" + live
  `DecodeStrip size="lg"` fed from parsing the in-progress text — the strip decodes *as you type*,
  before submit. Right of the heading, mono count label (see Resolving).
- **Code card**: `CodeInput` with `label="Model code — type or paste from the nameplate"`,
  `placeholder="FX 20 C1/10L-VM"`, `submit-label="Decode"`, examples from `grammar.examples`.
  Helper: *"Use `?` for characters you cannot read. The strip above decodes as you type; unknown
  positions become questions — never guesses."*

### State 2 — Resolving

**Left pane:** toolbar row + diagram.

- Toolbar: right-aligned outline button toggling **"3D view"** ↔ **"2D diagram"** (150×56px).
- 2D: `Diagram` component with `svg={buildDiagramSvg(model, { mode: "isometric", stamp: "FX" })}`,
  `activeItems` / `undeterminedItems` from whether each item's governing position is determined,
  `anchor` set to the current discriminator's `diagramAnchor`, `height ≈ calc(100vh − 320px)`.
  Caption: *"Callouts are tappable — tap to see the part number and its source. Tap again to clear."*
- 3D: `DiagramThreeView` over the same `DiagramModel`, `exploded`, `highlight` = the item tied to the
  question's target position, `anchor` = the question's anchor, label `"<Position label> — in question"`.
  Caption: *"Instructional view — one-finger drag to rotate; the part in question is highlighted and
  the assembly explodes along the shaft axis. Callout taps and failed-part marking live in the 2D view."*

**Right pane**, top to bottom:

1. Decode card (as in entry, now read-only-per-segment: undetermined segments open their domain via
   `onPick`, which appends `codeFragment` evidence). Count label: `"N variants match"` or
   `"1 variant — fully determined"`.
2. `CandidateCounter` (`count`, `status`, `requiredOpen`).
3. When repair-ready but not yet accepted: `PacketStatus status="resolved"` + full-width lg
   **"Open packet"** button.
4. Section heading **"Next question"** (or **"Narrow further — optional"** once repair-ready) +
   `DiscriminatorCard` (question, howTo, answers, targets, safetyCritical, `onLocate` re-triggers the
   diagram anchor zoom).
5. Section heading **"Evidence"** + `EvidenceTrail` with retraction.

### State 3 — Resolved

**Left pane:** toolbar gains the **mark bar** (piece-part only) on the left: button toggling
**"Mark failed parts"** ↔ **"Done marking"** (outline ↔ filled), next to it a mono status
(`"N parts marked failed"` / `"tap callouts or BOM rows to mark"`). Diagram as before;
`failedItems` render failed callouts; in mark mode a callout tap toggles failed instead of selecting.

**Right pane**, top to bottom:

1. `PacketStatus status="resolved"` with grammar revision.
2. **Specification** — `SpecList` (one row per grammar position).
3. Piece-part paradigm: **Bill of materials** — `BomTable` with `selectedItem`, `failedItems`,
   `markFailedMode`, row click ↔ diagram callout selection kept in sync both ways; then **Kits** —
   `KitList`. Cartridge-kit paradigm instead: **Order these kits** — `KitList lead` first.
4. **Procedures** — `ProcedureList`.
5. **Replacement code** — `ReplacementCode` with copy.
6. **Export** card — full-width lg button, label `"Export packet"` or
   `"Export failed-parts list (N)"` when parts are marked. After export, mono confirmation line:
   `packet_FX-20-C1-10L-VM.json → bench export folder` (filename = replacement code with
   `[ /]` → `-`; `failed-parts_` prefix when exporting marked parts). Keep the existing JSON blob
   download from `Resolved.tsx`.
7. Ghost full-width **"New session"**.

## Interactions & Behavior

- **One session, three states.** State is derived, not routed-to-blindly: `entry` when no evidence,
  `resolved` when the packet is repair-ready AND (accepted via "Open packet" OR candidate count is 1),
  else `resolving`. Keep the existing routes but render all of them inside the same `BenchShell` so
  the frame persists. Retracting evidence can move the session backwards — that must work.
- **Selection sync:** tapping a diagram callout selects/deselects that item; the matching BOM row
  highlights; tapping the row does the reverse. Selecting also drives the 3D highlight + label
  (`"<itemNo> · <part label> — selected"`).
- **Anchor zoom (2D):** `Diagram`'s `anchor` prop eases the viewport to `#anchor-<name>`;
  `DiscriminatorCard.onLocate` re-triggers it (prototype clears the anchor for 60ms, then restores).
- **3D easing (constants from `fx-three-view.js`):** explode factor `f += (target − f) × 0.07` per
  frame; camera target `lerp` 0.06 toward the anchored part (zoom 1.7 anchored, 1.0 free); orthographic
  camera from (4.2, 3, 5.2); rotate-only OrbitControls (no pan/zoom); Explode/Collapse button bottom-left
  (56px min-height); `drag to rotate` hint bottom-right; Bayer-dither post-pass, 3 luma levels;
  `prefers-reduced-motion` hides the SVG animations (`.rs-anim`) — respect it in 3D too (no autorotate).
- **Mark-failed:** only in resolved piece-part state; toggling marks via callout or BOM checkbox;
  failed items persist in the session store (`failedItems` already exists) and switch the export button.
- **Dark mode:** `dark` class on `<html>`; every token swaps; no other changes.
- **Loading/error:** if `diagram.json` is missing for a family, fall back to the family's static
  `diagram.svg` (current behavior); the 3D toggle only renders when a `DiagramModel` exists.

## State Management

Extends the existing zustand session store — evidence log (append-only with retraction),
`failedItems`, `resolvedAt`, `acceptPartial` are already there. New state:

- `viewMode: "2d" | "3d"` (per session, default 2d — component-local is fine)
- `markMode: boolean`, `selectedItem: string | null` (component-local, as `Resolved.tsx` does today)
- Nameplate capture phase `"idle" | "confirm"` + editable OCR text (component-local)
- `accepted: boolean` — "Open packet" pressed (store, since it defines the resolved state)
- `exported: boolean` for the confirmation line (component-local)

## Data

`diagram.json` in this bundle → `data/families/fixture-tiny/diagram.json`. It is the single
`DiagramModel` both renderers consume: `{ familyId, axis, provenance, parts[] }`, each part
`{ id, label, primitive: {shape: cylinder|plate|spline|ring|box, dims}, x, ex (exploded x), itemNo?,
anchor?, safety?, attachedTo?, offset?, callout? {dx, dy} }`. Positions are in axis units; `itemNo`
joins to BOM lines; `anchor` names `#anchor-<name>` targets. Add a Zod schema in `packages/schemas`
and include it in `pnpm validate` (parts referencing `attachedTo` must exist; `itemNo`s should match
BOM item numbers). `buildDiagramSvg` replaces the hand-drawn `diagram.svg` for families that have a
model; keep `diagram.svg` as the fallback.

## Design Tokens

All from `packages/ui/src/styles.css` (`:root` / `.dark`) — no additions. The ones this design leans
on: `--primary 220 60% 24%` (selection accent), `--safety 0 72% 45%` (rotation arc, safety-critical
only), `--hole 36 100% 48%` (undetermined), `--validated / --draft / --placeholder` (provenance),
`--muted` + dither patterns for part fills. Rule from the treatments exploration: the diagram is
monochrome; **one accent** for the selected part; safety color reserved for safety-critical anchors.

## Assets

No images. The exploded view is generated (`buildDiagramSvg`) or rendered (three.js) from
`diagram.json`. three.js is a new dependency for `apps/web`'s bundle only if `DiagramThreeView`
isn't already exporting it from `packages/ui` — check its import path before adding.

## Screenshots

Reference captures of the prototype in `screenshots/` (browser viewport narrower than the 1366×1024
design target, so panes scroll; treat the prototype and Storybook as the layout truth):
01 entry · 02 nameplate confirm · 03 resolving (rotation question) · 04 repair-ready ·
05 resolved piece-part · 06 mark-failed · 07/08 three.js view assembled/exploded ·
09–11 packet right-pane sections (decode + spec, BOM + kits, procedures + replacement code + export).

## Files

- `Bench Shell.dc.html` — full bench prototype (all three states, both paradigms; open in a browser)
- `Diagram Treatments.dc.html` — diagram treatment exploration (flat / isometric / three.js)
- `diagram-render.js` — reference 2D renderer (already ported: `packages/ui/src/lib/diagram-svg.ts`)
- `fx-three-view.js` — reference 3D renderer (already ported: `DiagramThreeView.tsx`)
- `diagram.json` — DiagramModel for fixture-tiny → `data/families/fixture-tiny/diagram.json`

Note: the two `.dc.html` prototypes load renderer scripts and a design-system bundle by relative
path, so they render fully only from the original design project; the markup, styles, and the logic
class remain readable as the specification either way. Storybook (`pnpm storybook`,
`Resolver/BenchShell`) shows the same states live against the real components.
