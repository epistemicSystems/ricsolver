# apps/decoder — the public decoder page

Execution plan Sprint 3.1: entry field and decode strip only, statically deployed. This is
the demand instrument — it only needs `parse` (plus `narrow`, so a single-token domain
fills itself in). It shares nothing with the bench beyond `@resolver/ui` and the data.

## Rules

- Bundles `family.json` + `grammar.json` only (`src/data/families.ts`): no BOMs, kits,
  diagrams, sessions, or review surface ever ship here. Synthetic `fixture-*` families are
  excluded **in the glob** — engine fixtures are not public content, and a runtime filter would
  still ship their data; `decoder.test.tsx` checks the glob's keys.
- Same styling contract as apps/web: no Tailwind of its own, only the `@resolver/ui`
  allow-list classes exist (`allowlist.test.tsx` enforces it).
- No backend and no writes. The two outbound affordances are build-time-configured and
  opt-in per click, carrying family + code only (no PII):
  - `VITE_CAPTURE_URL` — POST endpoint for submitted codes (demand-by-family data). Unset → hidden.
  - `VITE_CONCIERGE_EMAIL` — the "send us a nameplate" mailto. Unset → hidden.
- `DECODER_BASE` sets the Vite base for sub-path hosting; the Pages workflow
  (`.github/workflows/deploy-decoder.yml`) passes `/<repo>/` and deploys `dist/` on every
  push to main.

## Commands

```
pnpm --filter @resolver/decoder dev       # :5174 (build @resolver/ui first)
DECODER_BASE=/ricsolver/ pnpm --filter @resolver/decoder build
DECODER_BASE=/ricsolver/ pnpm --filter @resolver/decoder preview --port 4173   # same base as the build, or assets 404 into the SPA fallback
```
