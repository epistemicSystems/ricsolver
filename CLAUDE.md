# resolver

Model code in, verified repair packet out. A hydraulic component's nameplate code is a sentence in a
per-family grammar; `packages/core` parses it into an AST, narrows a candidate set from evidence, and
selects parts through three-valued predicates. The grammar is data. Models author data and interpret
evidence; they never produce a part number.

Read `docs/two-pager.md` → `docs/prd.md` → `docs/tdd.md` → `docs/execution-plan.md`. `docs/sources.md`
says which families are actually buildable and why.

## Commands (always from the repo root)

```
pnpm install
pnpm validate                      # every data/families/* validates (schemas + cross-file checks + diagram)
pnpm test                          # Vitest projects: core (node) + ui (jsdom); subpackages have NO test script
pnpm typecheck                     # root tsc + packages/ui + apps/web
pnpm build                         # packages/ui/dist then apps/web/dist
pnpm decode <familyId> "<code>" [--partial]   # bench CLI: decode strip, diagnostics, candidate count; --partial = the tail was not read
pnpm pipeline:charlynn-2000        # regenerate data/families/danfoss-charlynn-2000-* (keeps validated provenance on unchanged rows)
pnpm pipeline:extract-grammar <familyId> --doc <sourceId>=<pdf>[#pages][|role] …   # model draft → drafts/grammar.draft.json; --transport api (SDK, needs key) | cli (claude -p); --allow-no-examples when the sheet prints no full code
pnpm pipeline:extract-bom <familyId> --doc …    # parts tables → drafts/bom.draft.json + kits.draft.json, predicates over the committed grammar
pnpm pipeline:diff <familyId>      # acceptance: drafts vs committed — blocking (values/attrs/qty/exprs) fails, prose (wording) reports
pnpm review:apply <familyId> <decisions.json>   # headless review: accept → validated provenance, reject → finding; the UI is /review/<familyId> under pnpm dev
pnpm ocr:eval <photoDir> --out docs/ocr-accuracy.md   # nameplate read-correct rate (needs ANTHROPIC_API_KEY); see packages/proxy/CLAUDE.md
pnpm assist:smoke [--out docs/assist-smoke.md]        # the freeform + ask-the-manual prompts against a real model (claude -p; spends calls, never in CI)
pnpm metrics [--sessions <bench-timing.csv>]… [--baseline <log.csv>] [--out docs/metrics.md]   # the demo-day readout; unrecorded numbers print as such
pnpm dev                           # the bench at :5173 (builds @resolver/ui first); no service worker in dev
ANTHROPIC_API_KEY=… VITE_OCR_URL=/__ocr VITE_FREEFORM_URL=/__ocr/freeform VITE_MANUAL_URL=/__ocr/manual pnpm dev   # …with the three model-assisted cards live
pnpm build && pnpm --filter @resolver/web exec vite preview --port 4174   # the bench as installed: PWA + airplane mode (see apps/web/CLAUDE.md)
pnpm storybook                     # component catalog at :6006
pnpm exec vitest run --project ui apps/web/src/screens/bench.entry.test.tsx   # one file
```

## Layout

| Path | What lives there |
|---|---|
| `packages/schemas` | Zod schemas — the single definition of every concept — plus `checkBundle` / `checkDiagram` cross-file checks |
| `packages/core` | Pure resolver: `parse`, `print`, `narrow`, `select`, `resolve`, facts. `browser.ts` is the barrel without Node loaders |
| `packages/ui` | Design system `@resolver/ui`; synced to claude.ai/design. See `packages/ui/CLAUDE.md` |
| `packages/proxy` | The runtime model proxy, three routes: nameplate photo → transcription, description → suggestions from the family's own vocabulary, question → an answer citing an indexed section. Rate-limited, key in the environment. Deployed separately; the bench works without it. See `packages/proxy/CLAUDE.md` |
| `packages/metrics` | The demo-day readout (Stage 7): `pnpm metrics` counts the bench's timing export, the hand-kept `docs/validation-track.json`, and `data/families` into `docs/metrics.md` — the only page the pitch quotes |
| `packages/pipeline` | Curation pipeline: document → draft family data with provenance. Deterministic transcription generators, model-assisted `extract-grammar` / `extract-bom` (Anthropic SDK or `claude -p` transport, validated-retry loop, JSONL audit logs), `diff` acceptance tool, review write side |
| `apps/web` | The bench — one two-pane frame, states derived from the evidence log. See `apps/web/CLAUDE.md` |
| `apps/decoder` | The public decoder page (Sprint 3.1): entry + decode strip, grammars only, static Pages deploy. See `apps/decoder/CLAUDE.md` |
| `data/families/<id>/` | One directory per (family, revision). See `data/families/CLAUDE.md` before authoring |
| `tests/` | Engine tests: goldens (from `grammar.examples`), round-trip, constraints, narrowing, safety, facts, paradigms, revisions |
| `docs/` | Product and engineering docs, source audit, `diagrams.md`, `design/` (Claude Design handoff specs) |
| `.design-sync/` | claude.ai/design sync inputs: `config.json`, `NOTES.md`, `conventions.md` are committed; the rest is transient |

