# Extraction hints — Char-Lynn 2000 series, design 005

Authoring conventions for the model-assisted pipeline (naming only — every value still
comes from the documents; see packages/pipeline/src/prompts.ts for why hints must never
carry data).

## Grammar

- Two positions, in nameplate order: `product` (the XXX-XXXX catalogue product number;
  `separatorBefore: ""`) and `design` (the trailing 3-digit design code;
  `separatorBefore: "-"`). This directory is design 005, so the `design` position carries
  only this revision's code.
- Product-token attr names and value spellings:
  - `mounting`: `flange` | `wheel` | `bearingless`
  - `shaft`: `1in-straight` | `1in-straight-crosshole` | `1in-sae6b-splined` |
    `1-1/4in-straight` | `1-1/4in-14t-splined` | `1-1/4in-tapered` | `none` (bearingless)
  - `ports`: `staggered` | `180`
  - `displacementCode` (the column-header code), `displacementIn3` (bracketed in³/rev),
    `displacementCc` (from the catalogue's cm³ displacement table) — all JSON numbers.
- Design-token attr: `designCode` (JSON number).
- Neither position is `optional` or `safetyCritical`; `matching: "longest"`;
  `normalize: { "uppercase": true, "collapseWhitespace": true }`.

## BOM and kits

- Transcribe the design-005 column only; a `-` / DNA cell means the item is omitted here.
- `itemNo` exactly as printed, including letter-suffixed variants.
- `notes` carries the footnote text the table attaches to the row, verbatim.
- `kitId` convention: kebab-case `seal-kit`, `seal-kit-<variant>`.
