# PRD — Hydraulic Component Resolution System

**Status:** Draft v0.2 · **Owner:** Z · **Audience:** engineering team
**Companion docs:** Two-pager (framing), TDD v0.2, Execution plan (to follow)
**v0.2 changes:** repair paradigm per family; safety-critical positions; grammar versioning per revision; competitive landscape; cross-family transpile (v2); second family = Rexroth 4WE; numbers policy; offline as a requirement.

---

## 0. The one-paragraph version for developers

Hydraulic pumps, motors, and valves carry a model code on their nameplate. That code is a sentence in a manufacturer-specific formal grammar: every token encodes a physical attribute (displacement, control type, shaft, ports, seals, series revision). We are building a **compiler for those codes**. The front end parses a code into an AST. The back end links the AST to a parts breakdown, where each part has an applicability predicate over the AST, and renders the result on an interactive exploded diagram. When the code is incomplete, the system runs as a **constraint solver**: every piece of evidence (nameplate OCR, spline count, port pattern, casting photo) narrows a candidate set, and the system asks for the one observation that splits the remaining candidates rather than guessing. The output is a **RepairPacket**: a verified, provenance-tagged bundle of spec, parts, kits, procedure references, and replacement code. The grammar is data, not code. Adding a manufacturer is adding a file. LLMs are used to *author* the data and to *interpret evidence*, never to produce a part number.

## 1. Problem

A failed component arrives on a repair bench. Getting from "that thing" to a verified, orderable part number today means memory, datasheet PDFs, distributor calls, and rep relationships. The information exists but is scattered, partly gated, and partly unwritten. The bottleneck is not identifying the family (an experienced tech does that on sight); it is **resolving the exact variant** within a family whose legal code space runs to thousands of combinations.

**North-star metric:** minutes from component-on-counter to verified part number.

### 1.1 Competitive landscape

Every shipping app in this category is about external fluid conveyance or shop location, not internal repair:

| Tool | What it does | Why it doesn't solve this |
|---|---|---|
| Parker FittingFinder | Configures tube fittings and adapters by thread standard | External plumbing only |
| Danfoss Hose & Fitting Navigator | Hose/fitting selection with competitor cross-reference | External plumbing only |
| RYCO Thread ID Mate | Identifies threads and connectors | Connection interfaces only |
| CRC Distribution Parts Finder | Submit a photo, a human rep replies | Manual, human latency, cylinders/seals focus |
| HydraFind | Geolocates repair shops and suppliers | Directory; no technical content |
| OEM configurators (Rexroth, Parker, Danfoss) | Spec → orderable code for new units | One direction, one brand, no repair data |

No product runs code → internal parts breakdown, across manufacturers, with provenance. That is the gap.

### 1.2 Numbers policy

Time-savings, ROI, and pricing figures from third-party research are not used in this document, the pitch, or the product. The only quantitative claims we make come from our own bench log and session timing (§10). Until the log produces them, the pitch has a metric definition and no number.

## 2. Goals and non-goals

**Goals (v1)**
- Resolve a full or partial model code for each supported family into a RepairPacket, deterministically, with provenance on every claim.
- Never emit a wrong part number. When evidence is insufficient, return a narrowed candidate set and a next question.
- Make the exploded diagram the primary navigation surface: part → number, and "what's broken" → parts list.
- Support the inverse operation: spec → orderable replacement code.
- Make adding a family a data task with zero application code changes.
- Lead the resolved screen with the right thing for the family's repair paradigm: a piece-part BOM for piston pumps, a single cartridge kit for vane pumps, a replace-unit recommendation for small gear pumps, coil/spool/seal service for valves.
- Work fully offline for resolution and packet viewing; only model-assisted features require connectivity.

**Non-goals (v1)**
- Computer-vision recognition of castings or silhouette matching against CAD data. Camera use is nameplate OCR only.
- Visual wear or damage assessment from photos ("is this valve plate rebuildable?"). Not shipped without validation far beyond what exists today.
- Broad catalog coverage. v1 is the named series list in §9, nothing else.
- Inventory management, quoting, invoicing, ERP integration, or e-commerce.
- Scraping OEM or distributor portals. Data enters through the curation pipeline with provenance or not at all.
- Republishing distributor-gated parts lists.

## 3. Users and jobs to be done

| User | Job | Success looks like |
|---|---|---|
| Bench technician (v1 primary, initially Z) | Unit on counter → parts needed to rebuild | Verified kit + part numbers in under N minutes (N from baseline log) |
| Shop owner / estimator | Rebuild vs. replace decision | Replacement code and sourcing options alongside rebuild BOM |
| Distributor counter (v2) | Answer "what is this, what do I need?" calls | Same packet, sourced from the caller's photo |

## 4. Core concepts (the shared vocabulary)

These terms are used in the UI, the code, and the data. Do not introduce synonyms.

