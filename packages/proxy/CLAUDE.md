# packages/proxy — the runtime model proxy

Execution plan Sprints 6.1 and 6.2, TDD §7.1 and §9. One serverless function, rate-limited, so no API
key ships to the browser. It is the only place in the system where a model is reached at runtime, and
it has exactly three routes:

| Route | In | Out |
|---|---|---|
| `POST /ocr` | a nameplate photograph | `OcrRead` — the characters as printed, `?` for what the photo does not settle |
| `POST /freeform` | a description, plus the *boxes still open and the values still in their domains* | `FreeformSuggestions` — at most one value per box, each quoting the technician's own words |
| `POST /manual` | a question, plus the sections a bundle indexes, this unit's spec and its parts | `ManualAnswer` — plain language, `covered`, and citations naming the sections it was given |

**A model here reads, translates, or points. It never resolves anything.** The reader transcribes
characters and marks what it cannot see with `?` — which the grammar already treats as a hole.
Freeform evidence *chooses among tokens the bench sent it*, and a suggestion becomes
`Evidence{kind:"codeFragment", source:"model"}` only when a technician taps it. An answer from the
manual is display only and never enters the evidence log at all. Nothing here can write a fact,
choose a part, or bypass `resolve`. If this whole package is gone, the bench works: the three
`VITE_*` switches are unset, no card renders, the code is typed and the manual is read on paper.

## Where things are

| File | Role |
|---|---|
| `src/handler.ts` | `createProxyHandler(opts)` → `(Request) => Response`, routing the three paths (`createOcrHandler` is the same function under Sprint 6.1's name). Fetch API only — no Node, no platform globals — so one handler runs on Cloudflare, on the Vite dev server, and in Vitest. Order matters: method, content type, size, schema, origin, rate limit, *then* the model |
| `src/model.ts` | The discipline every route shares: `runValidated` (ask, validate, retry once with the errors appended, refuse), `parseJsonLoose`, `repairMessage`, and the `TextTransport` the two text routes use |
| `src/ocr.ts` | The prompt (`OCR_INSTRUCTIONS`), the Anthropic image transport, and `readNameplate` |
| `src/freeform.ts` | `FREEFORM_INSTRUCTIONS` and `suggestFromDescription` — the vocabulary is rendered into the prompt, and `checkSuggestions` refuses anything outside it |
| `src/manual.ts` | `MANUAL_INSTRUCTIONS` and `answerFromManual` — `checkAnswer` refuses an uncited claim, a citation nobody supplied, and any identifier that appears in none of the context |
| `src/limit.ts` | Token buckets: one per caller, one for the function. In-memory, therefore per isolate; `take()` is the seam a KV-backed limiter would replace |
| `src/env.ts` | Environment → handler. The only place deployment config is read |
| `src/worker.ts` | `wrangler deploy` entry; routing is the handler's, so every host routes alike. Also the shape Vercel/Netlify edge functions take |
| `src/node.ts` | The same handler as connect middleware — how `pnpm dev` mounts it at `/__ocr`. Connect strips the prefix, which is why `/` is the reader's path too |
| `src/eval.ts` | `pnpm ocr:eval <dir>` — the read-correct rate over a directory of photos, scored through the real grammar |
| `src/smoke.ts` | `pnpm assist:smoke` — the two text prompts against a real model, on real family data, with the bench's own requests (`@resolver/core`'s `freeformRequest` / `manualRequest`). Not a rate; see `docs/assist-smoke.md` |
| `src/transport-cli.ts` | **Harnesses only.** `claude -p` as a transport, for a machine with Claude Code credentials and no raw key: `claudeCliOcr` stages one image in a fresh directory with reads scoped to it, `claudeCliText` gets an empty directory and every tool denied |
| `fixtures/make-plates.py` | The synthetic plate probe: ten rendered nameplates, one variable each, ground truth exact by construction. A regression fixture, never the Sprint 6.1 read rate |
| `fixtures/assist-cases.json` | The five smoke cases: two no-nameplate descriptions and three questions, each chosen so that a pass says something — a safety-critical box named out loud, an absence-as-value token, a question the literature does not cover |
| `wrangler.toml` | Deploy config and every environment variable, commented |

The wire contracts are `packages/schemas/src/{ocr,freeform,manual}.ts`, with `proxy.ts` carrying the
one failure shape all three routes answer with. The bench, the proxy and the eval validate against
those, so no side can drift — and `checkSuggestions` / `checkAnswer` live there too, beside the
schemas, because they are the half of the contract a schema cannot state and *both* sides run them.

