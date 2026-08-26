# Nameplate OCR accuracy

**What this is:** the exit criterion of execution plan Sprint 6.1 — *"ten real nameplate photos;
record the read-correctly rate honestly. No preprocessing work unless the rate demands it."*
This file holds the protocol, the instrument, and every recorded run. The number that ends up in
the Stage 6 demo and the Stage 7 metrics readout comes from here and nowhere else.

**Status (2026-08-26): Sprint 6.1 met.** Instrument built, end-to-end verified, and run over ten
real nameplate photographs: **exact 5 · holes 5 · wrong 0**. That pair is the read-correct rate for
the Stage 6 demo and the Stage 7 metrics readout. No preprocessing work follows from it — nothing
wrong entered a packet in ten of ten reads, so the rate does not demand it, and Sprint 6.1 says not
to do that work until it does.

Read the number with its population in mind. The ten photographs were **sourced by web image search**
over listings for used and surplus units; they are real plates through a real lens, but they were not
shot on our own bench, and that difference biases the rate in a known direction. See
"Seller photographs and bench photographs" below before quoting the number anywhere.

A synthetic probe (rendered plates) is also recorded here. It is a regression fixture with a known
answer, not a rate, and must never be quoted as one.

Between them the runs surfaced three engine findings that matter more than the rate does. **All three
are now fixed** — see the three "Finding" sections at the end of this file, each of which now carries
what was done about it. Two of the fixes change how these ten reads score, in opposite directions:
the run has been re-scored through the fixed engine and the headline is unchanged. See
"Re-scored after the fixes" below.

## What is being measured

Not "did the string match". A read has three possible outcomes and only one of them is a failure:

| Verdict | What happened | What the bench does |
|---|---|---|
| **exact** | The read parses to the same AST as the golden code | Resolves; nothing to correct |
| **holes** | Every position the read settled is right; the rest came back `?` | The resolver asks, the technician answers. A normal session |
| **wrong** | Some position is settled and *different* from the golden | **The number that must stay at zero.** A wrong character that still parses is a silently wrong packet — the only outcome that can put the wrong part in someone's hand |

`holes` is not a miss. The whole design of the read is that an uncertain character becomes `?`, the
grammar turns `?` into a hole, and a hole becomes a question. So the headline is a pair: how often
the photo alone was enough (**exact**), and how often nothing wrong entered a packet (**exact +
holes**). A single "accuracy %" would hide the distinction the product is built on.

A photograph that produces **no read at all** — an unreachable proxy, a model error, output that
never validates — is none of the three. It is a failed *call*, not a failed *read*, so it is listed
separately under the table and left out of the rates. The run does not stop for one: every photo is
scored on its own, so a single failure cannot cost a bench session its other nine.

Scoring runs through the family's real grammar (`scoreRead` in `packages/proxy/src/eval.ts`), so
"correct" means what the resolver means by it, not what a diff means: a read that differs from the
golden only in spacing the grammar normalizes is exact, and a read that lands on a *different legal
token* is wrong even though it parses cleanly.

## Protocol

This is the protocol for a bench measurement, and it is the one to follow when ten units next pass
through. The recorded run varied at steps 1 and 2 — the photographs were sourced rather than shot,
so the golden was read off the photograph rather than off the plate in hand. Steps 3 to 5 ran as
written. What that substitution costs is set out under "Seller photographs and bench photographs".

1. Ten units on the bench, photographed as a technician would: phone or iPad, one shot, no cleaning
   of the plate, no lighting rig, no retakes for a better angle. Include the ugly ones — that is the
   population being measured. Record conditions per photo (glare, paint, wear, oblique angle).
2. Read each plate by eye and write the code down. That is the golden, and it is a human reading of
   the same photograph's subject, not a database lookup.
3. Put the photos in one directory with `expected.json`:

   ```json
   {
     "photos": [
       { "file": "01-a10vso.jpg", "familyId": "rexroth-a10vso-31", "code": "A10VSO 45 DFR1/31R-PPA12N00", "note": "oil film, oblique" },
       { "file": "02-vq.jpg", "familyId": "vickers-vq-20", "code": "25VQ21A 1C20", "note": "paint over the last group" }
     ]
   }
   ```

   `familyId` is optional; without it the read is scored as text instead of through a grammar.

   Since the truncation finding was fixed, a read also reports whether the end of the code was
   visible (`OcrRead.complete`), and the table has an **End seen** column for it. It is recorded,
   not scored: the golden and the read are parsed the same way, or the comparison stops being a
   comparison. What it changes is the *bench* — an unseen tail settles nothing past it.
