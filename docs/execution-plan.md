# Execution Plan — Hydraulic Component Resolution System

**Status:** Draft v0.1 · **Companions:** PRD v0.2, TDD v0.2
**Horizon:** ~13 weeks, sized to a YC batch. Weeks are relative to a start date, not calendar.
**Language assumption:** TypeScript per TDD §1.1 unless overridden at Spike 0.1.

---

## 0. Sequencing principles

The order below is not arbitrary. Each choice follows from one of these:

1. **Bench-usable before beautiful.** The engine is used on real units from the end of Stage 1, ugly. Every later stage improves something already in use.
2. **The pipeline before the second family.** Curation is the flywheel; the pipeline is built and proven on family one before family two exists, so family two is the pipeline's first real customer.
3. **Launch before resolution.** The public decoder page ships before BOM and diagrams, because it's the demand instrument and it only needs `parse`.
4. **One new dimension per stage.** Stage 4 adds resolution depth on one family. Stage 5 adds breadth (paradigms, code shapes) with resolution held constant. Never both at once.
5. **Models last.** Every model-assisted feature sits on top of a working deterministic path. If Stage 6 slips, the product still ships.
6. **The non-code track never pauses.** Log and concierge run from day one and feed every scoping decision.

Every stage ends with something demoable and a number. Every sprint has an exit criterion that is a test or an artifact, not a feeling.

---

## Stage 0 — Foundations (Week 0–1)

**Goal:** Nothing to build on is missing; the validation track is live.

**Spike 0.1 — Language commit. DONE: TypeScript.** Recorded in TDD §1.1. Not revisited.

**Spike 0.2 — Source audit (2 days).** For A10VSO/31, 4WE 6X, V10, Series 90: locate the official datasheet and service literature, record document ids and editions, tag each of the four data layers (grammar, procedure, parts, cross-ref) as public / gated / self-curated. Output: `docs/sources.md`. This is the first real instance of the provenance discipline and it settles which families are actually buildable.

**Sprint 0.3 — Skeleton (3 days).**
- Monorepo, workspaces, TS config, Vitest, CI running schema validation and tests on every push.
- `/packages/schemas`: `Family`, `Provenance`, `Grammar`, `Position`, `Token`, `Constraint`, `Expr`, `BomLine`, `Kit`, `Discriminator`, `Procedure`, `Evidence`, `RepairPacket`. Zod, with the `safetyCritical`, `repairParadigm`, `supersedes`, and `canonical` fields from TDD v0.2.
- One fixture family (`fixture-tiny`) with a five-position grammar, used by all UI and paradigm tests forever.
- Exit: `pnpm test` green with schema round-trip tests on the fixture.

**Parallel track starts:**
- Bench log begins (paper or a spreadsheet): date, family, nameplate readable Y/N, minutes to confirmed part number, method used.
- Concierge begins: three to five contacts told "text me a nameplate, I'll send back the kit." Every request logged with family and turnaround.

---

## Stage 1 — Engine (Week 1–3)

**Goal:** A pure resolver that decodes A10VSO/31 and is used on the bench.

**Sprint 1.1 — Parse and print (4 days).**
- Grammar-driven tokenizer/parser with holes and resync; `print`; normalization rules.
- `rexroth-a10vso-31/grammar.json` hand-authored from the datasheet, every token with provenance, every datasheet example in `examples[]`.
- Exit: all golden codes parse with zero diagnostics; `parse∘print` and `print∘parse` round-trip on all goldens and on 1,000 generated legal ASTs.

**Sprint 1.2 — Expressions, constraints, narrowing (4 days).**
- Three-valued `Expr` evaluator. Constraint propagation to fixed point. `narrow` over an evidence array with domains per hole. `candidateCount`.
- Cross-position constraints for A10VSO entered from the datasheet with provenance.
- Exit: scripted narrowing tests with expected candidate counts at each step; constraint tests with positive and negative cases each.

**Spike 1.3 — Fact store (1 day).** Compile the family directory into `Fact[]`; implement `factsBy(e)`, `factsBy(a,v)`, `provenanceOf(e)`. Decide whether the index is enough or DataScript is warranted. Output: decision note in TDD §11.

**Sprint 1.4 — Bench CLI (2 days).**
- `resolve decode "<code>"` prints the decode strip as text, diagnostics, and candidate count. No BOM yet.
- Exit: used on at least five real units; log gains a "with tool" column.

**Stage 1 demo:** a terminal decoding a real nameplate string into thirteen labeled positions, with a deliberately mangled code showing holes and legal tokens.

---

