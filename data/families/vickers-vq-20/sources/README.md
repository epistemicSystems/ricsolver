# Sources — Vickers by Danfoss VQ single vane pump, 25/26/30/31 series, design 20

| sourceId | Document | Used for |
|---|---|---|
| AX438768117869en-000101 | **Service and Parts Manual I-3165-S**, "Vane Type Single Pump, 25/26/30/31 VQ Series – 20 Design", revised 07-01-97, Danfoss Power Solutions, 5 pp. — https://assets.danfoss.com/documents/latest/231583/AX438768117869en-000101.pdf | the whole family: model code (p. 4, ten boxes; the inlet-cover-position chart at the foot of the page), parts tables and cartridge-kit part numbers (p. 2), body/bearing/shaft/mounting tables (p. 3) |
| BC440576379238en-000102 | Vane Pump & Motor Design Guide for Mobile Equipment — https://assets.danfoss.com/documents/latest/405832/BC440576379238en-000102.pdf | **reference only, not a source for this family** (see below) |

Both are on the manufacturer domain (assets.danfoss.com) and were verified there in the source
audit (`docs/sources.md`). The PDFs are not committed (`sources/*.pdf` is gitignored); download
them into this directory to validate the data against the originals.

## Why the design guide is not a source here

The guide's single-pump model code (p. 15) is the **current** range — series 25VQ, 26VQ, 35VQ,
36VQ, 45VQ, with capacity codes 12/14/17/21, 25/30/35/38, 42/50, and designs "-20 through -29"
for 25V. This manual is the 1997 parts list for series **25, 26, 30, 31** with capacity codes
12/14/17/19/21/24/28. The two overlap but are not the same family: code 19 exists here and not in
the guide, 30VQ/31VQ exist here and not in the guide, 35/45VQ exist in the guide and have no
parts list here. Curating from both would put tokens in the grammar that this family's parts list
has never covered, and a packet could then name a kit for a pump the manual does not describe.
The guide stays in this directory because it is the right second source **if** a later revision
directory (`vickers-vq-2x` for the current range) is curated from it.

## Layers (docs/sources.md)

Grammar **public**, procedure **public**, parts list **public** — all three in this one document,
which is what makes VQ the family that can produce a `cartridgeKit` packet with no placeholders.
The manual's own warning is worth repeating in the procedures: *"USE THIS FOR PARTS INFORMATION
ONLY. SEE OVERHAUL MANUAL I-3144-S FOR MAINTENANCE INFORMATION."* — I-3144-S is not in hand, so
the teardown procedure is a reference with a locator, never reproduced.

## Findings while curating

