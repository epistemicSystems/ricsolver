# design-sync notes — @resolver/ui

Repo-specific facts a re-sync needs. Config lives in `config.json`; anything that isn't a `cfg.*` value is here.

## Build and layout

- The DS package is `packages/ui`; the library build is `pnpm --filter @resolver/ui build` (Vite lib mode via `vite.lib.config.ts`, emits `dist/index.js` + `dist/index.d.ts` tree + `dist/style.css`). `packages/ui/vite.config.ts` is the plain config Storybook uses — keep the two separate or Storybook inherits `build.lib`.
- Reference storybook: run from `packages/ui` with a repo-root output path: `npx storybook build -c .storybook -o "$(git rev-parse --show-toplevel)/.design-sync/sb-reference"`. Rebuild it together with `dist/` whenever component or story source changes.
- `--node-modules packages/ui/node_modules` (pnpm keeps `react`/`react-dom` there as devDependencies of the package). Converter deps + Playwright 1.62 live in `.ds-sync/`; Chromium builds are cached under `~/.cache/ms-playwright`.
- Node 25 / pnpm 9.15.9 on the machine that did the first sync (2026-08-25). Toolchain pins: React 18.3, Tailwind 3.4, Vite 7, Storybook 9.1 — deliberately behind the registry (React 19 / Tailwind 4 / Vite 8 / Storybook 10 exist); see the repo README.
- Story titles are `Primitives/<Name>` and `Resolver/<Name>` and equal the export names, so no `titleMap`. `.storybook/preview.ts` has no decorators; no `cfg.provider` is needed (Tooltip self-provides).
- `docs: 0/27 matched` is expected — the package has no per-component docs; `.prompt.md` is synthesized from `.d.ts` + JSDoc.

## Fixes recorded on the first sync

- `[GENERAL]` `[GRID_OVERFLOW] escape` on Dialog, Popover, Tooltip (portal/fixed content) → `cfg.overrides.<Name>: {cardMode: "single", primaryStory: "Open"}`. Targeted rebuild only; grades carry.
- Dialog `Open`: the reference storybook capture clips the dialog at the story's 160px canvas edge; the preview renders the whole dialog. Graded `match` (component judged on its own per the rubric).
- No component loads remote images or fonts, so the `[ASSETS_BLOCKED]` canary and `[FONT_MISSING]` do not apply. The type stack is system fonts by design.
- Found while validating the conventions header: the `.dark { … }` token block was declared inside `@layer base` in `packages/ui/src/styles.css`, and Tailwind 3 drops class selectors declared in a layer unless the class appears in scanned content — so dark-mode tokens never reached `dist/style.css`. Fixed by moving the block outside the layer (same reason the `.rs-diagram` rules live outside it). Styling-only change: grades carried. Keep any future class-keyed token block outside `@layer`.

## Known render warns

- `tokens: 111 defined, 72 referenced (1 missing, below threshold)` — informational on every build.

## Re-sync risks

- `packages/ui/src/stories/fixtures.ts` inlines a copy of `data/families/fixture-tiny/diagram.svg` for the Diagram stories. If the data SVG changes, update the fixture copy too or the story (and the synced preview) drifts from the app.
- The compiled `dist/style.css` only contains utilities used inside the package plus the `safelist` in `packages/ui/tailwind.config.ts`. `conventions.md` enumerates that vocabulary — if the safelist changes, re-validate the header's class table against `ds-bundle/_ds_bundle.css`.
- Grades were image-judged for every story (69/69) on the first sync; nothing was sibling-trusted or capped.
- The three overlay components render the `Open` story as their card; adding a new overlay component needs the same `cardMode: "single"` override.

## Fixture Bench handoff (2026-08-25)

- The handoff's `_ds/` folder was this package's first sync (tokens identical to `src/styles.css`). What it
  added came back into `packages/ui`: `buildDiagramSvg` + `DiagramModel` (from `diagram-render.js` /
  `uploads/diagram.json`), `DiagramThreeView` (from `fx-three-view.js`), `BenchShell`, `NameplateCapture`,
  `SectionHeading`, and the `.rs-bench` / `.rs-viewfinder` / `.rs-three-label` / renderer rules in `styles.css`.
  The `safelist` in `packages/ui/tailwind.config.ts` now equals the conventions table exactly (it used to be
  broader). 31 components; stories `Primitives/SectionHeading`, `Resolver/{BenchShell,DiagramThreeView,NameplateCapture}`,
  plus `Resolver/Diagram` gained `Isometric` and `Flat`.
- `DiagramThreeView` dynamic-imports `three` (a regular dependency of `packages/ui`, external to `dist/index.js`
  via `rollupOptions.external`). The converter bundling `dist/index.js` must resolve `three` and
  `three/addons/*` from `packages/ui/node_modules` — `--node-modules packages/ui/node_modules` already does.
  Expect `_ds_bundle.js` to grow by roughly the size of three. Its cards need WebGL in the capture browser;
  headless Chromium falls back to SwiftShader, so they should render — if a card comes back blank or
  `[GRID_OVERFLOW]`, add `cfg.overrides.DiagramThreeView` like the overlay components.