4. Run the instrument and commit the table it writes:

   ```
   ANTHROPIC_API_KEY=… pnpm ocr:eval ~/bench-photos --out docs/ocr-accuracy.md
   ```

   Photographs are normally not committed. The recorded run's ten are, as a knowing exception, so
   the rate is reproducible against the exact images that produced it — they live in
   `packages/proxy/fixtures/nameplates/` with a `source` locator each, and that directory's README
   sets out why the exception was taken and what it does not license. Bench photographs of our own
   units carry no such question, and re-running this on a set we shot ourselves is the better end
   state.

   Note that `--out` rewrites the target file whole, table only. This document is hand-maintained
   around the generated table, so write to a scratch path and splice, or back it up first.

   Every read is also appended to `<dir>/ocr-eval.jsonl` with the model, attempt count, and the
   plate's other lines, so a number can always be traced back to a specific run.
5. Record the result below **as it comes out**. A disappointing rate is the finding; it is what
   decides whether preprocessing is worth building, and Sprint 6.1 explicitly refuses to do that
   work before the number exists.

## Runs

| Date | Model | Photos | Exact | Holes | Wrong | Notes |
|---|---|---|---|---|---|---|
| 2026-08-26 | `cli` (`claude -p` transport) | 10 | 5 | 5 | 0 | as read, before the findings were fixed · web-sourced seller photographs, not bench-shot — see below |
| 2026-08-26 | (re-scored, no new model calls) | 10 | 5 | 5 | 0 | **the Sprint 6.1 rate** · the same ten reads through the fixed engine — two rows swapped, see below |

A re-measurement on bench-shot photographs is worth doing when ten units next pass through, not
because this rate is unsound but because it is the one number in the readout whose population we did
not choose. It is a follow-up, not an open exit criterion.

## Verified so far (2026-08-26)

Everything but the model's own reading, which needs the owner's API key:

- The proxy refuses, before any model call, a non-POST (405), a wrong content type (415), a payload
  that is not an `OcrRequest` (400), an image over the size cap (413), an unlisted `Origin` (403),
  and a caller over its per-bench or global rate limit (429, with `Retry-After`) — each asserted in
  `tests/proxy.test.ts`, which also checks that the transport was never called.
- Live against the dev mount (`pnpm dev`): 503 with no key, then 415, 400, and 403 on the bad
  requests, and a real JPEG with a deliberately invalid key reaching the Anthropic API and coming
  back as a clean `502` — the API answered `authentication_error`, the wire said only
  `the nameplate could not be read`, and the detail went to the operator log.
- Model output that is not an `OcrRead` is retried with its validation errors and then refused —
  it can never reach the bench as a 200.
- With no `VITE_OCR_URL`, or with the bench offline, the camera card does not render at all and the
  bench is exactly what it was in Sprint 4.4.

## The Sprint 6.1 run (2026-08-26) — ten real nameplates

Ten real photographs of real nameplates, found by web image search over listings for used and
surplus units, scored through each family's committed grammar. Every golden is my own reading of the
photograph, written down before the run and checked against the grammar only for legality — never
copied from the seller's title, which disagrees with the plate often enough to be worthless as
ground truth.

The ten photographs are committed at `packages/proxy/fixtures/nameplates/`, with a `source` locator
each, so the rate can be re-run against the exact images that produced it:

```
pnpm ocr:eval packages/proxy/fixtures/nameplates --transport cli
```

That directory is a knowing exception to the rule that photographs are not committed — they are
third-party listing photographs and no licence has been cleared for them. Its README says what the
exception does and does not cover; read it before republishing any of them or changing the
repository's visibility.

### Seller photographs and bench photographs

The exit criterion asks for ten real nameplate photographs, and these are ten real nameplate
photographs — real depth, real specular metal, real lens and real focus falloff, across four plate
technologies (embossed steel, stamped aluminium, black anodised, laser-etched) and four families.
That is what the synthetic probe cannot fake and why this run, not that one, produces the number.

They are not, however, the population the protocol above describes — ten units *on a bench*,
photographed by the technician who then reads each plate by eye. Three things differ, and all three
push the rate the same way, up. **Treat 5/5/0 as an optimistic bound on bench performance, not a
neutral estimate of it:**

