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

Read `docs/two-pager.md` → `docs/prd.md` → `docs/tdd.md` → `docs/execution-plan.md`.

## Layout

```
packages/schemas   Zod schemas: the single definition of every concept
packages/core      Pure resolver: parse, print, narrow, select, resolve, facts
packages/ui        Design system: tokens, shadcn-style primitives, domain components; Storybook catalog
apps/web           Vite + React app: the bench — one two-pane frame whose entry / resolving / resolved states are derived from the evidence log
data/families/*    One directory per (family, revision); JSON grammar/BOM/kits + diagram.json (exploded-view model); validated at build
tests/             Golden, round-trip property, constraint, narrowing, safety, fact tests
docs/              Two-pager, PRD, TDD, execution plan, source audit
```

## Try it

```
pnpm install
pnpm validate                                  # every family validates, with fact counts
pnpm test                                      # core tests + UI component tests + bench state tests
pnpm decode fixture-tiny "FX 20 C1/10L-VM"     # full resolution
pnpm decode fixture-tiny "FX 45 ?/10-N"        # partial: holes, legal tokens, next question
pnpm dev                                       # the bench at http://localhost:5173 (builds the UI package first); VITE_THREE_VIEW=1 enables the 3D toggle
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

## Next (execution plan, Stage 0–1)

- Spike 0.2: fill in `docs/sources.md`.
- Sprint 1.1: `data/families/rexroth-a10vso-31/` hand-authored from the datasheet, every token with provenance,
  every datasheet example in `examples[]`. The engine needs no changes.