- **The cartridge kit is the repair, and rotation is a suffix on its number.** The p. 2 table gives
  one cartridge-kit number per capacity code (and an F3/Viton equivalent), and p. 4 PARTS ORDERING
  says how rotation enters: *"PARTS ARE THE SAME FOR BOTH RIGHT AND LEFT HAND ROTATION. WHEN ORDERING
  SPARE CARTRIDGE PARTS, IT IS RECOMMENDED THEY BE OBTAINED IN CARTRIDGE KITS. KITS ARE ASSEMBLED AND
  TESTED FOR EITHER RIGHT OR LEFT HAND ROTATION. IF LEFT HAND ROTATION IS REQUIRED, IT SHOULD BE
  SPECIFIED ON PARTS ORDER BY ADDING SUFFIX ''L'' TO KIT NUMBER. FOR EXAMPLE, 416439-L."* So the
  individual parts do **not** branch on rotation, but the kit number does — `416439` right hand,
  `416439-L` left hand. The p. 2 note that the cartridge can be reversed in the field ("REMOVE THE TWO
  (2) 413834 SCREWS, AND REVERSE THE LOCATION OF THE INLET SUPPORT PLATE 430805 AND OUTLET SUPPORT
  PLATE 419079") is about a kit already in hand, not about what to order.
  So `rot` is load-bearing twice over: `safetyCritical`, because installing a cartridge against the
  rotation is what destroys the pump ("SHARP EDGE OF VANE MUST LEAD DIRECTION OF ROTATION", p. 3), and
  referenced by the kit predicate, so a `cartridgeKit` packet cannot resolve without it. `fixture-vx-1`
  deliberately separates those two reasons — its kit keys on the ring alone — so the fixture stays the
  cleaner test of the paradigm rule and this family is the real one.
- **Merged cells span rows.** In the p. 2 table the screw, pin, inlet support plate, seal pack,
  flex-side plate kit, rotor and vane-kit columns are printed once for a run of capacity codes and
  are blank on the rows they continue onto. This is the same hazard the Char-Lynn acceptance turned
  into the "quantity columns decide / a blank cell is deliberate" rules; the same care applies here,
  and the run-vs-run diff is what surfaces it.
- **Table designations are patterns, not codes.** `2*VQ*A/C-(*)***-20(*)` and friends use `*` for any
  character, `(x)` for an optional box and `A/C` for a choice. They tell you the printed shape and
  which box sits where; none of them is a code, and none may become an example.

## The vane-kit quantity: a hint bug, and how it surfaced

Two of the three BOM runs gave the vane kit `qty: 10`. They were not independently wrong — they were
following `bom-hints.md`, which said `qty` comes from "the parenthesised counts the manual prints" and
then listed **"10 VANES & 10 INSERTS"** among the examples. That is a hint bug, mine: it told the model
to read a description as a count, and ordering qty 10 of kit 922710 would be a hundred vanes.

The manual is consistent and run 3 read it correctly: **"(n REQ'D)" is a quantity** — "SCREW (2 REQ'D)",
"SEAL PACK (4 REQ'D)" — and a parenthetical that does *not* say REQ'D describes the part. "VANE KIT
(10 VANES & 10 INSERTS)" is one kit holding ten of each. The hint now says exactly that, and the two
vane-kit lines were adjudicated to run 3's value.

Worth recording because it inverts the usual reading of agreement: two runs agreeing does **not**
corroborate a fact when both are following the same hint. Self-consistency measures independence, and
a hint is shared context. The run that disagreed was the one that had read the page.

## Open: the capacity × series restriction is not yet a constraint

Both runs emitted **zero constraints**, though the hints asked for `capacity-<value>-requires-series`.
The p. 2 table lists capacity codes 12/14/17/19/21 only on `2*` rows (25VQ, 26VQ) and 24/28 only on
`3*` rows (30VQ, 31VQ), which is a real restriction: `25VQ28…` is not a pump this manual describes.
Run 1 recorded it in the token *meanings* ("attested for the 25VQ and 26VQ series") rather than as a
constraint; run 2 left it out entirely. Neither invented one, which is the right failure mode.

Until it is encoded, an illegal series × capacity pair parses and then simply finds no cartridge kit —
the packet stays `partial` with nothing to order rather than naming a wrong kit, so the engine degrades
safely. It should still become a constraint, so the bench says "this combination is not in the manual"
instead of "no kit found". Settle it on the next run with sharper hints, or by a human reading p. 2.

## Curation log

| When (local) | Step |
|---|---|
| 2026-08-26 05:05 | Both PDFs retrieved from assets.danfoss.com (HTTP 200, on-domain); sprint 5.2b starts |
| 05:12 | Scope settled: curate from I-3165-S alone, design guide reference-only (above). Family scaffold + extraction hints authored |
| 05:15 | Three concurrent grammar runs launched (`claude -p`, hermetic, pp. 1–4, `--allow-no-examples`) |
| 05:47 | Runs 1 and 2 valid (3 and 2 attempts): both 10 positions, 33 tokens, 0 constraints, 0 examples. **Diff run 1 vs run 2: 6 blocking, 25 prose — not one disagreement on a token value, a separator or a position.** Both blocking items adjudicated to run 2 and promoted: `bearing` is a part number, so a string, not a JSON number; and the cover-position chart prints the degree sign detached (`90 ° CLOCKWISE FROM OUTLET`), confirmed on the rendered page at 200 dpi — run 1 had normalized it to `90°` |
| 05:50 | Run 3 still running past the 30-minute per-attempt cap (the same way 4WE's run 1 was lost); promotion did not wait for it. Constructed codes round-trip and resolve to one candidate |
| 06:15 | Discriminators (8) and procedures (8) hand-authored against the promoted grammar |
| 06:2x | Three concurrent BOM runs; all three returned. **Runs 1 and 2: 0 blocking on the BOM and 0 on the kits** — identical down to the seal-kit `includes` and the item numbering. All 28 cartridge-kit predicates select identically on all 26 880 units. Run 1 promoted |
| 06:3x | Two adjudications. (1) **Seal-kit contents**: runs 1 and 2 list them, run 3 left `includes` empty. The manual marks membership with symbols in a legend — ▲ single shaft seal kit, ▲△ double, ✳ cartridge kit — so the contents *are* enumerated; runs 1/2 right, and their double kit is the single kit plus item 15 (429283, the flange-only second seal), which is coherent. (2) **Vane-kit quantity**: runs 1 and 2 said 10, run 3 said 1 — and run 3 is right. See below |
| 06:3x | `pnpm validate`: 10 positions, 51 BOM lines, 33 kits, 773 facts, **0 placeholders**. Engine suite `tests/paradigm-vane.test.ts` green |
| 07:0x | Diagram authored — 30 parts along the shaft axis, 27 callouts, 7 anchors (`docs/diagrams.md` recipe). Two renderer constraints found the hard way and now documented: an anchor on a part that rides on another anchored part is folded away (the rotation arc rides on the shaft, so the rotation question names `anchor-shaft`), and the exploded span must stay inside the fixed 800×560 viewbox. Callout offsets were solved against the rendered SVG so no bubble hides another |
| 07:1x | **Review pass: all 136 rows accepted** (`pnpm review:apply`, reviewer `tlva.minato@gmail.com`). The family is fully validated with zero placeholders — the first one that can issue a packet with nothing gated |