An `OcrRead` carries two observations about the photograph beside the text: `confidence`, and
`complete` — could the end of the code be seen? Both are the model reporting what it saw, never
judging what the code is. `complete` becomes `Evidence.complete`, which stops `parse` settling an
optional box on "(without code)" when the box was merely never read (see the truncation finding in
`docs/ocr-accuracy.md`). The technician confirms it on the bench alongside the characters.

## Rules

- **Relative imports carry `.ts` suffixes** (unlike every package but `core`, which uses `.js`).
  `apps/web/vite.config.ts` loads `src/node.ts` through plain Node's type stripping, which resolves
  no other extension. The root tsconfig sets `allowImportingTsExtensions` for this.
- **No `node:` imports outside `node.ts`, `eval.ts`, `smoke.ts`, and `transport-cli.ts`.** The handler chain has to
  run in an isolate; those four are host-side only and must never be reachable from `handler.ts` or `worker.ts`.
  That is also why `model.ts` carries its own `parseJsonLoose` instead of importing `@resolver/pipeline`'s:
  the pipeline's copy lives in a module that writes JSONL through `node:fs`.
- The Anthropic SDK is imported *inside* `complete()`, so nothing loads it until a call is made.
- Errors on the wire are short and constant (`the nameplate could not be read`, one per route).
  Upstream detail — keys, model ids, response bodies — goes to `onError`, which is the operator's log.
  `tests/proxy.test.ts` and `tests/assist.test.ts` assert both halves of that.
- Rate limits are the only thing standing between a public URL and a bill. They are the *function's*,
  not the route's: a photograph and a question spend from the same buckets. Never widen a default
  without a number to justify it, and never move the limit check after the model call.
- **The request carries the option set.** The proxy knows nothing about families, so freeform
  evidence can only choose among the tokens the bench sent, and an answer can only cite the sections
  the bench sent. Both are checked here *and* again on the bench, because what arrives there is one
  tap away from the evidence log.
- **Safety-critical positions are not in a freeform vocabulary** (the bench excludes them, see
  `apps/web/src/lib/assist.ts`). A transcription may settle those — a technician confirms characters
  they can see stamped on the plate. An interpretation of prose may not; those are asked, with the
  discriminator's `howTo`.

## Commands

```
pnpm ocr:eval <dir> [--out docs/ocr-accuracy.md]                  # read-correct rate; needs ANTHROPIC_API_KEY
pnpm ocr:eval <dir> --transport cli                               # …or Claude Code credentials, no raw key
pnpm assist:smoke [--out docs/assist-smoke.md]                    # the two text prompts against a real model (claude -p by default)
pnpm assist:smoke --family <id> --describe "<text>"               # …or one description off the cuff
python3 packages/proxy/fixtures/make-plates.py <dir>              # the synthetic probe set + its expected.json
pnpm dlx wrangler@latest secret put ANTHROPIC_API_KEY             # deploy: the key is a secret, never a var
pnpm dlx wrangler@latest deploy --config packages/proxy/wrangler.toml

# the bench with all three cards live (each VITE_* switch is that card's only switch)
ANTHROPIC_API_KEY=… VITE_OCR_URL=/__ocr VITE_FREEFORM_URL=/__ocr/freeform VITE_MANUAL_URL=/__ocr/manual pnpm dev
```

Environment on the deployment: `ANTHROPIC_API_KEY` (secret), `OCR_MODEL` / `ASSIST_MODEL`,
`PROXY_ALLOWED_ORIGINS`, `PROXY_RATE_*` / `PROXY_GLOBAL_*`, `OCR_MAX_IMAGE_BYTES`,
`ASSIST_MAX_TEXT_BYTES` — all commented in `wrangler.toml`.

`docs/ocr-accuracy.md` holds the read rate's protocol and recorded numbers; `docs/assist-smoke.md` holds
the text routes' — a run, not a rate, and it says why. Neither harness belongs in `pnpm test`: both spend
real model calls and need credentials, and the suite stays hermetic and offline.

**Photographs.** The default is that they are the curator's own and are not committed. The Sprint
6.1 set is a knowing exception: `fixtures/nameplates/` holds the ten photographs behind the recorded
rate, committed so the number is reproducible against the exact images that produced it. They are
third-party listing photographs, unlicensed, with a `source` locator per file — read that
directory's README before adding to it, changing repository visibility, or republishing any of it.
