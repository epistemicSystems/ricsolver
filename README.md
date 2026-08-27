# resolver

A deterministic resolution engine for hydraulic components: model code in, verified repair packet out.

## The idea in one paragraph (for developers)

Hydraulic pumps, motors, and valves carry a model code on their nameplate. That code is a sentence in a
manufacturer-specific formal grammar: every token encodes a physical attribute. This repo is a **compiler for
those codes**. `parse` turns a code into an AST (with holes when the input is partial). Curated data links AST
attributes to parts through **predicates evaluated three-valued** (true / false / unknown). When something is
unknown, the resolver runs as a small **constraint solver**: every piece of evidence narrows a candidate set,
and the system asks for the one observation that splits the remaining candidates rather than guessing. The
output is a **RepairPacket** with provenance on every claim. The grammar is data, not code; adding a
manufacturer is adding a directory under `data/families/`. Models are used to author data and interpret
evidence, never to produce a part number.

Read `docs/two-pager.md` → `docs/prd.md` → `docs/tdd.md` → `docs/execution-plan.md`. `docs/sources.md` is the source
audit that says which families are buildable; `docs/diagrams.md` is the exploded-view contract; `docs/design/` holds the
Claude Design handoff specs. `CLAUDE.md` (root and per package) is the working guide for anyone — or any agent — editing the repo.

## Layout

```
packages/schemas   Zod schemas: the single definition of every concept
packages/core      Pure resolver: parse, print, narrow, select, resolve, facts
packages/ui        Design system: tokens, shadcn-style primitives, domain components; Storybook catalog
apps/web           Vite + React app: the bench — one two-pane frame whose entry / resolving / resolved states are derived from the evidence log
data/families/*    One directory per (family, revision); JSON grammar/BOM/kits + diagram.json (exploded-view model); validated at build
tests/             Golden, round-trip property, constraint, narrowing, safety, fact tests
docs/              Two-pager, PRD, TDD, execution plan, source audit, diagrams contract, design handoff specs
```

## Try it

```
pnpm install
pnpm validate                                  # every family validates, with fact counts
pnpm test                                      # core tests + UI component tests + bench state tests
pnpm decode fixture-tiny "FX 20 C1/10L-VM"     # full resolution
pnpm decode fixture-tiny "FX 45 ?/10-N"        # partial: holes, legal tokens, next question
pnpm decode rexroth-a10vso-31 "A10VSO45DFR/31R-VSA12N00"   # a real family: the datasheet's own order example, 13 positions
pnpm pipeline:extract-grammar <familyId> --doc <sourceId>=<pdf>[#pages] …   # model-assisted draft under drafts/
pnpm pipeline:diff <familyId>                  # acceptance: model draft vs committed transcription
pnpm dev                                       # the bench at :5173 and the public decoder at :5174 (builds the UI package first); VITE_THREE_VIEW=1 enables the 3D toggle
#   /review/<familyId> under pnpm dev is the validation tool: accept rows → validated provenance written back to data/families
pnpm review:apply <familyId> <decisions.json>  # the same review, headless
pnpm storybook                                 # the component catalog at http://localhost:6006
pnpm build                                     # packages/ui/dist + apps/web/dist
```

The second command shows the two behaviors that matter: the parser resyncs past unreadable input and
recovers later positions, and the resolver asks about rotation first because it's marked `safetyCritical`
and a BOM line depends on it, while leaving the control position open because nothing in the repair needs it.

## Rules that the tests enforce

- Every example code printed in a family's datasheet is a golden test (`grammar.examples`).
- `parse ∘ print` and `print ∘ parse` are identities on legal codes.
- A constraint is never silently accepted; violations block `status: "resolved"`.
- A packet is never `resolved` while a `safetyCritical` position is a hole.
- A BOM line whose predicate is `unknown` is never emitted; it goes to `undetermined`.
- `validated` provenance requires `validatedBy` and `validatedAt`; `placeholder` is visible, never silent.
- The evidence log is append-only; removal is a retraction entry.

## Where this stands (execution plan)

- **Stage 0 done.** Schemas, `fixture-tiny`, CI, and the source audit (`docs/sources.md`; human verification of the
  on-domain documents still open).
- **Stage 1 engine done on the fixture.** Parse/print with holes and resync, three-valued constraints, narrowing,
  required-set resolution, fact store, `pnpm decode`. No real family is authored yet.
- **Stage 4's bench is built ahead of the data.** The three states, fail-narrow, mark-failed, export, Dexie sessions,
  bundled data, the isometric diagram — all on `fixture-tiny`.
