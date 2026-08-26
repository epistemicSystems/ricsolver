# TDD — Hydraulic Component Resolution System

**Status:** Draft v0.2 · **Author:** Tech lead · **Companion:** PRD v0.2
**Scope:** v1 as defined in the PRD. Anything not in §2 of the PRD is out of scope here too.
**v0.2 changes:** language decision rule; curated data as a provenance-bearing fact store; session state derived from an immutable evidence log; `repairParadigm`, `safetyCritical`, and per-revision grammars in the schema; discriminator ranking updated; offline requirement; family sequencing.

---

## 1. Design principles

1. **The resolver is a pure function.** No I/O, no model calls, no UI. `(grammar, data, evidence) → RepairPacket | Partial`. Everything else is a shell around it.
2. **Family-specific behavior is data.** Adding a family touches `/data/families/<id>/` only. If a family needs application code, the schema is wrong and we fix the schema.
3. **One definition per concept.** Zod schemas generate TypeScript types, runtime validation, and documentation. No parallel hand-written types.
4. **Provenance is a required field, not metadata.** A grammar token or BOM line without provenance fails schema validation.
5. **Models propose, the grammar disposes.** LLM output enters the system as evidence (runtime) or as draft data awaiting review (authoring). Never as a resolved fact.
6. **Minimize surface area.** Local-first single page. No backend until multi-user forces it. Boring, well-known libraries.
7. **Curated data is a set of immutable facts, each with provenance.** Nothing is updated in place; facts are asserted or retracted with a source and a time. Queries over facts replace hand-written joins, and revision diffs and provenance audits become queries.
8. **Session state is derived, never stored.** A session is an append-only evidence log. AST, candidate set, and packet are pure functions of that log. Undo is truncation.

### 1.1 Implementation language

The design above is language-independent. The choice is governed by one rule: **use the language the builder is fastest in today, including the speed of the AI pair.** Two acceptable configurations:

| | TypeScript (default) | ClojureScript |
|---|---|---|
| Schemas | Zod | Malli |
| UI | React + Tailwind + shadcn | UIx (React) + Tailwind |
| Fact store | Small in-memory index in `/packages/core`, or DataScript (JS build) if Datalog earns its keep | DataScript |
| Grammar files | JSON | EDN |
| AI pair speed | High | Noticeably lower |
| Claude Design output | Native | Requires translation |
| Hiring pool | Wide | Narrow |

Decision: **TypeScript. Committed.** Principles 1–8 hold; the Clojure ideas are adopted as design (grammar and predicates as data, session state derived from an immutable evidence log, curated data as a provenance-bearing fact store, bidirectional grammar) and the runtime is the mainstream one. The ClojureScript column remains for the record only.

## 2. Repository layout

Monorepo, pnpm workspaces, single TypeScript config.

```
/packages
  /core        Resolver library. Pure TS. No DOM.
  /schemas     Zod schemas for all data files. Shared by core, app, pipeline.
  /ui          Design system: Tailwind tokens, shadcn-style primitives, and the domain components
               (decode strip, diagram, discriminator card, BOM table…). Built to dist/; Storybook is its catalog.
  /pipeline    Curation CLI: PDF → draft JSON. Runs locally, holds the API key.
/apps
  /web         Vite + React app (the three screens + review UI).
/data
  /families/<familyId>/           familyId = manufacturer-series-revision, e.g. rexroth-a10vso-31
      family.json                 repairParadigm, supersedes, display metadata
      grammar.json
      bom.json
      kits.json
      discriminators.json
      procedures.json
      diagram.svg
      sources/                    Original PDFs, or references if licensing forbids storage
/tests
  /golden/<familyId>.json         Example codes and expected ASTs, from the datasheet
```

One directory per (family, revision). A revision directory declares `supersedes` in `family.json`. Grammars are never edited to cover a new revision; a new directory is created and the old one remains resolvable, because codes from old units keep arriving on benches for decades.