- **Family** — A manufacturer series at a specific revision, with one grammar, e.g. Rexroth A10VSO Series 31, Rexroth 4WE 6X, Vickers V10. A new series revision is a new family file that `supersedes` the old one, because token meanings and parts change between revisions.
- **Repair paradigm** — What "resolved" means for this family: `piecePart` (exploded BOM), `cartridgeKit` (one kit number), `replaceUnit` (recommend replacement, show replacement code), or `valveService` (coil, spool, seal kit). Declared per family; drives the resolved screen.
- **Grammar** — The formal definition of a family's model code: ordered positions, each with legal tokens, semantics, and cross-position constraints. Stored as data. Positions can be marked **safety-critical** (e.g. a directional valve's spool symbol, which determines behavior on power loss); these are always resolved before a packet is issued, whether or not a BOM line references them.
- **Code** — The string on the nameplate, e.g. `A10VSO 71 DFR1/31R-PPA12N00` (structure per the family datasheet).
- **AST** — The parsed code: a typed record of attributes. May contain **holes** for unparsed positions.
- **Evidence** — Any observation that constrains the AST: OCR'd code text, a code fragment, a measurement, a visual attribute, a casting-level family guess. Each evidence item has a source, a confidence, and a mapping to AST constraints.
- **Candidate set** — The set of ASTs consistent with all evidence so far. Resolution = candidate set of size 1.
- **Discriminator** — A physical observation that partitions a candidate set, with instructions for how to take it ("count spline teeth on the drive shaft"). Stored per family.
- **BOM line** — `{itemNo, partNo, description, qty, appliesWhen(ast), provenance}`. The predicate selects which lines apply to a given AST.
- **Exploded view** — An SVG of the family with callouts keyed to item numbers. One per family (or per major variant).
- **Kit** — A named grouping of BOM lines (seal kit, rotating group), itself with a part number and predicate.
- **RepairPacket** — The versioned output: `{ast, spec, bom, kits, procedures, replacementCode, sourcing, provenance, evidenceTrail}`.
- **Provenance** — `{sourceDoc, page/section, extractedBy (human|model), validatedBy, date}`. Mandatory on grammar entries, BOM lines, kits, and cross-references. Placeholder data carries `provenance.status = "placeholder"` and renders visibly as such. Internally, curated data is stored as immutable facts with provenance attached to each assertion, so "who said this, from where, and when" is a query rather than a field (see TDD §3).

## 5. User flows

Three screens. The diagram is present on all three.

**5.1 Entry**
- Inputs: type a code; paste; photograph nameplate (OCR → code text, shown for confirmation); or start from a family chip and add evidence manually.
- Preset chips for supported families.
- Every input becomes an evidence item. Nothing is a primary key.

**5.2 Resolving**
- Live decode strip: the code rendered as labeled segments, parsed positions filled, holes highlighted.
- Candidate-set counter ("3 variants remain").
- The next discriminator, with its instruction, and the diagram zoomed to where the observation is taken.
- Evidence trail visible and editable (remove an observation, set recomputes).
- Exit condition: candidate set = 1, or user accepts a partial packet explicitly marked partial.

**5.3 Resolved**
- Layout leads with what the family's repair paradigm needs: `piecePart` leads with the exploded view and BOM; `cartridgeKit` leads with the kit number and its contents; `replaceUnit` leads with the replacement code and sourcing; `valveService` leads with spool, coil, and seal kit with the spool's safety note.
- Human-readable spec derived from the AST.
- Exploded view with only applicable callouts active; tap a callout → part number, qty, provenance.
- Ask-the-manual (connectivity required, post-resolution only): conversational questions against the family's service literature ("torque for the valve plate screws"), answered with a citation to the source section. Never used as evidence.
- "Mark failed parts" mode: tap parts → generated parts list.
- Kits section: applicable seal kit and major assemblies.
- Procedure references (link to service literature section).
- Replacement code (pretty-printed from AST) and sourcing options.
- Export packet (JSON + printable).

**5.4 No-nameplate path**
- Start from a family chip. The system loads that family's discriminators and asks the highest-information one first. Same resolving screen; evidence is all manual.

## 6. Functional requirements

