# apps/web — the bench

One `BenchShell` frame at every route. Entry / resolving / resolved are **derived** from the session's
evidence log by `benchState(packet, session)` in `src/lib/view.ts`, never routed to blindly; retracting
evidence walks the bench backwards through the same frame. Spec: `docs/design/bench-handoff-v2.md`.

## Where things are

| File | Role |
|---|---|
| `src/screens/Bench.tsx` | Route glue + the session-scoped screen; panes in `src/screens/bench/` |
| `src/lib/view.ts` | Every packet → component mapping (`toSegments`, `toBomRows`, `diagramItems`, `liveDecode`, `exportFileName`…) |
| `src/store/session.ts` | Zustand store; `Session` = append-only `Evidence[]` + bench marks (`failedItems`, `accepted`, `resolvedAt`) |
| `src/store/db.ts` | Dexie (IndexedDB) mirror; `main.tsx` awaits `hydrate()` before the first render |
| `src/data/families.ts` | Bundles `data/families/*` at build time (airplane mode); validates with the schemas; loads `diagram.json` |
| `src/lib/features.ts` | Flags — `VITE_THREE_VIEW=1` shows the 3D toggle |
| `src/screens/Review.tsx` | `/review` + `/review/<family>` — Sprint 2.3 validation tool over `@resolver/schemas/review` rows; POSTs to the dev server's `/__review` endpoint (`vite.config.ts`), which writes `data/families` through `@resolver/pipeline`. Dev-only: a static build browses provenance read-only |

## Rules

- All resolution state comes from `@resolver/core`: `resolve(bundle, evidence)` → packet → view-models. Never re-derive parsing, domains, or BOM logic in the app.
- Retraction appends `{retracts: id}`; nothing is ever removed from `evidence`.
- **Only allow-listed classes.** The app runs no Tailwind; `@resolver/ui/style.css` is the whole stylesheet. Write `className` as string literals from `packages/ui/README.md`'s table — `src/allowlist.test.tsx` fails on anything else, including computed classNames and `cn()`.
- Layout glue is the UI package's components (`BenchShell`, `SectionHeading`, cards as `rounded-lg border border-border bg-card p-4`). Needing a class outside the list means the design system needs the component, not the app the class.
- Tests live next to the screens (`bench.*.test.tsx`) and run from the repo root against `fixture-tiny`; keep one per shell state.