Build step validates every file in `/data` against `/packages/schemas` and runs golden tests. A family that fails validation does not ship.

## 3. Data model

All schemas live in `/packages/schemas`. Sketches below; the Zod files are authoritative.

### 3.1 Provenance

```ts
Provenance = {
  sourceId: string;            // key into sources/
  locator: string;             // "p.12, table 3" or a section id
  extractedBy: "human" | "model";
  validatedBy?: string;        // person; required for status "validated"
  validatedAt?: string;        // ISO date
  status: "validated" | "draft" | "placeholder";
}
```
UI rule: `draft` renders with a warning treatment, `placeholder` renders with an explicit placeholder badge and is excluded from exported packets by default.

### 3.1a Family

```ts
Family = {
  familyId: string;                    // "rexroth-a10vso-31"
  manufacturer: string; series: string; revision: string;
  displayName: string;
  repairParadigm: "piecePart" | "cartridgeKit" | "replaceUnit" | "valveService";
  supersedes?: string;                 // familyId of the previous revision
  provenance: Provenance;
}
```

`repairParadigm` is read by the resolved screen to choose its lead section and by `resolve` to decide what must be determined for `status: "resolved"` (a `cartridgeKit` family is resolved when the kit predicate is decidable, even if piece-part positions remain holes).

### 3.1b Fact store

Curated data files are the authoring format. At build time they are compiled into a flat fact set:

```ts
Fact = { e: EntityId; a: Attribute; v: Value; p: ProvenanceId; t: Tx }
```

Every token, BOM line, kit, constraint, and discriminator becomes a small cluster of facts sharing an entity id, each with its provenance. The runtime queries this set rather than walking nested JSON. Consequences: a revision diff is `facts(rev2) − facts(rev1)`; a provenance audit ("show every validated fact from source X") is a filter; retraction is a fact, so nothing is deleted. v1 implements this as an in-memory index with a handful of query functions; if query complexity grows, DataScript is a drop-in with the same fact shape.

### 3.2 Grammar

```ts
Grammar = {
  familyId: string; version: string;
  provenance: Provenance;
  positions: Position[];               // ordered as they appear in the code
  constraints: Constraint[];
  examples: { code: string; note?: string }[];   // become golden tests
  canonical: Record<PositionId, CanonicalAttr>;  // maps positions to the shared attribute vocabulary (v2 transpile)
}
Position = {
  id: string;                          // "size", "control", "seals" — stable, used by predicates
  label: string;
  separatorBefore?: string;            // " ", "/", "-", "" 
  optional?: boolean;                  // may be absent; a "(without code)" row is a token with value "" — absence as a value
  safetyCritical?: boolean;            // must be determined before any packet is issued
  tokens: Token[];
  matching?: "exact" | "longest";      // default "longest" to handle multi-char tokens
}
Token = {
  value: string;                       // literal as printed in the code
  meaning: string;                     // human-readable
  attrs: Record<string, string|number|boolean>;   // e.g. { displacementCc: 71 }
  provenance: Provenance;
}
Constraint = {
  id: string; description: string;
  when: Expr;                          // if this holds…
  require: Expr;                       // …this must hold
  provenance: Provenance;
}
```

Position ids are the namespace that everything downstream references. Renaming one is a migration.

### 3.3 Expression language (decision)

Predicates and constraints are a small declarative JSON expression language, not JavaScript. Rationale: predicates must be authorable by the pipeline and by non-developers, diffable in review, and safe to evaluate. Expressiveness is capped deliberately.

```ts
Expr =
  | { eq:  [PositionId, string] }
  | { in:  [PositionId, string[]] }
  | { attr: [PositionId, attrName, op, value] }   // e.g. ["size","displacementCc","gte",45]
  | { defined: PositionId }
  | { and: Expr[] } | { or: Expr[] } | { not: Expr }
  | { always: true }
```

Evaluation against a partial AST is three-valued: `true`, `false`, `unknown` (if it references a hole). This is what makes fail-narrow work (§5).

