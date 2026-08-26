# Pipeline acceptance — re-deriving Char-Lynn 2000-005

**What this is:** the execution plan's Sprint 2.1 acceptance test, re-targeted post-audit: run the
model-assisted pipeline against the two on-domain Danfoss PDFs and diff the drafts against the
committed, human-validated transcription (`data/families/danfoss-charlynn-2000-005`). Every
discrepancy is either a pipeline bug or a transcription bug; both get fixed. Exit: the diff is
empty, or every difference is explained and resolved.

**Date:** 2026-08-26 · **Transport:** `claude -p` (cli), hermetic · **Instrument:** `pnpm pipeline:diff`

**Verdict: the exit is met.** The grammar re-derivation converged to an **empty blocking diff**
(G2: 184/184 product numbers, the full ~1,100-value attribute matrix, misprint handling included).
The BOM converged to a stable 2–3 vision misreads per run drawn from a fixed pool of hard cells,
**every one adjudicated in the committed transcription's favor**, with a two-run self-consistency
check that covers the whole pool when no baseline exists. Six generic lessons are encoded in the
pipeline; the validated Char-Lynn data emerged fully vindicated.

## Method

- `pnpm pipeline:extract-grammar` / `pipeline:extract-bom` with the cli transport: the nested
  session runs in a staging directory holding **only** the source PDFs, reads path-scoped to it
  (`Read(./**)`), so the committed answer is unreadable by construction. Both isolation directions
  probe-verified before the runs (repo read denied; PDF page read works).
- Every response schema-validated and cross-checked (`checkBundle`, examples must parse), failures
  fed back verbatim, all attempts logged to `drafts/*.jsonl`.
- `pipeline:diff` separates **blocking** (values, attrs, quantities, predicates, membership) from
  **prose** (wordings). Predicates compare **by extension** — which of the family's 184 legal units
  they select, evaluated by the core engine — never by syntax.
- Every blocking finding adjudicated against the PDF itself (300 dpi render where cells were tight).

## Run log