| ID | Requirement |
|---|---|
| F1 | Parse a full code for any supported family into an AST with zero holes and no ambiguity. |
| F2 | Parse a partial or malformed code into an AST with holes; report the position and the legal tokens for each hole. |
| F3 | Enforce cross-position constraints from the grammar; illegal combinations are surfaced, never silently accepted. |
| F4 | Maintain a candidate set from evidence; expose its size and the discriminator that best splits it. |
| F5 | Select BOM lines and kits by evaluating predicates against the AST. |
| F6 | Render the exploded view with callouts joined to BOM lines; support tap-to-inspect and mark-failed. |
| F7 | Pretty-print an AST to a valid, orderable code for the same family. |
| F8 | Produce a RepairPacket with provenance on every claim and a visible partial/placeholder state. |
| F9 | OCR a nameplate photo to code text with a confirmation step before it becomes evidence. |
| F10 | Add a family by adding grammar, BOM, diagram, and discriminator files; no application code changes. |
| F11 | Every example code in a family's datasheet is a passing golden test. |
| F12 | Record time-to-resolution per session for the north-star metric. |
| F13 | Resolve every safety-critical position before issuing a packet with `status: "resolved"`. |
| F14 | Present the resolved screen according to the family's repair paradigm. |
| F15 | Resolution, packet viewing, and export work with no network connection. |
| F16 | A family revision supersedes its predecessor; codes from the old revision resolve against the old grammar and the packet says which revision was used. |

### 6.1 v2: cross-family transpile

Because the AST carries canonical physical attributes (displacement in cc, rotation, mount standard, shaft type, control class) rather than only manufacturer tokens, a resolved unit in one family can be printed into another family's grammar: parse a legacy Vickers PVB, emit the closest modern equivalent's orderable code, and list the attributes that did not map cleanly. This is the replace-unit path across brands. It requires a canonical attribute vocabulary shared by all grammars, which v1 establishes but does not exploit. Not in v1.

## 7. Data model (sketch)

```ts
type Grammar = {
  family: string; version: string; provenance: Provenance;
  positions: Position[];               // ordered
  constraints: Constraint[];           // cross-position legality
  examples: string[];                  // golden tests, from the datasheet
};
type Position = {
  id: string; label: string;
  tokens: { value: string; meaning: string; attrs: Record<string, unknown> }[];
  separatorBefore?: string; optional?: boolean;
};
type Ast = Record<PositionId, Token | Hole>;
type Evidence = { kind: string; value: unknown; confidence: number;
                  source: "ocr"|"manual"|"model"; constrains: (ast: Ast) => boolean };
type BomLine = { itemNo: string; partNo: string; desc: string; qty: number;
                 appliesWhen: Predicate; provenance: Provenance };
type Discriminator = { id: string; question: string; howTo: string;
                       diagramAnchor: string; splits: (ast: Ast) => string };
type RepairPacket = { family; ast; spec; bom; kits; procedures;
                     replacementCode; sourcing; evidenceTrail; provenance; status: "resolved"|"partial" };
```

Predicates are stored as a small declarative expression language over AST attributes (not JS functions) so they stay data and can be authored by non-developers and by the curation pipeline.

## 8. Architecture

- **Resolver core** — Pure TypeScript: `parse(grammar, code) → Ast`, `narrow(candidates, evidence) → candidates`, `select(bom, ast) → BomLine[]`, `print(grammar, ast) → code`. No I/O, no UI, 100% unit-testable, golden tests from datasheets.
- **Data** — JSON per family (`grammar.json`, `bom.json`, `discriminators.json`, `diagram.svg`). Validated at build time against schemas (Zod). Schema = validation = types = docs.
- **UI** — Vite + React + TypeScript, Tailwind, SVG diagrams with `data-item` attributes for callouts. Local-first single page; no backend required for v1.
- **Model integration, runtime** — Nameplate OCR; freeform evidence → structured evidence; plain-language explanation of a packet. All model output enters as evidence with `source: "model"` and a confidence; none of it bypasses the resolver.
- **Model integration, authoring** — The curation pipeline (§9). Model drafts, human validates, provenance recorded.
- **Storage** — Sessions and packets in local JSON; persistence layer chosen when multi-user is needed.

## 9. Curation pipeline and v1 scope

**Pipeline:** datasheet/service manual PDF → model extraction to draft `grammar.json` / `bom.json` with per-entry provenance → human review UI (diff, accept, annotate) → merge → golden tests → UI renders. Target: a new family in days, not weeks.

**v1 family list (to be finalized by Z from the 30-day bench log):**

| Family | Status | Grammar source | Parts data | Notes |
|---|---|---|---|---|
| Rexroth A10VSO /31 | Confirmed; grammar prototyped | RE 92711 / 2021-05-17 (RE-A 92711 04.2017) | gated → self-curated | First family; paradigm `piecePart`; BOM placeholders until curated from catalog |
| Rexroth 4WE 6X (NG6 directional valve) | Second engineering family | RE 23178 / 2013-06 | gated (complete-valve material nos. public) | Public grammar, very high volume, different code shape, paradigm `valveService`, safety-critical spool position |
| Char-Lynn 2000 series | Third family (post-audit) | BC453983407117 + parts AX456267232683 (public) | **public** | Paradigm `piecePart`; design codes 003/004/005 → revision handling on real data |
| Vickers VQ | Kit-paradigm family (post-audit) | BC440576379238 + AX438768117869 (public) | public | Paradigm `cartridgeKit`; replaces V10, whose parts PDFs are off-domain |
| Danfoss/Sundstrand Series 90 | Proposed parser stress test | TBD | TBD | Long code, many positions, revision-sensitive parts (documented gasket changes) |
| *Remaining families to ~15–25* | **TBD — from bench log and concierge** | | | Tag each by provenance layer before committing |