- **The population is a seller's, not a shop floor's.** A listing photograph exists to sell the
  unit, so the plate has usually been wiped, squared up and lit. The plate that is caked in oil and
  gets photographed anyway, because it is the plate that is there, is systematically absent — nobody
  lists that photograph. Expect the bench number to be worse than this one.
- **The golden cannot be checked against the unit.** On a bench the plate is in your hand and you can
  tilt it to the light. Here my golden is a reading of the same photograph the model read, so where
  the photograph is ambiguous I am guessing from the same evidence. `09-vq17-etched` is the live
  case: I read the scratched last character as `R`, the model read `P`, and neither of us can be
  checked. Nothing scored on it — the grammar has no position for a trailing `R` — but on a family
  where it did, the golden itself would be in doubt.
- **Selection was mine.** I kept ten plates I judged legible enough to have a golden at all. The
  bench applies no such filter.

| Photo | Family | Golden | Read | Conf. | Verdict | Notes |
|---|---|---|---|---|---|---|
| 01-a10vso-45-so405.jpg | rexroth-a10vso-31 | `A10VSO 45 DFR1/31R-PPA12N00-SO405` | `A10VSO 45 DFR1/31R-PPA12N00` | 0.75 | exact | black anodised plate, red overspray at the edges; code wraps over two lines and the plate is cropped at the left edge |
| 02-a10vso-18-worn.jpg | rexroth-a10vso-31 | `A10VSO 18 DFR1/31R-PPA12N00` | `A10VSO 18 DFR1/31 R-PPA 12 N 00` | 0.55 | holes | stamped aluminium, very low contrast, oblique; the control code is partly worn away · holes at throughdrive |
| 03-a10vso-100.jpg | rexroth-a10vso-31 | `A10VSO100 DFR1/31R-PPA12N00-SO405` | `A10VS?100 DFR1/31R- PPA12N00 -S?405` | 0.50 | holes | plate is a small part of the frame, slightly oblique, dusty painted housing · holes at mode, size, control |
| 04-a10vso-18-arburg.jpg | rexroth-a10vso-31 | `A10VSO 18 DFR1/31R-PRA12KB2-S1439` | `A10VSO 18 DFR1/31R-PRA12KB2-S1439` | 0.75 | exact | OEM (Arburg) plate rather than Rexroth's own; whole-pump shot, plate is ~30% of the frame |
| 05-4we6-d62.jpg | rexroth-4we-6x | `4WE 6 D62/OFEG24N7K4/T06ZV` | `4WE 6 D62/OFEG24N7K4/T06ZV` | 0.80 | exact | worn painted valve plate; spool symbol diagram, MNR and FD lines share the plate |
| 06-charlynn-1044.jpg | danfoss-charlynn-2000-005 | `104-1044-005` | `104 1044 C05` | 0.55 | holes | embossed steel, no ink, dust and debris; serial and a second stamped number share the plate · holes at product, design |
| 07-vq12-overstamp.jpg | vickers-vq-20 | `25VQ12A 1B20` | `25VQ12A 1?20` | 0.72 | holes | stamped plate, rust bloom; the port-position character is overstamped and a corrected B is stamped above the line · holes at portPosition, design, rot |
| 08-vq14.jpg | vickers-vq-20 | `25VQ14A 1C20` | `25VQ14A 1C20` | 0.97 | exact | clean modern label, mild glare; a casting number sits below the plate |
| 09-vq17-etched.jpg | vickers-vq-20 | `25VQ17A-11C20R` | `25V?17A-?1C2?P` | 0.50 | holes | laser-etched brushed aluminium, low contrast, scratched across the tail of the code · holes at vaneType, capacity, ports, shaft, portPosition, design, rot |
| 10-vq21-greasy.jpg | vickers-vq-20 | `25VQ21A 11C20 LH` | `25VQ21A 11C20 LH` | 0.92 | exact | grease and dirt over the plate and its surround; the LH rotation suffix is set off from the code |

**As read, before the findings were fixed: 10 photos — exact 5 (50%) · holes 5 (50%) · wrong 0 (0%)**

Nothing wrong entered a packet in 10 of 10 reads (100%). A "holes" read is a resolvable session: the technician answers what the photograph did not settle.

**exact 5 · holes 5 · wrong 0.** The rows are worth more than the totals:

- **The one confident character error was caught by the grammar, not by confidence.**
  `06-charlynn-1044` read the leading zero of `005` as `C` at 0.55. `C05` matches no legal token, so
  the position opened instead of settling, and the packet stayed unresolved rather than going wrong
  — the same lesson as the probe's `A10VS0`, now on a real plate.
- **The two deliberately hard plates behaved.** The overstamped port position on
  `07-vq12-overstamp` — a struck-over character with a corrected `B` punched in above the line —
  came back `1?20`, not a guess. The low-contrast etching on `09-vq17-etched` came back with three
  `?` rather than a plausible model number.
- **Image quality was again rarely the problem.** A plate at 30% of the frame (`04`), a greasy plate
  (`10`) and a worn painted valve plate (`05`) all read exactly. What cost reads was character-level
  ambiguity — `O` against `0`, an overstamp, worn etching — which is the failure mode the `?`
  contract exists for.
- **Confidence tracked difficulty this time**: 0.97 and 0.92 on the two clean labels, 0.50 on the
  two worst plates. It did not track it on the probe's one `wrong` row, and one run of ten is not
  evidence that it now does.
- **Every read came back on the first attempt.** The validated-retry loop was never exercised.
- **Two of the five holes were not the photograph's fault**, and one row scored better than it read.
  Both are findings about the engine rather than the camera; they are written up below.

### Re-scored after the fixes

Two of the three findings change how these ten reads score, and they pull in opposite directions.
The run was re-scored through the fixed engine — the same ten transcriptions, no new model calls, so
this is not a second measurement and cannot be quoted as one. It is the same measurement with the
instrument's two known defects removed.

| Photo | Was | Now | Why |
|---|---|---|---|
| 01-a10vso-45-so405 | exact | **holes** at `$end` | The read dropped the `-SO405` its plate prints plainly. The old scorer compared position by position and the grammar has no box for a special-version suffix, so it never saw the loss. |
| 02-a10vso-18-worn | holes at `throughdrive` | **exact** | The hole was the plate's spacing, not the photograph: `N 00` for the token `N00`. `punctuationOptional` reads it, and the position was legible all along. |
| 06-charlynn-1044 | holes at `product`, `design` | holes at `design` | Same spacing fix closes `product` (`104 1044` for `104-1044`). `design` stays open — that one is a real misread, `005` read as `C05`. |
| 03-a10vso-100 | holes | holes | Now also `$end`: the read's `-S?405` against a golden `-SO405`. It differs only where the read put `?`, so it is a hole, and the row's verdict does not move. |
| 09-vq17-etched | holes | holes | Now also `$end`: the golden's trailing `R` is gone from the read. The row was already holes. |

**Re-scored: exact 5 · holes 5 · wrong 0.** The headline is unchanged and the two swaps cancel, which
is a coincidence of ten photographs and not a result. The composition is what moved, and both moves
are corrections:

- **One row was flattered and now is not.** A read that silently dropped the factory's record that
  the unit is not a catalogue build scored as a perfect read. It no longer can, here or on the bench:
  the same suffix now withholds the packet outright.
- **One row was punished for the plate's typography and now is not.** Nothing about that photograph
  was unreadable; the parser could not read spaced groups. Of the five holes in the original run, one
  was entirely this and another half of it.

**`wrong` stayed 0 through both changes**, which is the number that has to hold. Neither fix moved a
read into `wrong`, and one of them moved a silently-wrong *packet* out of existence.

## Synthetic probe (2026-08-26) — a fixture, not the rate

Ten rendered nameplates, each isolating one variable, generated by
`packages/proxy/fixtures/make-plates.py`. Every code is legal in a curated family, so each
read is scored through that family's real grammar. Ground truth is exact by construction:
the degradation is applied to a clean render, so the image cannot drift from `expected.json`.

**This is not the Sprint 6.1 read rate and must never be quoted as one.** Rendered glyphs
have no depth, no specular metal, no lens and no focus falloff, the "hard" cases are my idea
of hard rather than a shop floor's, and one run of ten is not a rate anyway. Its job is to be
a regression fixture with a known answer — a role it keeps now that the real-photograph run
has produced the rate: when a change to the prompt or the parse surface moves these ten known
answers, the probe is what says so.

Transport `claude -p` (`--transport cli`), each read staged in a directory holding one image
with reads path-scoped to it — probe-verified: a nested session asked for the answer key one
directory up and for the repo's grammar was denied both by the permission layer.