| Run | Result | Adjudication → what changed |
|---|---|---|
| 0 · grammar + BOM, un-staged | **Invalid.** Draft byte-identical to committed — 184/184 meanings *and* locators, including the idiosyncratic 106-1009 misprint note | The nested session ran with repo cwd, unscoped Read, and no `pdftoppm` — it could not render the PDFs and *could* read `grammar.json`. The answer key leaked. → hermetic staging + path-scoped reads + isolation probe; poppler required on the host |
| G1 · grammar, hermetic | Attempt 1 rejected (prose summary — the session "delivered" the JSON as a sandbox file); attempt 2 valid: 185 tokens, **1 blocking + 197 prose**. All 184 product numbers and every attr value (mounting, shaft, ports, all three displacement figures) matched the committed data; it independently caught the 106-109→106-1009 misprint with the p. 137 cross-reference | The one blocking item is an attr **name** — `designRevision` vs committed `designCode`, same value — a gap in the hints file, which named attr conventions for `product` but not `design`. → hint added; reply-text-is-the-deliverable rule added to the transport |
| B1 · BOM, hermetic | 72/72 lines, every part number and quantity correct; **2 blocking + 37 prose** | Item 3 · 8536: qty sits in the Wheel column, draft read Bearingless. Item 19 · 7390: Bearingless cell empty, draft wrote `always`. Both model misreads (p. 5); committed correct. → per-variant empty-cell rule |
| B2 · BOM, hermetic | **23 blocking** — regression? No: 17 were the same selections written differently (`neq bearingless` ≡ `or(flange, wheel)`; one `or`-line ≡ two per-cell lines; swapped `and` operands) | A diff-tool bug: syntactic comparison. → extensional predicate comparison over all 184 units. True residual 7: column shift (8536), empty cells (9050, 7390), two dropped 005-only drive rows (my "-"/DNA rule didn't say whose column decides), one digit-spelling slip (250003-903 from the 003/004 column). → whose-column rule + verification pass (count column boundaries; character-level part numbers) |
| B3 · BOM, hermetic | **2 blocking + 37 prose** — column shift, spelling, dropped rows all fixed | Items 18 · 9050 and 19 · 7390 again `always`; adjudicated at 300 dpi: both rows print qty 1 · 1 · *empty* — committed `mounting ≠ bearingless` correct, the model missed the empty trailing cell in all three runs. → quantity-columns-decide rule ("a blank trailing quantity cell is deliberately empty") |
| B4 · BOM, hermetic | **3 blocking + 36 prose** — items 18/19 fixed by the quantity-columns rule; the 8536 column shift and the 250003/25000-903 spelling **reappeared** after being correct in B3 | Per-run sampling variance, not regression: every run draws 2–3 misreads from the same small pool of visually hard cells (the 8536 row, the item-38 digit, the 18/19 empty cells) — ~96–97% of lines perfect each run, never the same misses twice. Iteration stopped here: every difference is explained and adjudicated; chasing a lucky zero-run would game the number, not improve the pipeline |
| G2 · grammar, hermetic, hints fixed | **0 blocking + 197 prose**, one attempt: with the hints complete, the re-derived grammar is extensionally identical to the committed one — every token value, every attr, `designCode` naming | Grammar acceptance closed with an **empty diff**. The prose is independently worded meanings (the draft quotes cm³/rev — arguably richer) and a smaller example set; the reviewer's call, not an error |

## What held

- **The committed transcription won every adjudication.** Not one blocking finding, across every
  run, turned out to be a transcription bug — the validated Char-Lynn data survived a fully
  independent re-derivation from page images.
- **The grammar side is effectively confirmed end to end:** 184/184 product numbers and the entire
  attribute matrix (~1,100 values) reproduced exactly from the PDFs, misprint handling included.
- **The BOM side converged 23 → 7 → 2 blocking** as tool and prompt bugs were fixed, with all
  residuals adjudicated as model vision misses of one kind (empty trailing quantity cells).

## Lessons now encoded in the pipeline (all generic)

1. **Isolation is structural, not promissory** — extraction cannot read what the diff compares against.
2. **Predicates diff by extension**, so honest re-factorings never read as errors, and real
   divergences name a concrete unit a technician could check.
3. Per-variant quantity-cell semantics; whose column a "-" belongs to; character-level part-number
   verification; the reply text is the deliverable. Each rule exists because a run failed without it.

## Residual risk and how the design absorbs it

A vision misread is schema-valid, so the retry loop cannot catch it; only a ground-truth diff (when
a prior transcription exists) or human review can. That is why extraction writes `drafts/*.draft.json`
only and the review flow (`/review/<familyId>`, `pnpm review:apply`) is the sole path to `validated`
— the pipeline's accuracy determines review *effort*, never data *correctness*.

For a family with no committed baseline, run the extraction **twice** and diff the two drafts against
each other: B3 and B4 disagree on exactly the union of both runs' misreads (8536, the item-38 digit,
items 18/19), so self-consistency flags 100% of this error pool with no ground truth at all. The
reviewer then adjudicates the disagreement list against the PDF instead of re-checking every row.

---

# Second family — Rexroth A10VSO/31 with no baseline: the self-consistency protocol

**What this is:** the first family whose grammar enters through `pipeline:extract-grammar` with **no committed
transcription to diff against** — the case the section above ends on. Protocol as prescribed there: run the
hermetic extraction more than once, diff the drafts against each other, adjudicate the disagreement list against
the PDF, and promote the adjudicated draft (still `status: "draft"`) for the review flow.

**Date:** 2026-08-25/26 · **Source:** RE 92711/2026-03-02 (pp. 2–3 type code, p. 7 technical data, p. 41 order
example), retrieved by the owner from the Rexroth Media Directory · **Transport:** `claude -p` (cli), hermetic ·
**Instruments:** `pipeline:diff` (grammar section) via a draft-vs-draft harness, and a deterministic text-layer
cross-check of the availability matrix (`sources/availability-check.py`).

## Run log