## Stage 2 — Curation pipeline (Week 3–5)

**Goal:** A family can go from PDF to validated, tested data in days, with a human in the loop.

**Sprint 2.1 — Extract-grammar (4 days).**
- CLI: PDF section → model → draft `grammar.json`, per-token provenance (page/table), `status: "draft"`. Schema-validated on return; invalid output retried with errors appended. Request/response logged.
- **Acceptance test:** re-derive A10VSO/31 through the pipeline and diff against the hand-built grammar from Sprint 1.1. Every discrepancy is either a pipeline bug or a hand-authoring bug; both get fixed. This is the pipeline's proof.
- Exit: diff is empty or every difference is explained and resolved.

**Sprint 2.2 — Extract-BOM and kits (4 days).**
- CLI: parts table → draft `bom.json` and `kits.json` with item numbers, part numbers, descriptions, and proposed `appliesWhen` expressions using the grammar's position ids.
- A10VSO/31 BOM and seal kit entered. Any part number whose source is gated is entered as `placeholder` with a locator note, never as a value.
- Exit: BOM validates; `select` on every golden AST returns a non-empty applicable set with zero `unknown` lines.

**Sprint 2.3 — Review UI, minimal (3 days).**
- Route `/review/<family>` in the web app: draft vs. current, per-row accept / edit / reject, sets `validatedBy/At`, writes merged files. Ugly is fine; this is an internal tool.
- Exit: A10VSO grammar and BOM fully `validated` through the UI, not by hand-editing JSON.

**Stage 2 demo:** a PDF goes in, a diff appears, a human clicks accept, tests pass, the CLI decodes with part numbers. Time it. That number is the first curation-velocity figure.

---

## Stage 3 — Launch (Week 5–6)

**Goal:** A public artifact that produces demand data.

**Sprint 3.1 — Decoder page (4 days).**
- Entry screen and decode strip only. Type or paste a code, see labeled positions, holes, legal tokens, and the human-readable spec. Preset chips. Static deploy.
- Opt-in capture of submitted codes (family and code only, no PII) to a simple endpoint or form, for demand-by-family data.
- A "send us a photo and we'll resolve it" link into the concierge.
- Exit: live URL; first external code submitted.

**Sprint 3.2 — Share (2 days).** Post it where techs are. Track submissions by family for the rest of the plan.

**Stage 3 demo:** the URL. Plus the first week of submissions by family.

---

## Stage 4 — Resolution (Week 6–9)

**Goal:** The full component-on-counter → packet loop on A10VSO, including no-nameplate, offline, timed.

**Spike 4.1 — Diagram production (2 days).** Establish the SVG contract end to end: trace an exploded view in Figma with `item-<n>` ids, export, load, join to BOM. Output: a repeatable recipe in `docs/diagrams.md` and the A10VSO diagram.

**Sprint 4.2 — Resolved screen, piecePart (4 days).**
- Exploded view with active callouts, tap-to-inspect with provenance, mark-failed → parts list, kits section, procedure references, replacement code, packet export (JSON + print).
- Placeholder and draft treatments visible.
- Exit: a real A10VSO resolved end to end on the bench; packet exported.

**Sprint 4.3 — Fail-narrow (4 days).**
- Discriminators for A10VSO authored (Sprint 2-style pipeline draft, then reviewed): spline count, port pattern, flange, size stamp, control housing.
- Resolving screen: candidate counter, next discriminator with `howTo`, diagram zoom to anchor, evidence log with retraction.
- `nextDiscriminator` two-tier ranking (safety-critical first, then required-set reduction).
- Exit: a no-nameplate A10VSO resolved in ≤ N discriminator questions (N recorded, not targeted); safety tests pass on the fixture family.

**Sprint 4.4 — Sessions, timing, offline (3 days).**
- Dexie sessions, append-only evidence log, `startedAt`/`resolvedAt`, CSV export.
- PWA: data bundled and cached; resolution works in airplane mode.
- Exit: ten timed bench sessions logged; airplane-mode resolution verified.

**Stage 4 demo:** photograph-free live resolution of a real unit, then a no-nameplate unit narrowed by two questions on the diagram. First before/after minutes from the log.

---

## Stage 5 — Generalization (Week 9–11)

**Goal:** Prove the engine and the pipeline are family-agnostic, across paradigms.

**Sprint 5.1 — Rexroth 4WE 6X (5 days).**
- Through the pipeline: grammar, BOM (coil, spool, seal kit), discriminators, diagram. `repairParadigm: valveService`. Spool position `safetyCritical`.
- Resolved-screen layout for `valveService`.
- Exit: golden tests green; safety test proves a packet cannot issue with an undetermined spool; one real valve resolved on the bench. Curation time recorded and compared with Stage 2.