## Invariants the tests enforce — never weaken these

- Every example code in a family's datasheet is a golden test (`grammar.examples`).
- `parse ∘ print` and `print ∘ parse` are identities on legal codes.
- A constraint is never silently accepted; violations block `status: "resolved"`.
- A code text says whether it is the whole code (`Evidence.complete`). Absence-as-value settles a
  position only on a complete one; past a partial read every position stays a hole. A tail no
  position accounts for (`packet.unaccounted`) withholds `resolved` and the replacement code.
- A packet is never `resolved` while a `safetyCritical` position is a hole.
- A BOM line whose predicate is `unknown` is never emitted; it goes to `undetermined`.
- What `resolved` requires is the family's `repairParadigm`, never application code: `cartridgeKit` needs the kit
  predicate decidable, `replaceUnit` needs every box the replacement code prints.
- `validated` provenance requires `validatedBy` and `validatedAt`; `placeholder` renders visibly, never silently.
- The evidence log is append-only; removal is a retraction entry (`{retracts: id}`), never a filter.
- A model proposes and a human disposes. A freeform suggestion can only name a token the resolver still
  allows, must quote the technician's own words, is never made about a `safetyCritical` position, and is
  evidence only once it is applied. An answer from the manual is display only and must cite a section the
  bundle indexes; an identifier that appears nowhere in what the model was given is refused outright.

## Conventions

- TypeScript strict (root `tsconfig.json` has `exactOptionalPropertyTypes`; `packages/ui` and `apps/web` turn only that off),
  ESM, double quotes, semicolons, 2-space indent. `packages/core` imports with `.js` suffixes and `packages/proxy` with `.ts`
  (plain Node loads it from the dev server); the others don't. Keep each package's style.
- Family-specific behavior is data. If a family needs application code, the schema is wrong — fix the schema.
- Runtime model features sit on top of the deterministic path, never inside it: a model reads characters or
  translates words, a human confirms them, and only then is there evidence. Each feature has its own `VITE_*`
  switch; unconfigured or offline it hides, and the bench is unchanged. `apps/web/src/model-boundary.test.tsx`
  names every file allowed to import a model client.
- The resolver is pure: no I/O, no model calls, no UI. Everything a screen shows is `resolve(bundle, evidence)` mapped to view-models in `apps/web/src/lib/view.ts`.
- UI components take plain view-model props, never core or schema types.
- Provenance is a required field. Gated part numbers are entered as `placeholder` with a locator, never invented.
- A number is quotable only if a record produces it (PRD §1.2). `pnpm metrics` prints **not recorded** where no
  record exists and never substitutes 0; the bench log's CSV contract lives in `packages/schemas/src/timing.ts`
  because the bench writes that file and the readout reads it.
- Only manufacturer domains count as official sources; distributor copies may be cited as locators, never linked or republished.

## Gotchas

- Node 25 defines an inert `localStorage`; `vitest.setup.ts` replaces it and adds `fake-indexeddb` for the Dexie store. Don't "fix" jsdom.
- `packages/ui/vite.lib.config.ts` is the library build; `vite.config.ts` is what Storybook uses. Never merge them.
- Class-keyed token blocks in `packages/ui/src/styles.css` (`.dark`, `.rs-*`) must stay outside `@layer` or Tailwind drops them.
- `apps/web` runs no Tailwind of its own: only the classes in `packages/ui/README.md`'s allow-list exist, and `allowlist.test.tsx` fails on anything else.
- The three.js diagram view is behind `VITE_THREE_VIEW=1` and is tree-shaken out otherwise.
- `packages/proxy` must stay isolate-safe: no `node:` imports outside `node.ts`/`eval.ts`, and the Anthropic SDK is
  imported inside the call, not at module load.
- The bench's service worker (`vite-plugin-pwa`) is emitted only by `vite build`; `pnpm dev` has none. `workbox-window` is a direct dependency of `apps/web` because pnpm won't hoist the plugin's peer.
- After changing `packages/ui/src`, rebuild `dist/` (`pnpm --filter @resolver/ui build`) before running the app; apps/web consumes `dist`.

## Git etiquette

- Work on a branch, commit, fast-forward into `main`. Commit `.design-sync/{config.json,NOTES.md,conventions.md}` with the change that caused them.
- Never commit build output (`dist/`, `storybook-static/`, `ds-bundle/`, `.ds-sync/`), sync caches, `data/families/*/drafts/`, source PDFs, or the `docs/design/*.zip` bundles.
