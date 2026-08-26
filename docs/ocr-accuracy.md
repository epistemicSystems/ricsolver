# Nameplate OCR accuracy

**What this is:** the exit criterion of execution plan Sprint 6.1 — *"ten real nameplate photos;
record the read-correctly rate honestly. No preprocessing work unless the rate demands it."*
This file holds the protocol, the instrument, and every recorded run. The number that ends up in
the Stage 6 demo and the Stage 7 metrics readout comes from here and nowhere else.

**Status (2026-08-26):** instrument built and end-to-end verified except the model call itself; the
photographs are the bench step and are **not yet taken**. No rate is claimed below, because none
has been measured. See "Verified so far".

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

## What is deliberately not done

- **No image preprocessing.** No thresholding, deskew, or contrast work. The only transform is a
  downscale to a 1600px long edge, which is payload sizing. Sprint 6.1 buys the number first.
- **No family hint in the prompt.** The model is never told which family it is looking at, because a
  hint is exactly what would let it "correct" a character it could not read into a legal one. A `?`
  is always the right answer where the photograph does not settle it.
- **No storage.** The photograph is not written anywhere by the proxy; the read is not persisted
  until the technician confirms it, at which point what is stored is the text they confirmed.
