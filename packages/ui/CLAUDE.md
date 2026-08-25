# packages/ui — @resolver/ui

The design system: Tailwind tokens, shadcn-style primitives (Radix + cva), and the resolver's domain
components. It is also the source of the **Resolver Design System** project on claude.ai/design, so
fidelity here is fidelity in every design that tool produces.

## Commands

```
pnpm --filter @resolver/ui build            # dist/index.js + dist/index.d.ts + dist/style.css (vite.lib.config.ts)
pnpm --filter @resolver/ui storybook        # catalog on :6006 (vite.config.ts)
pnpm test                                   # from the repo root only; this package's *.test.tsx run under the "ui" project
```

## Rules

- `vite.lib.config.ts` = library build, `vite.config.ts` = Storybook. Keep them separate or Storybook inherits `build.lib`.
- Tokens are HSL channels in `src/styles.css` (`:root` / `.dark`) mirrored as colors in `tailwind.preset.ts`. Class-keyed blocks (`.dark`, `.rs-diagram`, `.rs-bench`, `.rs-viewfinder`, `.rs-three-label`) live **outside `@layer`**.
- The `safelist` in `tailwind.config.ts`, the allow-list table in `README.md`, and `.design-sync/conventions.md` are one contract — change all three together.
- Domain components take plain view-model props (`*Props` interfaces), never `@resolver/core` or schema types.
- `Diagram` takes an SVG string: callouts are `data-item="<itemNo>"`, anchors `id="anchor-<name>"`; `buildDiagramSvg` renders that SVG from a `DiagramModel` (see `docs/diagrams.md`). `DiagramThreeView` loads `three` through a dynamic import kept external in the lib build.
- Stories are titled `Primitives/<Name>` and `Resolver/<Name>` and match export names; every state a design needs is a story.
- Overlay components (Dialog, Popover, Tooltip) carry `cardMode: "single"` in `.design-sync/config.json`; a new overlay needs the same override.

## design-sync (claude.ai/design)

Pinned project and driver command live in `.design-sync/config.json` and `.design-sync/NOTES.md` — read NOTES first. Essentials:

- Rebuild `dist/` **and** the reference Storybook together whenever `src/` changes:
  `npx storybook build -c .storybook -o "$(git rev-parse --show-toplevel)/.design-sync/sb-reference"` (run from this directory).
- Driver: `node .ds-sync/resync.mjs --config .design-sync/config.json --node-modules packages/ui/node_modules --entry packages/ui/dist/index.js --out ./ds-bundle --remote .design-sync/.cache/remote-sync.json --max-stories 7` (BenchShell has 7 stories).
- Grades follow *story* sources. A component-source-only change re-ships through the bundle without re-grading — spot-check it by name (`compare.mjs --components <Name> --spot-check-components <Name>`) before uploading.
- Upload order is fixed: sentinel → content → deletes → sentinel → `_ds_sync.json` last.
