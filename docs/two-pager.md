# Hydraulic Component Resolution System — Two-Pager

*Pre-PRD framing. Purpose: agree on what we're building and why before we specify it.*

---

## 1. The problem, stated precisely

A failed hydraulic component arrives on a bench. The technician needs, in order: what it is, what's inside it, which parts fix it, and how to get those parts or an equivalent unit. Today that path runs through memory, datasheet PDFs, distributor phone calls, and rep relationships. It works, but it's slow, it lives in one person's head, and it doesn't compound.

The problem is not *recognition*. Any experienced tech can tell an A10VSO from a PVB across the room. The problem is *resolution*: getting from that recognition to a verified, orderable part number for this specific variant. Resolution is hard because the variant space is enormous (a single Rexroth series has more legal ordering codes than anyone could memorize) and because the information that disambiguates variants is scattered across sources with different access rules.

**The north-star metric is minutes from component-on-counter to verified part number.** Everything else is instrumental.

## 2. Three framing commitments

These are the ideas the product is built around. Each one rules things out, which is the point.

**The photograph is evidence, not a primary key.** A casting photo constrains the family. A nameplate photo yields a code. Neither is an identifier by itself. The correct model is *evidence accumulation*: every input (photo, OCR'd nameplate, code fragment, spline count, port pattern, size stamp) is a constraint that shrinks a candidate set. Resolution is the moment the candidate set collapses to one. This gives us the fail-narrow behavior for free: if the set has more than one member, the system doesn't guess, it asks for the single observation that would split the set. The system is never wrong; it is sometimes not yet done.

**Model codes are programming languages.** `A10VSO 71 DFR1/31R-PPA12N00` is a sentence in a formal grammar with positional tokens, a type system (some values are only legal in combination with others), and a well-defined semantics (each token maps to a physical attribute). So we treat it that way: a tokenizer and parser per family, a grammar expressed as data rather than code, an AST as the canonical representation of a unit, and error recovery for partial input. The grammar runs both directions: parse a code into a spec, or pretty-print a spec into an orderable code for a replacement. Adding a manufacturer is writing a grammar file, not writing software.

**The exploded diagram is a first-class interface.** It is not an illustration; it's the shared mental model between the technician and the system, and it should be the primary navigation surface. Every callout on the diagram is a node linked to a BOM line, and every BOM line carries an applicability predicate over the AST ("this seal kit applies when seal material = V and shaft = S"). Click a part, get the part number *for this code*. Point at what's broken, get the parts list. The diagram is also how the system asks its fail-narrow questions: "count the splines here."

## 3. The opportunity

- **OEM configurators run the wrong direction.** Rexroth, Parker, and Danfoss all publish spec → code tools for buying new. None run code → parts for repair, none work across manufacturers, and none will ever tell you the aftermarket equivalent. This gap is structural, not a feature they forgot.
- **The valuable data is unwritten.** Grammar and service procedures are mostly public. Parts lists are partly gated. Cross-references and aftermarket equivalents exist only as tribal knowledge. The moat is curating layers 1–3 into structured form and being the place layer 4 gets written down for the first time.
- **The buyer ladder is clear.** First user: our own bench, value measured in hours. Second: independent repair shops. Third, and most interesting: the distributor counter, which answers "what is this and what do I need?" all day from memory.
- **Narrow and deep wins.** The 15–25 series a real shop sees cover the large majority of bench time. Full coverage of hydraulics is a catalog; full resolution of 20 series is a product.

## 4. What Claude is actually for here

Split the system into two times of day.

**Authoring time (Claude is the curation copilot).** Claude is excellent at turning a datasheet PDF into a draft grammar JSON, extracting a parts table from a service manual into BOM rows with item numbers, proposing applicability predicates, and drafting discriminator questions for the no-nameplate case. Every output is a *draft with provenance* (source document, page, extraction date) that a human validates before it enters the curated tables. This is where the labor is, and Claude collapses it by an order of magnitude.

**Runtime (Claude is an evidence interpreter, never the resolver).** Reading a nameplate photo into a code string. Turning a tech's freeform description ("splined shaft, SAE B flange, rear ports") into structured evidence. Explaining a resolution in plain language. Suggesting what to check next. The resolver itself stays a pure, deterministic function over the curated grammar, testable against golden cases from the datasheet. Claude proposes; the grammar disposes.

This split is also the safety argument: the model can be wrong about a blurry photo, and the system will still never emit a part number the grammar didn't produce.

## 5. How we build: collapse the loop

The goal is a single artifact where ideation, prototyping, and validation are the same motion. Concretely:

- **Grammar as schema.** Define each family's grammar in a Zod (or equivalent) schema. One definition yields validation, TypeScript types, documentation, and the UI's field labels. No parallel representations to drift.
- **Data-driven parser.** A small tokenizer/parser that reads the grammar JSON and produces an AST. Family-specific behavior lives entirely in data. Partial parses return an AST with holes, not an error.
- **Golden tests from the source.** Every example code printed in a datasheet becomes a test case. Adding a family means the tests exist before the UI does.
- **BOM as predicates.** Each BOM line is `{itemNo, partNo, description, appliesWhen: (ast) => boolean}`. The exploded view is an SVG whose callouts carry item numbers; the UI joins diagram, BOM, and AST at render time.
- **Curation pipeline.** Datasheet → Claude extraction → draft JSON with provenance → human review → merged → tests pass → UI renders the new family with zero code changes.
- **Boring, fast stack.** Vite + React + TypeScript, Tailwind for layout, SVG for diagrams, JSON files for data until a database earns its place. Single-page, local-first. The prototype and the product share a codebase from day one.
- **RepairPacket as the unit.** The output of resolution is one packet: AST, human-readable spec, applicable BOM, kits, procedure references, replacement code, sourcing options, and provenance for every claim. Progress is counted in validated packets, not shipped screens.

## 6. Risks and what we refuse to do

- **Scope drift into recognition.** Computer vision on castings is seductive and low-value. Camera work is nameplate OCR only until the resolver is proven.
- **Invented data.** No part number, no time-savings figure, no cross-reference enters the product without provenance. Placeholders are marked as placeholders in the UI.
- **Gated data.** Where parts lists are distributor-only, we don't republish them; we store our own validated observations and cite where the source lives.
- **Curation cost.** The moat is expensive to build. The mitigation is the pipeline in §5 and the 30-day bench log that tells us which series deserve the work.

## 7. Decisions the PRD must make

1. The named series list for v1, tagged by data-provenance layer.
2. What "sourced" means at launch (OEM only vs. aftermarket and shelf stock).
3. The evidence schema: what observations the system can accept and how each one constrains candidates.
4. The RepairPacket schema, versioned, with provenance fields mandatory.
5. Which family goes second, chosen to stress the grammar engine (a different code shape than Rexroth).
6. The three mobile screens (entry, resolving, resolved) and what the diagram does on each.
7. How the 30-day baseline log is captured and how it feeds the north-star metric.