**Sprint 5.2 — Char-Lynn 2000 series (3 days).** *(Replaces V10 after the source audit: grammar and parts list are both public on the manufacturer domain, with design codes 003/004/005 and explicit non-interchange notes.)*
- Through the pipeline from AX456267232683en-000101; `piecePart`; three revision directories linked by `supersedes`. This is the revision-handling proof on real data.
- Exit: golden tests green; a code from design 004 resolves against the 004 directory and the packet names it; zero placeholders in the packet.

**Sprint 5.2b — Vickers VQ (2 days, if time).** `cartridgeKit` from BC440576379238 + AX438768117869; kit-led resolved screen on real data.

**Sprint 5.3 — Paradigm tests and hardening (2 days).**
- Fixture families for `replaceUnit` and every paradigm; revision tests with a fake superseded family.
- Exit: paradigm and revision suites green.

**Stage 5 demo:** three families, three paradigms, one engine, no application code changed between them. Show the git log.

---

## Stage 6 — Model runtime (Week 11–12)

**Goal:** Camera and language on top of the deterministic path, never inside it.

**Sprint 6.1 — Proxy and nameplate OCR (3 days).**
- Serverless proxy with rate limiting. Photo → code text → confirmation field → `Evidence{source:"ocr"}`.
- Exit: ten real nameplate photos; record the read-correctly rate honestly. No preprocessing work unless the rate demands it.

**Sprint 6.2 — Freeform evidence and ask-the-manual (3 days).**
- "Splined shaft, SAE B, rear ports" → structured evidence constrained to the grammar's vocabulary, shown as suggestions.
- Ask-the-manual on a resolved packet, answers with locators.
- Exit: both features degrade to hidden offline; neither can write a fact or bypass `resolve`.

**Stage 6 demo:** phone photo of a greasy tag → decoded → diagram → part number with provenance. Ninety seconds.

---

## Stage 7 — Demo-day hardening (Week 12–13)

**Goal:** One metric, one moment, nothing invented.

- Metrics readout from the log: median minutes before vs. with tool, sessions, resolution rate, discriminator count in no-nameplate sessions, packets validated, families live, curation hours per family, concierge requests and paying users.
- Pitch script rewritten against those numbers only.
- Rehearsed live demo with a fallback recording.
- **If time:** Series 90 through the pipeline as the parser stress test (long code, revision-sensitive parts). It is the first thing cut.

---

## Parallel validation track (runs the whole horizon)

| Week | Log | Concierge | Scoping decision it feeds |
|---|---|---|---|
| 0–4 | Baseline: manual method only | Recruit 3–5; resolve by hand; charge | Family list beyond the four named |
| 4–6 | "With tool" column begins on A10VSO | Route decoder-page leads here | Whether valves or vane pumps dominate → may reorder Stage 5 |
| 6–9 | Timed sessions in-app | Continue; note which requests the tool could have handled | Families 5–8 for post-demo-day |
| 9–13 | Full metric set | Ask concierge users to try the app; note refusal reasons | Pricing signal; distributor-counter interest |

**Reordering triggers:** if by Week 6 concierge and decoder submissions show a family outside the named four dominating, it displaces V10 in Stage 5. If nameplate-unreadable share in the log exceeds expectations, Sprint 4.3 gets an extra discriminator pass before Stage 5.

---

## Cut order (if behind)

1. Series 90 stress test.
2. Ask-the-manual.
3. Freeform evidence.
4. V10 promotion (keep 4WE; it carries the safety story and the second paradigm).
5. Review UI polish (never the pipeline itself).

Never cut: the log, the concierge, the decoder page, golden tests, provenance.

**Demo packet rule (post-audit):** the packet shown on stage is one with zero placeholders. That is either a Danfoss family or A10VSO after its BOM has been curated from a catalog on the bench and human-validated. Decide by Week 9 which.

---

## Definition of done, per stage

| Stage | Demoable artifact | Number produced |
|---|---|---|
| 1 | CLI decode of a real code | Codes decoded on bench |
| 2 | PDF → validated family | Curation hours for family one |
| 3 | Public URL | Submissions by family per week |
| 4 | Bench resolution, offline, timed | Median minutes before vs. with tool |
| 5 | Three families, three paradigms | Curation hours for families two and three |
| 6 | Photo → packet | Nameplate read-correct rate |
| 7 | The pitch | All of the above, from the log |
