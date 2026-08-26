# packages/proxy — the runtime model proxy

Execution plan Sprint 6.1, TDD §7.1 and §9. One serverless function, rate-limited, so no API key
ships to the browser. A nameplate photo goes in and a validated `OcrRead` comes back; that is the
whole surface. It is the only place in the system where a model is reached at runtime.

**The model reads characters. It never resolves anything.** The prompt is transcription-only, an
unreadable character comes back as `?` — which the grammar already treats as a hole — and the read
becomes `Evidence{kind:"codeText", source:"ocr"}` only after a technician confirms it on the bench.
Nothing here can write a fact, choose a part, or bypass `resolve`. If this whole package is gone,
the bench works: `VITE_OCR_URL` is unset, the camera card never renders, the code is typed.

## Where things are

| File | Role |
|---|---|
| `src/handler.ts` | `createOcrHandler(opts)` → `(Request) => Response`. Fetch API only — no Node, no platform globals — so one handler runs on Cloudflare, on the Vite dev server, and in Vitest. Order matters: method, content type, schema, size, origin, rate limit, *then* the model |
| `src/ocr.ts` | The prompt (`OCR_INSTRUCTIONS`), the Anthropic transport, and `readNameplate` — validate against `OcrRead`, retry once with the errors appended, refuse rather than pass something through |
| `src/limit.ts` | Token buckets: one per caller, one for the function. In-memory, therefore per isolate; `take()` is the seam a KV-backed limiter would replace |
| `src/env.ts` | Environment → handler. The only place deployment config is read |
| `src/worker.ts` | `wrangler deploy` entry (`/ocr`); also the shape Vercel/Netlify edge functions take |
| `src/node.ts` | The same handler as connect middleware — how `pnpm dev` mounts it at `/__ocr` |
| `src/eval.ts` | `pnpm ocr:eval <dir>` — the read-correct rate over a directory of photos, scored through the real grammar |
| `src/transport-cli.ts` | **Eval only.** `claude -p` as a transport, for a machine with Claude Code credentials and no raw key. Each read is staged in a fresh directory holding one image, reads path-scoped to it |
| `fixtures/make-plates.py` | The synthetic plate probe: ten rendered nameplates, one variable each, ground truth exact by construction. A regression fixture, never the Sprint 6.1 read rate |
| `wrangler.toml` | Deploy config and every environment variable, commented |

The wire contract is `packages/schemas/src/ocr.ts` (`OcrRequest`, `OcrRead`, `OcrFailure`) — the
bench, the proxy, and the eval all validate against those, so no side can drift.

An `OcrRead` carries two observations about the photograph beside the text: `confidence`, and
`complete` — could the end of the code be seen? Both are the model reporting what it saw, never
judging what the code is. `complete` becomes `Evidence.complete`, which stops `parse` settling an
optional box on "(without code)" when the box was merely never read (see the truncation finding in
`docs/ocr-accuracy.md`). The technician confirms it on the bench alongside the characters.

## Rules

- **Relative imports carry `.ts` suffixes** (unlike every package but `core`, which uses `.js`).
  `apps/web/vite.config.ts` loads `src/node.ts` through plain Node's type stripping, which resolves
  no other extension. The root tsconfig sets `allowImportingTsExtensions` for this.
- **No `node:` imports outside `node.ts`, `eval.ts`, and `transport-cli.ts`.** The handler chain has to run in
  an isolate; those three are host-side only and must never be reachable from `handler.ts` or `worker.ts`.
  That is also why `parseJsonLoose` is duplicated here instead of imported from `@resolver/pipeline`:
  the pipeline's copy lives in a module that writes JSONL through `node:fs`.
- The Anthropic SDK is imported *inside* `complete()`, so nothing loads it until a photo arrives.
- Errors on the wire are short and constant (`the nameplate could not be read`). Upstream detail —
  keys, model ids, response bodies — goes to `onError`, which is the operator's log. `tests/proxy.test.ts`
  asserts both halves of that.
- Rate limits are the only thing standing between a public URL and a bill. Never widen a default
  without a number to justify it, and never move the limit check after the model call.

## Commands

```
pnpm ocr:eval <dir> [--out docs/ocr-accuracy.md]                  # read-correct rate; needs ANTHROPIC_API_KEY
pnpm ocr:eval <dir> --transport cli                               # …or Claude Code credentials, no raw key
python3 packages/proxy/fixtures/make-plates.py <dir>              # the synthetic probe set + its expected.json
ANTHROPIC_API_KEY=… VITE_OCR_URL=/__ocr pnpm dev                  # the bench with the camera card live
pnpm dlx wrangler@latest secret put ANTHROPIC_API_KEY             # deploy: the key is a secret, never a var
pnpm dlx wrangler@latest deploy --config packages/proxy/wrangler.toml
```

`docs/ocr-accuracy.md` holds the protocol and the recorded numbers.

**Photographs.** The default is that they are the curator's own and are not committed. The Sprint
6.1 set is a knowing exception: `fixtures/nameplates/` holds the ten photographs behind the recorded
rate, committed so the number is reproducible against the exact images that produced it. They are
third-party listing photographs, unlicensed, with a `source` locator per file — read that
directory's README before adding to it, changing repository visibility, or republishing any of it.