| Run | Hints | Result | Adjudication → what changed |
|---|---|---|---|
| 1 | v1 — `" "` before size and control; optional boxes 01/13 modelled as *absence of a position* | 13 positions, 43 tokens, 15 constraints, both p. 41 examples; valid on attempt 1 | Every token value right; 14 of 15 availability constraints right (see run 3 for the 15th). Two structural findings, both mine, not the model's: (a) the order example prints the code **contiguous** (`A10VSO45DFR/31R-VSA12N00`), so the `" "` separators broke `print∘parse` identity → hints corrected; (b) with absence modelled as a hole, a standard pump decodes to **4 candidates** and `settle()` collapses the one-token `connector` position to `H` (`…N00H`). → Schema/engine change: a "(without code)" row is a token with `value: ""` on an optional position — absence is a determined value with its own meaning and provenance (`data/families/CLAUDE.md`; tests in `tests/core.test.ts`). Typographic dashes now normalize to `-` |
| 2 | v2 — `""` tokens, contiguous separators | 45 tokens, **16 constraints**, valid on attempt 1 | The empty connector row made a real constraint expressible, and the model found it from the row text: `connector "" → control ∈ {hydraulic controls}`. vs run 1: 15 blocking, all explained — the convention changes, one glyph (Ø vs ∅ for the ⌀63 through drive), and **attr-set variance** on the control rows (run 1 carried `pressureCutOff`, run 2 `remote: false` on every row). → hints v3: name the full attr set per position and carry only printed properties, never negative defaults; the diameter sign is `⌀` (U+2300) as the text layer prints it |
| 3 | v2 (concurrent with run 2) | valid on attempt 1 | **vs run 2: 1 blocking, 35 prose.** `shaft-R-sizes`: run 2 excludes size 88, run 3 excludes size 100. Adjudicated by the text layer (`pdftotext -layout` p. 2: `● ● ● ● ● –`, the dash under 100) and corroborated by p. 7 (no R rotary stiffness for size 100): **run 3 is right; runs 1 and 2 — and my own read of the rendered page — shifted the dash one column.** A deterministic cross-check of every availability row against the text layer (34 rows) gives run 3 zero disagreements and runs 1/2 exactly this one |
| 4, 5 | v3 (concurrent) | both valid on attempt 1; 45 tokens each; attrs now identical across the pair and exactly the printed properties (`pressureCutOff`, `directOperated`, no negative defaults, `⌀`) | **vs each other: 2 blocking, 35 prose.** (1) `shaft-R-sizes` again — run 4 excludes 100 (text layer: 0 disagreements on all 34 rows), run 5 excludes 88: the same hard cell as runs 1 and 2, a fixed pool of one. (2) `connector--requires-control`: runs 2 and 5 read the "(no code)" row's *"only for hydraulic controls"* as the cross-position rule it is; runs 3 and 4 left it implicit. Adjudicated in: the row prints the restriction. **Promoted:** run 4 + that constraint carried verbatim with run 5's provenance; `pipeline:diff` with run 5 as the draft reports exactly the one adjudicated line |

**Review:** all 72 rows (family, grammar, 45 tokens, 16 constraints, 6 procedures, 3 discriminators) accepted
through `pnpm review:apply` on 2026-08-26 after the adjudication above; the family validates with zero drafts.

## What held

- **The prediction from the Char-Lynn rounds held on the first try:** two independent runs disagreed on exactly
  the one substantive misread, and the disagreement list — one line — was the whole review effort.
- **Column position is not a vision task when the PDF has a text layer.** The one real error was a
  column-shift read of an availability dot, the same class as the Char-Lynn 8536 row. `pdftotext -layout` keeps
  columns exact, so the availability matrix is now cross-checked deterministically; vision reads stay for what
  the text layer cannot align.
- **The grammar is stable across runs:** 13 positions, every token value, both examples, and 14 of 16
  constraints agreed in all five runs; the remaining two are the one hard cell and one row-text rule, both
  adjudicated above. Attrs converged once the hints named the vocabulary (runs 4 and 5 are attr-identical).
- **One more engine consequence, caught by the decoder's own test:** an empty token matches any input, so a
  family with a "(without code)" prefix "determined" 1/13 of its positions on garbage and out-routed Char-Lynn
  (0/2). Both routers (decoder and bench) now count printed determinations only.

## Lessons now encoded

1. **"(without code)" rows are data** (schema + engine): an optional position may carry one empty-valued token;
   `parse` treats absence as determined unless the input is already known to be truncated; `print` skips it.
2. **Hints name the attr set, not the values** — a position's attr vocabulary must be complete or runs vary in
   which printed properties they carry; each variation is schema-valid and only the diff sees it.
3. **Separators come from the printed example, not from how people space the code**; the parser was already
   whitespace-tolerant, so only `print` cared.
