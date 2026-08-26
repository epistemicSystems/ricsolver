# Diagrams — the exploded-view contract (Spike 4.1, as built)

The exploded view is the primary navigation surface (PRD §5). This is the repeatable recipe for giving a
family one: what the data is, what the renderers do with it, and what the UI relies on.

## One data file, two renderers

A family's exploded view is `data/families/<id>/diagram.json` — a `Diagram` (`packages/schemas`): an
axial assembly described as primitives placed along one axis.

```jsonc
{
  "familyId": "fixture-tiny", "axis": "x", "provenance": { ... },
  "parts": [
    { "id": "shaft", "label": "Drive shaft", "primitive": { "shape": "cylinder", "r": 0.11, "len": 0.9 },
      "x": -1.15, "ex": -1.9, "anchor": "shaft" },
    { "id": "rotation-arc", "label": "Rotation", "primitive": { "shape": "ring", "r": 0.2, "tube": 0.02 },
      "x": -1.49, "ex": -2.24, "safety": true, "attachedTo": "shaft", "offset": [-0.34, 0, 0] },
    { "id": "valve-plate", "itemNo": "12", "label": "Valve plate", "primitive": { "shape": "plate", "r": 0.34, "len": 0.07 },
      "x": 0.82, "ex": 1.34, "callout": { "dx": 0.1, "dy": 0.8 } }
  ]
}
```

| Field | Meaning |
|---|---|
| `primitive` | `cylinder` / `plate` / `spline` (`r`, `len`), `ring` (`r`, `tube`), `box` (`w`, `h`, `d`). Unitless; the axis is ~2 long |
| `x`, `ex` | assembled and exploded positions along the axis; renderers ease between them |
| `itemNo` | joins the part to `bom.json` lines (several parts may share one: both bearings are item 20). Omit for non-BOM geometry |
| `anchor` | a discriminator target: rendered as `id="anchor-<name>"` and matched against `discriminators[].diagramAnchor` |
| `safety` | drawn with the safety token — the rotation arc, nothing else |
| `attachedTo` + `offset` | parts that ride on another (ports on an end cap, the arc on the shaft) |
| `callout` | where the bubble sits, relative to the part |

Renderers, both in `@resolver/ui`:

- `buildDiagramSvg(model, { mode: "isometric" | "flat", stamp })` — the 2D view the app ships. Isometric projects
  the axis at 30° so assembly order reads as depth; flat is the printed-parts-sheet elevation. Halftone fills, one
  accent for the selected part, safety color only on safety anchors. Output honours the SVG contract below.
- `DiagramThreeView` — the same model in three.js (explode/collapse, drag to rotate, dither pass). Behind
  `VITE_THREE_VIEW=1` in the app until per-family modelling is proven.

`diagram.svg` (hand-drawn) remains the fallback for a family without a model.

## The SVG contract the UI relies on

Whatever produces the SVG, `Diagram` needs only this (TDD §3.4):

- every callout is `<g id="item-<itemNo>" data-item="<itemNo>">`; the component writes `data-state`
  (`applicable` / `undetermined` / `failed` / `inactive`) and `data-selected` on it, and `.rs-diagram` rules in the
  stylesheet own the look;
- every discriminator anchor is `<g id="anchor-<name>" class="rs-anchor">`; the component zooms to it and marks it
  `data-anchor-active`;
- visual classes are the `rs-*` vocabulary in `packages/ui/src/styles.css` (`rs-part`, `rs-housing`, `rs-seal`,
  `rs-port`, `rs-callout`, `rs-leader`, `rs-rotation`, `rs-dither`, `rs-anim`…). No inline styles, no colors.

## Two things the model can express and the renderer will not honour

`checkDiagram` validates a diagram against the *model*; the bench zooms to `#anchor-<name>` in the
*rendered* SVG, and the two can disagree. `apps/web/src/diagram-anchors.test.tsx` is the guard.

- **An anchor on a part that rides on another anchored part is folded away.** `buildDiagramSvg`
  groups a part with everything `attachedTo` it, "so `#anchor-<name>` highlights the whole thing" —
  and a rider's own `anchor` never reaches the output. Put the anchor on the parent and point the
  discriminator there (`fixture-tiny` does this: the rotation arc rides on the shaft, and the
  rotation question names `anchor-shaft`), or detach the part so it stands alone.
- **Callout bubbles are placed where you put them, and will overlap.** A part with no `callout`
  takes the default `{dx: 0, dy: -0.7}`, so a run of closely-spaced parts stacks its bubbles on one
  spot and the ones underneath become untappable. Give every `itemNo` part an explicit offset; the
  test fails under 36 px of separation.

The viewbox is fixed at 800×560 with `AXIS_SCALE = 170`, so the model's **exploded** span must stay
under about 4.4 axis units or the ends are clipped. Callout bubbles clamp to the viewbox; parts do not.

## Recipe for a new family

1. From the service literature's exploded view, list the parts along the shaft axis with a primitive, an assembled
   `x`, an exploded `ex`, and the BOM `itemNo` where one exists. Record the drawing's document id and page in
   `provenance`.
2. Name the anchors the family's discriminators need (`shaft`, `seal`…) and point `diagramAnchor` at `anchor-<name>`.
3. `pnpm validate` — `checkDiagram` rejects callouts that aren't BOM items and discriminator anchors with no part.
4. Look at it: `pnpm storybook` → `Resolver/Diagram` (`Isometric` / `Flat`) renders `diagramModel` from
   `packages/ui/src/stories/fixtures.ts`; the app picks the model up automatically.
5. Variants with different exploded views (TDD §11.2) are not modelled yet: one model per family directory.
