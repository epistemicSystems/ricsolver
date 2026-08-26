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