- **First real family: Char-Lynn 2000 (designs 003/004/005), validated.** `data/families/danfoss-charlynn-2000-*` is
  generated from the on-domain Danfoss parts list and catalogue by `pnpm pipeline:charlynn-2000` — 184 product numbers,
  the full BOM per design code, seal kits, discriminators, a diagram model — with page-level provenance on every fact,
  every row human-validated against the PDFs through the review flow (2026-08-25). The product number's design code
  routes to its own revision directory (F16). Zero placeholders, zero drafts: this family can already produce the
  demo packet the plan requires. The engine needed no changes.
- **Sprint 2.3 review UI done.** `/review/<family>` lists every provenance-carrying row; accept sets
  `validated` with `validatedBy`/`validatedAt` and writes back through the dev server (schema-gated,
  all-or-nothing, logged to `drafts/review-log.jsonl`); reject records a finding and leaves the row draft —
  generated families are fixed in their generator, and regeneration carries validation for unchanged rows only.
- **Stage 2 extraction done and acceptance-tested.** `pipeline:extract-grammar` / `pipeline:extract-bom`
  (Anthropic SDK or hermetic `claude -p` transport; JSON-only, schema-validated, errors-appended retry, JSONL audit
  logs) re-derived Char-Lynn 005 from the on-domain PDFs and `pipeline:diff` compared by extension against the
  validated transcription: the grammar converged to a **zero-blocking diff**; the BOM to 2–3 vision misreads per run
  on a fixed pool of hard cells, every finding adjudicated in the validated data's favor. The full run log, the
  answer-key-leak lesson, and the residual-risk design are in `docs/pipeline-acceptance.md`.
- **Stage 3's decoder page built.** `apps/decoder` is the public demand instrument: entry field + decode strip +
  spec, grammars only (no BOMs, no fixtures), family chips seeded with datasheet examples, opt-in capture and
  concierge links behind `VITE_CAPTURE_URL` / `VITE_CONCIERGE_EMAIL` (family and code only, no PII).
  `.github/workflows/deploy-decoder.yml` deploys it to GitHub Pages on every push to `main` — the live URL exists
  once this branch merges.
- **Second family: Rexroth A10VSO/31, grammar through the model pipeline, validated.**
  `data/families/rexroth-a10vso-31`: 13 positions, 45 tokens, 16 constraints (the type-code availability matrix and
  two cross-position rules), both datasheet order examples as goldens — from RE 92711/2026-03-02 via
  `pipeline:extract-grammar` under the no-baseline **self-consistency protocol** (concurrent hermetic runs diffed
  against each other; the one column-shift misread was adjudicated against the PDF's text layer — run log in
  `docs/pipeline-acceptance.md`). Six procedure references and three hand-authored discriminators; `bom.json` and
  `kits.json` are empty because Rexroth gates parts. All 72 rows accepted through the review flow (2026-08-26):
  zero drafts, zero placeholders. The family needed one schema change, not family code: a type-code row printed
  "(without code)" is a token with `value: ""` — absence is a value, so a standard pump decodes to one candidate.
- **Stage 4 done.** The bench is a PWA: data bundled, resolution verified in airplane mode, Dexie sessions with an
  append-only evidence log, and the timing CSV that the north-star number comes from. The decoder page is live.
- **Stage 5 done — three more families, three paradigms, no application code between them.** Rexroth WE 6 /6X
  (`valveService`, safety-critical spool, goldens taken from Rexroth's own product pages because the data sheet
  prints no complete code), Vickers VQ design 20 (`cartridgeKit`, 51 BOM lines and 33 rotation-suffixed kits, **zero
  placeholders**), and fixture families for `replaceUnit` and a controlled revision diff. Curation of each is logged
  in `docs/pipeline-acceptance.md`.
- **Stage 6 done — a model reads and translates, a human confirms, and only then is there evidence.**
  `packages/proxy` serves three rate-limited routes (nameplate photo → transcription, description → suggestions from
  the family's own vocabulary, question → an answer citing an indexed section), each behind its own `VITE_*` switch
  and hidden when unset or offline. The read rate is in `docs/ocr-accuracy.md`; the two text prompts have met a real
  model in `docs/assist-smoke.md`. A suggestion may only name a token the resolver still allows, never about a
  `safetyCritical` position, and is evidence only once a technician taps it.
- **Stage 7 in progress.** `pnpm metrics` produces `docs/metrics.md` — the one page the pitch may quote — from the
  bench's timing export, the hand-kept validation track, and the committed family data. It runs today and most of it
  says **not recorded**, which is the true state of the metrics and the point of building it before the pitch.
- **Next.** Bench sessions and the manual baseline log — the two records that turn the readout's north-star row from
  *not recorded* into a number; then the pitch, written against that page and nothing else.