### 3.4 BOM, kits, diagram, discriminators

```ts
BomLine = { itemNo: string; partNo: string; desc: string; qty: number;
            appliesWhen: Expr; provenance: Provenance; notes?: string }
Kit     = { kitId: string; partNo: string; name: string; includes: itemNo[];
            appliesWhen: Expr; provenance: Provenance }
Discriminator = { id: string; targets: PositionId[]; question: string; howTo: string;
                  diagramAnchor: string;          // SVG element id to zoom to
                  answers: { label: string; implies: Expr }[]; provenance: Provenance }
Procedure = { id: string; title: string; sourceId: string; locator: string;
              appliesWhen: Expr; provenance: Provenance }
```

`diagram.svg` contract: every callout is an element with `id="item-<itemNo>"` and a `data-item` attribute; anchors used by discriminators have `id="anchor-<name>"`. No other coupling. The SVG can be produced in Figma (trace over service literature; export with ids preserved) and swapped without touching code.

### 3.5 Evidence and AST

```ts
Ast  = Record<PositionId, { token: Token } | { hole: true; domain: Token[] }>
Evidence = {
  id: string; kind: "codeText" | "codeFragment" | "discriminatorAnswer" | "attribute" | "familyGuess";
  value: unknown; confidence: number;              // 0–1
  source: "manual" | "ocr" | "model";
  implies: Expr;                                   // what it constrains
  raw?: unknown;                                   // e.g. OCR text, photo ref
}
```

The AST is never stored as "resolved"; it's derived from the evidence log every time. The log is append-only and immutable; "removing" an evidence item is a retraction appended to the log, so the session history is complete and the UI is trivially undoable. This is principle 8 in practice.

## 4. Resolver core API

```ts
parse(grammar, codeText): { ast: Ast; diagnostics: Diagnostic[] }
narrow(grammar, evidence: Evidence[]): { ast: Ast; candidateCount: number; violations: Constraint[] }
nextDiscriminator(grammar, discriminators, bom, ast): Discriminator | null
select(bom, kits, procedures, ast): { bom: BomLine[]; kits: Kit[]; procedures: Procedure[];
                                      undetermined: BomLine[] }   // predicate evaluated to unknown
print(grammar, ast): { code: string } | { error: "holes"; holes: PositionId[] }
resolve(family, evidence): RepairPacket   // composes the above
```

### 4.1 Parsing

Grammar-driven, position by position. For each position: consume `separatorBefore` if present, then match tokens (longest-match by default). On failure: if `optional`, skip; otherwise emit a hole with `domain = position.tokens`, record a diagnostic with the offset and the legal tokens, and attempt resynchronization at the next separator. Partial input therefore yields an AST with holes rather than an error, satisfying PRD F2. Whitespace and case are normalized before parsing; normalization rules are per-grammar. `normalize.punctuationOptional` additionally discounts the plate's typography at match time: whitespace in the input may be skipped inside a token, and a token's own non-alphanumeric characters may go unstamped, so `104-1044` matches the `104 1044` a Char-Lynn plate stamps. It is a matching rule, not a rewrite — `normalized` holds what was read and `print` emits the catalogue's spelling — and the alphanumerics still match exactly, so it widens how a code may be *written*, never what a position accepts as content.

**Completeness.** `parse` takes `{ complete }`, default true, and `Evidence{kind:"codeText"}` carries the same flag. It answers one question: is this text the *whole* code? A datasheet example and a code typed off a plate in hand are — where the text stops, the code stops — so an optional position with nothing printed at it is genuinely absent and its `""` token settles it. A photograph clipped at the frame edge is not: there the text stopping is a fact about the reading, not about the unit, so every position past the end stays a hole and the resolver asks about it. Without this, a truncation landing where only optional boxes remain parses clean, reports `resolved` with zero diagnostics, and silently drops the parts those boxes gate — see the Sprint 6.1 finding in `docs/ocr-accuracy.md`.

