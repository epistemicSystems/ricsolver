# Nameplate OCR accuracy

**What this is:** the exit criterion of execution plan Sprint 6.1 — *"ten real nameplate photos;
record the read-correctly rate honestly. No preprocessing work unless the rate demands it."*
This file holds the protocol, the instrument, and every recorded run. The number that ends up in
the Stage 6 demo and the Stage 7 metrics readout comes from here and nowhere else.

**Status (2026-08-26):** instrument built and end-to-end verified. The ten real photographs are the
bench step and are **not yet taken**, so no rate is claimed. A synthetic probe was run in the
meantime — it is a fixture with a known answer, not a rate, and it surfaced an engine defect that
matters more than any number would have: see "Finding: a truncated code is read as a positive
assertion of absence".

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
4. Run the instrument and commit the table it writes — never the photographs:

   ```
   ANTHROPIC_API_KEY=… pnpm ocr:eval ~/bench-photos --out docs/ocr-accuracy.md
   ```

   Every read is also appended to `<dir>/ocr-eval.jsonl` with the model, attempt count, and the
   plate's other lines, so a number can always be traced back to a specific run.
5. Record the result below **as it comes out**. A disappointing rate is the finding; it is what
   decides whether preprocessing is worth building, and Sprint 6.1 explicitly refuses to do that
   work before the number exists.

## Runs

_None yet — the ten photographs have not been taken._

| Date | Model | Photos | Exact | Holes | Wrong | Notes |
|---|---|---|---|---|---|---|
| — | — | — | — | — | — | awaiting the bench session |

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

## Synthetic probe (2026-08-26) — a fixture, not the rate

Ten rendered nameplates, each isolating one variable, generated by
`packages/proxy/fixtures/make-plates.py`. Every code is legal in a curated family, so each
read is scored through that family's real grammar. Ground truth is exact by construction:
the degradation is applied to a clean render, so the image cannot drift from `expected.json`.

**This is not the Sprint 6.1 read rate and must never be quoted as one.** Rendered glyphs
have no depth, no specular metal, no lens and no focus falloff, the "hard" cases are my idea
of hard rather than a shop floor's, and one run of ten is not a rate anyway. Its job is to be
a regression fixture with a known answer. The Runs table above stays empty until the ten real
photographs exist.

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

## Finding: a truncated code is read as a positive assertion of absence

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
had no way to know the string was incomplete. What is missing is a notion of *completeness*
travelling with the code text, so that absence-as-value settles a position only when the
input is known to be a whole code, and unread trailing positions stay holes — which the
resolver already knows how to turn into questions. That touches parse semantics and the
schema feature added in Sprint 5.1, so it is a decision to take deliberately rather than a
patch to slip in here.

## What is deliberately not done

- **No image preprocessing.** No thresholding, deskew, or contrast work. The only transform is a
  downscale to a 1600px long edge, which is payload sizing. Sprint 6.1 buys the number first.
- **No family hint in the prompt.** The model is never told which family it is looking at, because a
  hint is exactly what would let it "correct" a character it could not read into a legal one. A `?`
  is always the right answer where the photograph does not settle it.
- **No storage.** The photograph is not written anywhere by the proxy; the read is not persisted
  until the technician confirms it, at which point what is stored is the text they confirmed.