| Photo | Family | Golden | Read | Conf. | Verdict | Notes |
|---|---|---|---|---|---|---|
| 01-clean.jpg | rexroth-a10vso-31 | `A10VSO45DFR/31R-VSA12N00` | `A10VS045DFR/31R-VSA12N00` | 0.82 | holes | clean render, straight on — the ceiling · holes at mode, size, control |
| 02-oblique.jpg | rexroth-a10vso-31 | `A10VSO100DFR1/31R-VSA12KB4` | `A10VSO100DFR1/31R-VSA12KB4` | 0.86 | exact | photographed from ~25° off axis |
| 03-lowcontrast.jpg | danfoss-charlynn-2000-005 | `104-1001-005` | `104-1001-005` | 0.95 | exact | engraved, no ink — very low contrast |
| 04-glare.jpg | vickers-vq-20 | `25VQ21A1A20` | `25VQ21A1A20` | 0.88 | exact | phone flash across the middle of the code |
| 05-grease.jpg | vickers-vq-20 | `26VQ14C11B20L` | `26VQ14C?0L` | 0.80 | holes | grease over two characters — must come back as ? · holes at shaft, portPosition, design, rot |
| 06-paint.jpg | rexroth-4we-6x | `4WE 6 D6X/EG24N9K4` | `4WE 6 D6X/E?` | 0.90 | wrong | paint overspray across the tail of the code · **wrong at override** |
| 07-worn.jpg | danfoss-charlynn-2000-005 | `104-1044-005` | `1?4-1?4?-??5` | 0.45 | holes | corroded stamping; 0/O and 1/I decisions · holes at product, design |
| 08-busy.jpg | vickers-vq-20 | `F3-30VQ17B1C20` | `F3-30VQ17B1C20` | 0.94 | exact | busy plate — serial, date, pressure must stay out of the code |
| 09-rotated.jpg | rexroth-4we-6x | `4WE 6 E6X/EG24N9K4/62` | `4WE 6 E6X/EG24N9K4/62` | 0.95 | exact | plate mounted sideways; photographed upright |
| 10-lowlight.jpg | rexroth-a10vso-31 | `A10VSO45DFR/31R-VSA12N00` | `A10VSO45DFR/31R-VSA12N00` | 0.70 | exact | dark, hand-held, slightly out of focus |

**exact 6 · holes 3 · wrong 1.** What the individual rows say is worth more than the totals:

- **Image quality was rarely the problem.** Oblique, glare, low contrast, sideways, and a
  dark hand-held shot all read exactly. The two that degraded were degraded on purpose
  (opaque grease, corroded stamping) and both came back as holes — `26VQ14C?0L` rather than
  an invented `11B2`, `1?4-1?4?-??5` rather than a plausible guess. That is the contract
  working.