- `Resolver/BenchShell` stories are fullscreen 1366×1024 compositions (the handoff's `Bench Shell.dc.html`
  states). The reference storybook captures them at the story canvas size; grade the shell, not the crop.

## Re-sync 2026-08-25 (after the Fixture Bench handoff landed)

- Driver verdict on the first run: 26 verified-by-upload, 1 changed (Diagram — its story set grew), 4 added
  (BenchShell, DiagramThreeView, NameplateCapture, SectionHeading), 0 removed; all 21 pending stories graded
  `match` from the sheets. Canary spot-check (the reference storybook was rebuilt): Dialog, DiscriminatorCard,
  ReplacementCode, Input, Label all still match their recorded grades.
- `[STORY_CAP]` BenchShell: 7 stories, default cap 6 drops `Dark`. Pass `--max-stories 7` to the driver (and to
  a scoped `compare.mjs`) so the dark-theme story is captured; verdicts survive either way.
- DiagramThreeView renders real WebGL in the capture browser (headless chromium → SwiftShader): 3/3 image-judged
  `match`, no `[RENDER_BLANK]`, no override needed. Validate flagged no `[GRID_OVERFLOW]` for the fullscreen
  BenchShell stories or the 3D view — the shell is fluid, so grid cards fit.
- `three` is inlined into `_ds_bundle.js` (the header reports `1 inlined externals`; bundle ≈2.3 MB, under the
  12 MB cap) — expected, not a leak: the lib build keeps it external, the converter resolves it from
  `packages/ui/node_modules` and inlines the dynamic import.
- Conventions header re-validated against the fresh build: 31/31 named components exist, 120/120 table classes
  resolve in `_ds_bundle.css`, every domain `-foreground` pair present. The `-foreground` / `md:` / `lg:` fragments
  in the table are prose markers, not class names — a validator that treats them as classes will report three
  false misses.
- Known render warn unchanged: `tokens: 110 defined, 71 referenced (1 missing, below threshold)`.
- **Re-synced 2026-08-25 (evening) after the bench app build:** `BenchShell` panes gained
  `[&>*]:shrink-0` (a scrolling flex column squeezed `Table`/`Diagram` into inner scroll boxes — found on the
  real app, invisible in the story captures), and `.rs-bench input` is scoped to non-checkbox/radio inputs.
  The driver keyed nothing as changed (grades follow story sources, not component sources): the fix arrived as a
  bundle + styling re-ship of all 31 cards. A deliberate `compare.mjs --components BenchShell --spot-check-components
  BenchShell --max-stories 7` confirmed all 7 states still match, with the BOM header now visible in the resolved
  states. Lesson: a component-source-only change never re-grades on its own — spot-check the component by name.
- **Re-synced 2026-08-25 (late) after the Char-Lynn family:** `DecodeStrip` shows `N possible` for holes with more than 8
  legal tokens; `buildDiagramSvg` stamps only the largest box and reads `DiagramModel.stamp`. The driver keyed nothing
  as changed (styling unchanged; `BenchShell`, `Diagram`, `DiagramThreeView` previews churned through the fixture's new
  `stamp`). Spot-checked `DecodeStrip`, `Diagram`, `BenchShell`, `DiagramThreeView` by name (`--max-stories 7`): all still
  match — the fixture's domains are ≤ 3 tokens, so the `N possible` treatment is verified by the bench app, not by a story.
  A `DecodeStrip` story with a large domain would make it story-verifiable next time.

## Sprint 4.4 (2026-08-25): SessionLog added — re-sync pending

- `Resolver/SessionLog` (stories `Default`, `ReadOnly`, `Empty`) is the bench log: one row per session with its
  time to repair-resolved, rows reopen a session. 32 components. Not yet synced to claude.ai/design — rebuild
  `dist/` + the reference storybook and run the driver; expect 1 added, everything else verified-by-upload.

## Sprint 6.2 (2026-08-26): FreeformEvidence + AskTheManual added — re-sync still pending

- `Resolver/FreeformEvidence` (stories `Idle`, `Asking`, `Suggested`, `Uncertain`, `Applied`, `NothingMatched`,
  `Failed`) and `Resolver/AskTheManual` (`Idle`, `Asking`, `Answered`, `NotCovered`, `Failed`) are the two
  model-assisted cards of plan Sprint 6.2. Both follow `NameplateCapture`'s shape: an explicit `phase`, a
  failure state that leaves the deterministic path standing, and copy that says what the card will never do.
- **34 components now, and the queue has three sprints in it.** Nothing has been uploaded since the evening of
  2026-08-25: `SessionLog` (Sprint 4.4), `PacketStatus`'s `unaccounted` branch and `NameplateCapture`'s
  completeness checkbox (Sprint 6.1, now 7 stories), and these two. Rebuild `dist/` **and** the reference
  storybook, then run the driver with `--max-stories 7`; expect 3 added, the rest verified-by-upload.
- Uploading goes to an external service, so it waits for the owner to ask for it.
