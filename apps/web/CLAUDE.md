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
| `src/lib/csv.ts` | The session-timing export (TDD §6 Timing): `timingCsv(sessions, bundleFor)` — one row per session, oldest first, `secondsToResolve` = `startedAt` → first repair-resolved. The north-star number comes from this file and nowhere else |
| `src/pwa.ts` + `src/store/pwa.ts` | Service-worker registration (`registerBench()`, called once in `main.tsx`) and the offline status the entry pane shows: `cached`, `updateReady`. `registerType: "prompt"` — an update never reloads a live session |
| `src/lib/features.ts` | Flags — `VITE_THREE_VIEW=1` shows the 3D toggle |
| `src/lib/ocr.ts` | Nameplate OCR (plan Sprint 6.1): `VITE_OCR_URL` is the model proxy's endpoint and the feature's only switch. Unset, or offline, and `EntryLeft` renders no camera card at all. The photo is downscaled and POSTed; the reply is validated as an `OcrRead` before it is shown, and becomes `Evidence{source:"ocr"}` only when the technician presses "Use this code" |
| `src/screens/Review.tsx` | `/review` + `/review/<family>` — Sprint 2.3 validation tool over `@resolver/schemas/review` rows; POSTs to the dev server's `/__review` endpoint (`vite.config.ts`), which writes `data/families` through `@resolver/pipeline`. Dev-only: a static build browses provenance read-only |

## Rules

- Nothing in a resolution path may import `src/lib/ocr.ts`. A model read is an input to the evidence log like a
  typed code; a corrected read carries the technician's certainty (confidence 1), an unedited one the model's.
  The confirm card also asks whether the code was clipped: unchecked, the evidence carries `complete: false` and
  every position after the last character read stays a hole instead of settling on "(without code)".
- All resolution state comes from `@resolver/core`: `resolve(bundle, evidence)` → packet → view-models. Never re-derive parsing, domains, or BOM logic in the app.
- Retraction appends `{retracts: id}`; nothing is ever removed from `evidence`.
- **Only allow-listed classes.** The app runs no Tailwind; `@resolver/ui/style.css` is the whole stylesheet. Write `className` as string literals from `packages/ui/README.md`'s table — `src/allowlist.test.tsx` fails on anything else, including computed classNames and `cn()`.
- Layout glue is the UI package's components (`BenchShell`, `SectionHeading`, cards as `rounded-lg border border-border bg-card p-4`). Needing a class outside the list means the design system needs the component, not the app the class.
- Tests live next to the screens (`bench.*.test.tsx`) and run from the repo root against `fixture-tiny`; keep one per shell state (`bench.log.test.tsx` covers the bench log, CSV, and offline status on the entry pane).
- The bench log on the entry pane (`SessionLog` rows + "Export timing CSV") is the only place sessions are listed. It has no delete: the log is the metric's record, and test sessions are filtered in the spreadsheet, not erased on the bench.

## The nameplate reader in dev

`vite.config.ts` mounts `@resolver/proxy` at `/__ocr` (dev only, registered ahead of the SPA fallback and
imported on first use). With no key it answers 503 and the card stays hidden — the bench never depends on it:

```
ANTHROPIC_API_KEY=… VITE_OCR_URL=/__ocr pnpm dev
```

A deployed bench points `VITE_OCR_URL` at the worker's URL instead, and the worker's `OCR_ALLOWED_ORIGINS`
must name the bench's origin. Deploy and limits: `packages/proxy/CLAUDE.md`.

## Offline (PWA)

`vite.config.ts` runs `vite-plugin-pwa` (generateSW): the shell, the bundled `data/families`, and the icons in
`public/` are precached, so resolution, viewing, and export never touch the network (TDD §6, plan Sprint 4.4).
The worker exists only in a production build — `pnpm dev` serves the review endpoint and HMR without it, so
verify airplane mode against the build:

```
pnpm build && pnpm --filter @resolver/web exec vite preview --port 4174    # open it once online → "Cached for offline use"
```

then cut the network and reload: entry, a decode, `/session/<id>/packet`, the bench log, and both exports must work.
(Verified 2026-08-25 with Playwright against this recipe: every navigation and asset served by the worker, zero
requests attempted offline.) On a LAN host the worker needs a secure context — `localhost` or HTTPS; plain
`http://<ip>` never registers it. `public/icon.svg` is the icon source; the PNGs (192, 512, apple-touch 180) are the
same four bars rasterized full-bleed, so they serve `any` and `maskable`.