**Coverage.** `parse` also returns `unaccounted`: the tail of the input no position matched. A grammar with no box for part of the code (an A10VSO `-SO405`) describes a catalogue unit while the plate says the unit departs from the catalogue. `resolve` carries it onto the packet, where — like a violation — it withholds `resolved` and suppresses the replacement code. Both are the same defect: the grammar's silence about part of a code must not read downstream as a claim about the unit.

### 4.2 Narrowing

Start from the fully-holed AST (every position's domain = all its tokens). Apply each evidence item's `implies` expression by filtering domains. Then propagate constraints to a fixed point: for each constraint, remove any domain value that would make `when` true and `require` unsatisfiable. `candidateCount` is the product of domain sizes after propagation. This is a finite-domain constraint solver over a dozen variables with small domains; no library needed, and it is trivially exhaustive.

### 4.3 Repair-resolved vs. fully resolved

Key design point: **resolution only needs to go as far as the repair cares.** The set of positions that must be determined is the union of: every position marked `safetyCritical`; every position referenced by a predicate on a BOM line, kit, or procedure that the family's `repairParadigm` requires; and, for `replaceUnit`, every position the printer needs, because the replacement code *is* the packet. Positions outside that set may remain holes in a `resolved` packet.

`nextDiscriminator` ranks discriminators in two tiers: first, any discriminator that targets an undetermined `safetyCritical` position; then, by how much the discriminator reduces the candidate count restricted to the required set. `resolve` reports `status: "resolved"` only when the required set is fully determined. This cuts no-nameplate sessions dramatically, is a direct expression of the north-star metric, and guarantees the system never issues a packet with an undetermined spool symbol or rotation.

### 4.4 Printing

Inverse of parsing: concatenate `separatorBefore + token.value` in position order. Fails on a hole at any required position, and at any optional position that carries a `""` token — where absence is a *value*, printing nothing silently picks it, yielding a determined code for a unit nobody has read. Where there is no such token an omitted box is exactly what a hole means, so printing nothing reproduces it. Property test: `parse(print(ast)) ≡ ast` for every golden AST, and `print(parse(code)) ≡ normalize(code)` for every golden code.

## 5. Fail-narrow behavior

1. `narrow` produces a partial AST and candidate count.
2. `select` evaluates predicates three-valued; lines that evaluate `unknown` go to `undetermined`.
3. If `undetermined` is empty, the packet is repair-resolved: return it.
4. Otherwise, `nextDiscriminator` picks the question that best partitions the domains of the positions referenced by `undetermined` lines. The UI zooms the diagram to `diagramAnchor` and shows `howTo`.
5. The answer becomes an `Evidence` item with `implies` from the chosen answer; loop.

The system never emits a BOM line whose predicate is `unknown`. That is the mechanism behind "never wrong, sometimes not done."

## 6. Application (`/apps/web`)

- **Stack:** Vite, React 18, TypeScript, Tailwind, shadcn/ui for primitives, Zustand for session state, `react-zoom-pan-pinch` for the diagram viewport, Vitest + Testing Library. Dexie (IndexedDB) for local persistence of sessions and packets.
- **State:** a session is `{ familyId, evidence: Evidence[], startedAt, events[] }`. Everything displayed is derived by calling `core.resolve` on the evidence array. No derived state is stored.
- **Screens:** entry, resolving, resolved, as in PRD §5. One route per screen; the diagram component is shared and receives `{ svg, activeItems, anchor }`. The resolved screen selects its lead section from `family.repairParadigm`; the four layouts share components and differ only in ordering and emphasis.
- **Offline:** the app is a PWA with `/data` bundled and cached; resolution, viewing, and export never touch the network. Model-assisted features check connectivity and degrade to hidden, not broken.
- **Diagram component:** inlines the SVG, attaches handlers by `data-item`, toggles classes for applicable / undetermined / failed. Mark-failed mode collects item numbers into a parts list.
- **Decode strip:** renders `ast` in position order; holes are tappable and open the domain as a picker (manual evidence of kind `codeFragment`).
- **Timing:** `startedAt` and a `resolvedAt` event give time-to-resolution per session for the metric. Exportable as CSV.

## 7. Model integration

### 7.1 Runtime (in the app)
- **Nameplate OCR:** photo → model call with the image → returned code text is shown in an edit field; only on user confirmation does it become `Evidence{kind:"codeText", source:"ocr"}`.
- **Freeform evidence:** text like "splined shaft, SAE B, rear ports" → suggestions constrained to the family's position ids and token values. As built (Sprint 6.2) the vocabulary is not the whole grammar but the *packet's live state*: the bench sends only positions that are still holes and only the tokens still in their domains, so a suggestion can never reopen something settled or name something already ruled out. Three further rules are checked on both sides by `checkSuggestions` (`packages/schemas/src/freeform.ts`): each suggestion quotes the technician's own text verbatim, at most one suggestion settles any one position, and `safetyCritical` positions are excluded from the vocabulary entirely — a transcription may settle those, an interpretation of prose may not. Nothing is applied at any confidence: a suggestion becomes `Evidence{kind:"codeFragment", source:"model"}` when the technician taps it, carrying the model's own confidence, because the words are their claim and the mapping is the model's.
- **Explanation:** packet → plain-language summary. Display only; never fed back as evidence.
- **Ask-the-manual:** available only on a resolved packet. The context is what the bundle actually carries — the sections indexed in `procedures.json` (title, `sourceId`, locator), this unit's spec, and its applicable parts — so the answer's job is to say which section to open and what it is called, and to say `covered: false` when nothing indexed reaches. `checkAnswer` (`packages/schemas/src/manual.ts`) enforces the rest on both sides: a citation must name a section that was supplied, a `covered` answer must cite one, and any identifier-shaped run in the answer (five or more characters with four or more digits — a part number, a material number, a document id) must appear somewhere in the context it was given. That last check is the mechanical half of "the model never produces a part number". Display only; never fed back as evidence, never exported with the packet. Not a wear-assessment or diagnosis feature.
- Runtime calls go through a thin serverless proxy (`packages/proxy`, TDD §9) so no key ships to the browser: three routes, one gate, one shared pair of rate-limit buckets. Every feature is behind its own `VITE_*` switch and hides itself when that is unset or the bench is offline, so the app is fully usable without any of them — which is also how it runs in airplane mode.

### 7.2 Authoring (`/packages/pipeline`)
CLI steps, each idempotent, each writing files under `/data/families/<id>/drafts/`:

1. `extract-grammar <pdf>` — model reads the ordering-code section and emits `grammar.draft.json` with per-token provenance (page/table) and `status:"draft"`.
2. `extract-bom <pdf>` — parts table → `bom.draft.json`; item numbers, part numbers, descriptions, and *proposed* `appliesWhen` expressions using the grammar's position ids.
3. `extract-discriminators` — from service-manual identification sections, proposed questions and `howTo`.
4. `review` — opens the review UI in `/apps/web` (route `/review/<family>`): side-by-side draft vs. current, per-row accept/edit/reject, sets `validatedBy/At`, writes merged files.
5. `test` — schema validation + golden tests + round-trip property tests.

Prompts request JSON only, validated against the Zod schema on return; invalid output is retried with the validation errors appended. Every model call's request and response is logged under `drafts/` for auditability.

## 8. Testing

- **Golden tests:** every `grammar.examples[]` entry parses to the expected AST with zero diagnostics.
- **Round-trip property tests:** `parse ∘ print` and `print ∘ parse` on all golden ASTs and on randomly generated legal ASTs.
- **Constraint tests:** every `Constraint` has at least one positive and one negative example in `/tests`.
- **Narrowing tests:** scripted evidence sequences with expected candidate counts at each step and expected discriminator choice.
- **Schema tests:** the full `/data` tree validates; any `validated` row has `validatedBy`.
- **Safety tests:** for every `safetyCritical` position, a test that `resolve` refuses `status: "resolved"` while it is a hole, regardless of BOM coverage.
- **Model-facing prompts are not in `pnpm test`.** The suite is hermetic and offline: every runtime-model test hands the code a reply it wrote itself, which proves the gate, the checks and the bench, and proves nothing about a prompt. The two harnesses that do spend real calls are run by hand and record what they found — `pnpm ocr:eval` → `docs/ocr-accuracy.md` (a rate), `pnpm assist:smoke` → `docs/assist-smoke.md` (a run, and it says why it is not a rate). Both build their requests from the same code the bench does, and both drive `claude -p` in a directory the repo is not reachable from, so a nested session cannot answer out of the family data.
- **Paradigm tests:** a family per `repairParadigm`, asserting what `resolve` requires (`tests/paradigm.test.ts`) and what the resolved screen leads with (`apps/web/.../bench.paradigm.test.tsx`). Fixtures where no real family exists yet — `fixture-vx-1` for `cartridgeKit`, `fixture-gx-2` for `replaceUnit` — so the assertions cannot drift with a data sheet; the real valve carries `valveService`, which is stricter evidence than a fixture.
- **Revision tests:** a code from a superseded revision resolves against the old grammar and the packet reports the revision used. The engine rules run on a fake lineage with a controlled diff (`fixture-gx-1` ← `fixture-gx-2`, `tests/revision.test.ts`), including the revision diff as a fact-set difference; the real proof is Char-Lynn 003/004/005 on the bench.
- **UI tests:** the three screens against fixture families with tiny grammars, so UI tests never depend on real curation state.

## 9. Deployment and ops

- Static build to Cloudflare Pages or Vercel. `/data` is bundled at build time for v1 (small, and it keeps the app offline-capable on a shop floor with bad Wi-Fi).
- Model proxy: one serverless function, rate-limited, image and text endpoints. Key in environment.
- Pipeline runs on a laptop; never deployed.
- Analytics: session timing exported locally; no third-party analytics in v1.

## 10. Sequencing (maps to the execution plan)

1. `/packages/schemas` and `/packages/core` with the A10VSO grammar and golden tests. Ugly CLI to decode a code. **This is usable on the bench on day one.**
2. `/packages/pipeline` steps 1, 2, and 5. Re-derive the A10VSO grammar through the pipeline and diff against the hand-built one; this is the pipeline's own acceptance test.
3. Public decoder page (entry screen + decode strip only).
4. BOM, kits, diagram, three screens, fail-narrow. A10VSO is `piecePart`.
5. Rexroth 4WE 6X through the pipeline: second code shape, `valveService` paradigm, first `safetyCritical` position. This is the generalization proof.
6. Vickers V10 promoted from prototype to curated: `cartridgeKit` paradigm, kit-led resolved screen.
7. Runtime OCR behind the proxy.
8. Series 90 as the parser stress test (code length, revision handling) once the pipeline is fast.

## 11. Open technical questions

1. **Expression language limits.** Do we need arithmetic beyond `attr` comparisons? Proposal: no until a real BOM demands it.
2. **Diagram per variant.** Some families have different exploded views by control type. Proposal: `diagram.svg` plus optional `diagrams/<variantId>.svg` selected by an `Expr`.
3. **Source storage.** Whether manufacturer PDFs can be committed or must be referenced by URL only. Decide per source; schema supports both. Unofficial hosting sites are never a committed source; they may be a locator note pointing to the official document id.
4. **When to add a backend.** Trigger: second concurrent user, or the concierge needs shared packet storage. Not before.
5. **Fact store implementation.** In-memory index vs. DataScript from day one. Proposal: index first; switch when a query needs joins across more than two entity types.
6. **Canonical attribute vocabulary.** Needed for v2 transpile; v1 must populate `grammar.canonical` for each family even though nothing reads it yet, or the vocabulary will diverge per family.

*Settled in v0.2:* grammar versioning (one directory per family-revision with `supersedes`); implementation language decision rule (§1.1).
