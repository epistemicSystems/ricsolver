# data/families — authoring a family

One directory per (family, revision): `familyId = manufacturer-series-revision`, e.g. `rexroth-a10vso-31`.
A new revision is a new directory whose `family.json` declares `supersedes`; grammars are never edited to
cover a new revision. `fixture-*` directories are synthetic families the tests run against — keep them tiny
and never make them resemble a real part number. They are excluded from the public decoder bundle by the
glob in `apps/decoder/src/data/families.ts`; the bench loads them like any other family.

| Fixture | Paradigm | What it exists to test |
|---|---|---|
| `fixture-tiny` | `piecePart` | Every UI test, the round-trip property, constraints, the diagram model |
| `fixture-vx-1` | `cartridgeKit` | Resolution stops when the *kit* predicate is decidable, with piece parts still holes |
| `fixture-gx-1` → `fixture-gx-2` | `replaceUnit` | The replacement code is the packet; and a fake lineage with a controlled revision diff |

`valveService` is carried by the real `rexroth-4we-6x`, so it has no fixture.

## Files

| File | Schema (`packages/schemas`) | Notes |
|---|---|---|
| `family.json` | `Family` | `repairParadigm` drives the resolved screen and what "resolved" requires |
| `grammar.json` | `Grammar` | positions in code order; `examples[]` are the golden tests; `canonical` maps positions to the shared attribute vocabulary |
| `bom.json`, `kits.json`, `procedures.json` | `BomLine[]`, `Kit[]`, `Procedure[]` | every line carries `appliesWhen` (three-valued `Expr`) and provenance |
| `discriminators.json` | `Discriminator[]` | `diagramAnchor` names an `anchor-<name>` in the diagram |
| `diagram.json` | `Diagram` | primitives along the shaft axis; `itemNo` joins the BOM — see `docs/diagrams.md`. `diagram.svg` is the hand-drawn fallback |
| `sources/` | — | source PDFs (gitignored) or a note with the official document id + locator, plus a `## Curation log` table of local timestamps — the curation-velocity metric reads it (`docs/pipeline-acceptance.md`) |
| `drafts/` | — | pipeline output awaiting review (gitignored) |

`pnpm validate` must pass before anything ships: schemas, `checkBundle` (every predicate references real positions/tokens, kits include real items), `checkDiagram` (callouts are BOM items, anchors match discriminators).

## Generated families

`danfoss-charlynn-2000-{003,004,005}` are emitted by `pnpm pipeline:charlynn-2000` from the tables transcribed in
`packages/pipeline/src/charlynn-2000.ts`; edit the generator, not the JSON, and re-run it. Each directory's
`sources/README.md` lists the documents, pages, and the misprints that were recorded rather than corrected.

Model-assisted drafts come from `pnpm pipeline:extract-grammar` / `pipeline:extract-bom` (source PDFs in
`sources/`, output under `drafts/`, request/response logs beside them). `pnpm pipeline:diff <familyId>`
compares drafts against the committed files; a `sources/extraction-hints.md` may carry the family's naming
conventions (position ids, attr spellings) — never values.

## Provenance rules

- Every token, constraint, BOM line, kit, procedure, and discriminator carries `provenance` — `sourceId` + `locator` ("p. 12, table 3"), `extractedBy`, `status`.
- `validated` requires `validatedBy` and `validatedAt` and means a human opened the on-domain document.
- Validation happens through `/review/<familyId>` (under `pnpm dev`) or `pnpm review:apply` — never by hand-editing
  JSON. Rejecting a row records a finding and leaves it `draft`; the fix goes into the generator (or the source data),
  which is re-run. Regeneration keeps `validated` provenance only for rows whose content is unchanged.
- Only manufacturer-domain documents are official. Record the exact edition and regional variant in `sourceId` (RE / RE-A / RE-E / RE-P differ). Distributor copies are locator notes at most.
- Gated part numbers (Rexroth spc portal, distributor lists) are entered as `status: "placeholder"` with a locator — never as a value, never republished.
- Nothing is invented: no part number, token, or cross-reference without a locator into a real document.

## Naming

- Position ids (`size`, `control`, `rot`, `seals`…) are the namespace every predicate references; renaming one is a migration.
- Mark `safetyCritical` positions (rotation, spool symbol): the resolver refuses a packet while they are holes.
- A type-code row printed "(without code)" is a token with `value: ""` on an `optional: true` position: absence is a determined value with its own meaning and provenance, never a hole. A position that is merely sometimes unprinted, meaning unknown, stays `optional` without an empty token.
- `separatorBefore` is the literal the header row prints before a box. A separator before a run of no-code boxes (Rexroth WE: `/` before spring return, `/` before the optional tail) is printed once, before the first box of the run that prints; `print` carries an absent token's separator forward. A code printed with its own glyph (`/62`, `= UR`) is that glyph as the separator plus the value.
- A data sheet that prints no complete code gets `examples: []` (`pipeline:extract-grammar … --allow-no-examples`) — never a code composed from the tables; the first golden is a bench unit's nameplate, recorded in `sources/README.md`.
- `sources/extraction-hints.md` may also say how to read the document's *notation* (a `.A`/`.B` suffix rule, which symbol variants a footnote covers) — that is structure, not data, and the review adjudicates what it produced.
- Token `attrs` hold physical values (`displacementCc: 71`) so `attr` predicates and the v2 transpile can read them.
- `normalize.punctuationOptional` says the punctuation in this family's codes belongs to the stamping
  machine, not the catalogue: a token then matches across whitespace a plate inserted (`N 00` for `N00`)
  and across a separator of its own the plate left out (`104 1044` for `104-1044`). Set it where a real
  plate has been seen to do that; it is a matching rule only — `print` still emits the catalogue's
  spelling, and the alphanumerics still have to match exactly, so it never widens what a position accepts
  as content. The four real families carry it; the fixtures deliberately do not, so both paths stay tested.