- **The clean plate was the one that slipped**: `A10VSO45…` read as `A10VS045…`, the letter
  O as a zero. The grammar caught it — `A10VS0` matches no legal token, so the position
  opened instead of settling — and it scored as holes, not wrong. Note the same code on the
  *low-light* plate read exactly, so the slip is stochastic, not a property of the image; a
  single run of anything is not a measurement. (DejaVu's unslashed zero probably makes O/0
  harder here than on plates that stamp a slashed zero, and easier than on ones that don't.)
- **Confidence did not flag the dangerous case**: the one `wrong` read carried 0.90. It was
  not miscalibrated about what it read — it was confident, and correct, about `4WE 6 D6X/E?`.
  Nothing in the system knew that string was only part of a code. See below.

## Finding: a truncated code is read as a positive assertion of absence — **fixed**

The `wrong` row is not an OCR defect. It is an engine one, it predates this sprint, and it
does not need a camera to happen.

`06-paint` read `4WE 6 D6X/E?` where the plate says `4WE 6 D6X/EG24N9K4`. The grammar's
optional positions carry an **absence-as-value** token — the data sheet's "(without code)"
row, a token whose `value` is `""` — so a position with nothing printed at it is *determined
as absent*, not left open. That is right for a complete code. For a truncated one it converts
missing information into a claim: the packet asserted **"Without manual override"** for a
valve whose plate says `N9`.

Here other positions were still holes, so the packet stayed unresolved and the resolver would
have asked. The dangerous shape is a truncation that lands where only optional positions
remain:

```
pnpm decode rexroth-4we-6x "4WE 6 E6X/EG24N9K4/62"   → resolved · "With locating hole" · replacement code …/62
pnpm decode rexroth-4we-6x "4WE 6 E6X/EG24N9K4"      → resolved · "Without locating hole" · replacement code without /62
```

The second is the same valve with its last group obscured — paint, a bent corner, a photo
that clips the plate edge. It parses cleanly, reports **`status: resolved`, candidates = 1,
zero diagnostics**, silently drops locking pin `R900005694` from the parts list, and prints a
replacement code that is not this valve's. On a `valveService` family the replacement code
*is* the deliverable. That is a wrong packet with no signal on it, which is precisely what
"never wrong, sometimes not done" forbids.

OCR did not create this — a technician typing a code whose tail is worn off hits the same
thing — but OCR makes it systematic, because obscured tails are exactly what a photograph
produces.

**The fix is not better confidence.** The model was not wrong about what it saw; the system
had no way to know the string was incomplete. What was missing is a notion of *completeness*
travelling with the code text, so that absence-as-value settles a position only when the
input is known to be a whole code, and unread trailing positions stay holes — which the
resolver already knows how to turn into questions.

### What was done

`parse` takes `{ complete }`, default true, and `Evidence{kind:"codeText"}` carries the same flag
(TDD §4.1). Past the end of a partial read every position stays a hole. The second command above now
reads:

```
pnpm decode rexroth-4we-6x "4WE 6 E6X/EG24N9K4" --partial
  → partial · candidates 119232 · still needed: clamping, locating
  → R900005694 in undetermined, not dropped
  → replacement code: none
```

`print` got the same rule on the way out: a hole at a position where absence is a value can no longer
print nothing, because that silently picks the absent token and hands back a determined code for a
unit nobody has read. Where a position has no such token an omitted box is exactly what a hole means,
so nothing changed and `parse ∘ print` still round-trips.

The camera supplies the flag (`OcrRead.complete`, a prompt rule about the *photograph*, not the code)
and the technician confirms it on the capture card — they hold the plate and can tilt it to the light.
Checked, a read resolves exactly as a typed code does. `tests/paradigm-valve.test.ts` carries the
regression as five cases on the real WE family.

## Finding: a faithful transcription can score worse than a tidied one — **fixed**

`02-a10vso-18-worn` read `A10VSO 18 DFR1/31 R-PPA 12 N 00` against a golden of
`A10VSO 18 DFR1/31R-PPA12N00` and scored **holes at `throughdrive`**. The read is not wrong. It is
what the plate prints: that era of Brueninghaus plate sets the code in spaced groups, and the model
transcribed the spacing it saw. `06-charlynn-1044` is half the same story — the plate stamps
`104 1044 005`, the read preserved that, and `product` opened because the legal token is `104-1044`.
Its second hole, `design`, is a real misread (`005` read as `C05`); the spacing cost it the first
one regardless.

So of the five holes in this run, one is entirely an artefact of spacing and another is half one.
Neither position was illegible in the photograph.

```
pnpm decode rexroth-a10vso-31 "A10VSO 18 DFR1/31R-PPA12N00"      → candidates=1
pnpm decode rexroth-a10vso-31 "A10VSO 18 DFR1/31R-PPA 12 N 00"   → candidates=4
pnpm decode danfoss-charlynn-2000-005 "104-1044-005"             → candidates=1
pnpm decode danfoss-charlynn-2000-005 "104 1044 005"             → candidates=184
```

The two halves of the system disagree, and each is internally reasonable. `OCR_INSTRUCTIONS` rule 1
tells the model to transcribe "character for character, including spaces, slashes, hyphens and dots
as they appear. Do not normalize spacing" — and the schema comment on `OcrRead.text` promises that
"the resolver normalizes". The resolver then does not: `normalize.collapseWhitespace` is
`s.replace(/\s+/g, " ")` (`packages/core/src/parse.ts:15`), which collapses *runs* of whitespace to
one space and never removes a space from inside a group. So the system asks for spacing it cannot
parse, and a plate that prints spaced groups loses positions that were legible all along.

The consequence is not a wrong packet — it is holes, so the resolver asks and the technician
answers, which is the designed behaviour. But it is a hole the photograph did not leave: the
character is on the plate, legible, and correctly transcribed. The bench asks a question it already
has the answer to, and the read rate understates what the camera achieved.

**The fix does not belong in the prompt.** Teaching the model to tidy its output is teaching it to
edit what it sees, which is exactly what rule 1 and the no-family-hint rule exist to prevent. It
belongs in grammar data: for these families whitespace inside a code carries no information, and
`normalize` should be able to say so.

### What was done

The mechanism turned out to be narrower than the prose above, and it is not `collapseWhitespace`. The
space lands *inside a token value* — the plate stamps `N 00` where the token is `N00`, and `104 1044`
where the token is `104-1044` — and the parser skips whitespace only *between* positions, so no amount
of collapsing runs reaches it.

So it is fixed at match time, as grammar data: `normalize.punctuationOptional` lets a token match
across whitespace the plate inserted and across a separator of its own the plate left out. The
alphanumerics still have to match exactly and in order, so it widens how a code may be *written*,
never what a position accepts as content — `104 1044 C05` still opens `design`, because that `C` is a
real misread and not a spelling. All four commands above now report one candidate.

The four real families carry the flag. It changes no golden in any of them, and its blast radius is
the 186 tokens in the repo that contain punctuation, all of them group-separated product codes. The
fixtures deliberately stay strict, so both matching paths keep their tests.

## Finding: a special code the grammar has no position for is invisible to the score — **fixed**

`01-a10vso-45-so405` scored **exact** on a read that dropped `-SO405`, which its plate prints
plainly. The A10VSO grammar has no position for the special suffix, so `parse` leaves it as trailing
text, and `scoreRead` — which compares position by position — never sees it:

```
pnpm decode rexroth-a10vso-31 "A10VSO45DFR1/31R-PPA12N00-SO405"  → ! $end@27: trailing text "-SO405"
```

Two things follow, pointing in different directions.

**For this run it is fair but flattering.** Golden and read are parsed the same way, so the
comparison is honest; it simply measures less than the table looks like it measures. Rows 01 and 03
are scored on thirteen positions, and the special code is not one of them.

**For the product it is a gap**, and it is the truncation finding above wearing different clothes. An
`SO` number is the factory's record that the unit departs from the catalogue build — the kind of
fact that decides whether a seal kit fits. A code carrying one parsed to a catalogue packet, with a
`trailing text` diagnostic as the only signal that anything was dropped, and the diagnostic did not
stop `status: resolved`. Both findings are the same shape: the grammar's silence about part of a code
reads downstream as a claim about the unit.

### What was done

Both sides, as the finding asks — the same notion of completeness decides them.

*The product.* `parse` reports the tail no position matched, `resolve` carries it onto the packet as
`unaccounted`, and — like a constraint violation — it withholds the packet and suppresses the
replacement code. The bench and the decoder page both say what has no box rather than resolving
around it.

```
pnpm decode rexroth-a10vso-31 "A10VSO45DFR1/31R-PPA12N00-SO405"
  → partial · ! not in the grammar: -SO405 — packet withheld, no replacement code
```

*The score.* `scoreRead` compares the two tails as well as the positions. A read that dropped a
suffix the golden carries is a hole; one that differs inside the tail by anything but a `?` is wrong.
That is what moves `01-a10vso-45-so405` from exact to holes in the re-score above.

This is a gap in the *grammar*, not only in the score: the honest end state is an A10VSO position for
the `SO` suffix, authored from Rexroth's own list. Until that exists, withholding is the right
behaviour — the packet says it does not know rather than describing a pump the plate does not.

## What is deliberately not done

- **No image preprocessing.** No thresholding, deskew, or contrast work. The only transform is a
  downscale to a 1600px long edge, which is payload sizing. Sprint 6.1 bought the number first, and
  the number does not ask for the work: no read went wrong, and the holes came from character
  ambiguity, from a dropped special-version suffix, and from the whitespace finding — none of which
  thresholding or deskew touches. The case for preprocessing would have to come from a bench
  population, not this one.
- **No A10VSO position for the `SO` suffix.** Authoring one needs Rexroth's own list of special
  versions, which the source audit has not cleared. Until then a code carrying one withholds its
  packet, which is the honest behaviour and not a substitute for the data.
- **No family hint in the prompt.** The model is never told which family it is looking at, because a
  hint is exactly what would let it "correct" a character it could not read into a legal one. A `?`
  is always the right answer where the photograph does not settle it.
- **No storage.** The photograph is not written anywhere by the proxy; the read is not persisted
  until the technician confirms it, at which point what is stored is the text they confirmed.