Selection rule: high bench volume × public grammar × public or self-curated parts data. Sequence: A10VSO proves the engine; 4WE proves a second paradigm and a different code shape; V10 proves kit-led resolution; Series 90 stresses parser length and revision handling. Everything after that is chosen by what the log and concierge show up.

## 10. Metrics

- **North star:** median minutes from session start to resolved packet, vs. the 30-day manual baseline.
- **Resolution rate:** share of sessions ending resolved vs. partial.
- **Correctness:** zero incorrect part numbers in validated packets (audited).
- **Fail-narrow efficiency:** median number of discriminator questions in no-nameplate sessions.
- **Coverage:** validated packets per family; families with all golden tests passing.
- **Curation velocity:** hours from PDF to merged family.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Scope drift toward image recognition | Non-goal in v1; camera = nameplate OCR only |
| Invented or stale data | Mandatory provenance; placeholder state renders visibly; grammars verified against current datasheet editions |
| Gated parts lists | Store own validated observations with source citation; do not republish |
| Curation cost | Pipeline + prioritization from bench log; count progress in packets |
| Grammar edge cases (regional variants, revisions) | One grammar per (family, revision) with `supersedes`; service bulletins are a provenance source |
| Borrowed numbers leaking into the pitch | Numbers policy (§1.2); only log-derived figures are quotable |
| Unofficial source material (e.g. manuals hosted on document-sharing sites) | Cite where the source lives; store our own validated observations; never republish |
| Safety-critical misresolution (wrong spool, wrong rotation) | `safetyCritical` positions must be determined before a packet is issued |

## 12. Open questions

1. Exact v1 family list beyond the four named in §9.
2. Definition of "sourced" at launch: OEM only, or aftermarket cross-refs and shelf stock.
3. Predicate expression language: how expressive before it stops being data.
4. Diagram production: redraw from service literature vs. license vs. trace; one per family or per major variant.
5. Baseline log capture method for the north-star metric.
6. Multi-user and sync timing.
7. Implementation language (see TDD §1.1): the decision rule is settled, the answer depends on Z's current fluency.

---

## Appendix A — Explaining this to developers

**The five-minute talk track**

1. *Start with the artifact, not the industry.* Put a nameplate on the screen. "This string is a program. Every token means something physical. Here's the grammar." Developers get it instantly when it's framed as a DSL.
2. *Name the analogy stack.* Parser → AST → predicates → render. It's a compiler front end plus a very small constraint solver. Nothing exotic.
3. *Say what's hard.* Not the code. The data. The grammar tables are the crown jewel and the labor. The engineering job is to make the data cheap to author, impossible to drift, and trivially testable.
4. *Say what the diagram is.* Not an image. A view over a join between SVG callouts, BOM lines, and the AST. Same data model, different projection.
5. *Say where the model is and isn't.* "Claude writes the first draft of every table and reads blurry nameplates. Claude never picks a part number. The resolver is a pure function you can unit test against the manufacturer's own examples."

**Analogies that land**
- Model code : grammar :: source code : language spec.
- Candidate set narrowing :: a package version resolver satisfying constraints.
- BOM predicates :: feature flags evaluated against a config object.
- RepairPacket :: a build artifact with a lockfile and an SBOM.
- Provenance :: git blame for every row, stored as immutable facts rather than mutable fields.
- Safety-critical positions :: required fields the type checker won't let you omit. The valve spool example: swap one letter and a suspended load can drop on power loss. That's why the system refuses to guess.
- Cross-family replacement (v2) :: transpiling. Parse in one grammar, print in another, report what didn't map.

**Objections you will hear, and answers**
- *"Why not just use an LLM to read the datasheet at runtime?"* Because a wrong part number costs a day and a customer. Determinism is the product. The LLM authors the table once; the table answers a million times.
- *"Why not train a vision model on pump photos?"* Recognition is the easy, low-value half. A casting photo can't tell you seal material or control type. Nameplate OCR gets 90% of the camera value for 5% of the work.
- *"Isn't this just a lookup table?"* Yes, in the way a compiler is just a lookup table. Cross-position constraints, partial parsing, evidence narrowing, and bidirectional printing are what make it useful instead of a spreadsheet.
- *"How do you add Parker?"* Write `parker-pv.grammar.json`, `bom.json`, `discriminators.json`, drop in the SVG, run the golden tests. No code.

**What we are not building (say it out loud)**
A catalog. A recognition app. An inventory system. A general hydraulics encyclopedia.
