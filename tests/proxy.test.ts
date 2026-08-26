/**
 * The runtime model proxy (execution plan Sprint 6.1). Two things are being proved here:
 *
 *  1. The proxy is a *gate*. Everything cheap happens before the model is reached — method,
 *     content type, schema, size, origin, rate limit — because every call past that point
 *     costs money and the function has no authentication.
 *  2. A model can only ever produce an `OcrRead`. Malformed output is retried and then
 *     refused; it never reaches the bench as a 200, and a failure degrades to "type the
 *     code", never to a guess.
 *
 * The scoring half (`eval.ts`) is tested on the fixture grammar, where "wrong" and "left a
 * hole" are the distinction the whole safety story rests on.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadFamily } from "@resolver/core";
import { createOcrHandler, base64Bytes } from "@resolver/proxy/handler";
import { Buckets } from "@resolver/proxy/limit";
import { parseJsonLoose, type Attempt } from "@resolver/proxy/model";
import { readNameplate, type OcrTransport } from "@resolver/proxy/ocr";
import { markdownReport, scoreRead, summarize, type ScoredRead } from "@resolver/proxy/eval";

const IMAGE = { mediaType: "image/jpeg" as const, data: "/9j/4AAQSkZJRg==" };
const post = (body: unknown, headers: Record<string, string> = {}): Request =>
  new Request("http://proxy.test/ocr", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

/** A transport that answers with whatever the test scripted, and counts its calls. */
function fakeTransport(...responses: string[]): OcrTransport & { calls: Attempt[][] } {
  const calls: Attempt[][] = [];
  return {
    name: "fake",
    calls,
    complete(_image, attempts) {
      calls.push(attempts.map((a) => ({ ...a })));
      const next = responses[calls.length - 1] ?? responses[responses.length - 1] ?? "";
      return next.startsWith("throw:") ? Promise.reject(new Error(next.slice(6))) : Promise.resolve(next);
    },
  };
}

const goodRead = JSON.stringify({ text: "FX 45 ?/10-N", confidence: 0.82, complete: true, otherLines: ["S/N 4471-2"] });

describe("ocr proxy: the gate", () => {
  it("reads a nameplate and returns the validated read", async () => {
    const transport = fakeTransport(goodRead);
    const handler = createOcrHandler({ transport });
    const res = await handler(post({ image: IMAGE }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "FX 45 ?/10-N", confidence: 0.82, complete: true, otherLines: ["S/N 4471-2"] });
  });

  it("refuses anything that is not a POSTed OcrRequest, without calling the model", async () => {
    const transport = fakeTransport(goodRead);
    const handler = createOcrHandler({ transport });
    expect((await handler(new Request("http://proxy.test/ocr"))).status).toBe(405);
    expect((await handler(new Request("http://proxy.test/ocr", { method: "POST", body: "{}" }))).status).toBe(415);
    expect((await handler(post("not an object"))).status).toBe(400);
    expect((await handler(post({ image: { mediaType: "image/gif", data: "x" } }))).status).toBe(400);
    expect((await handler(post({ image: { mediaType: "image/jpeg" } }))).status).toBe(400);
    expect(transport.calls).toHaveLength(0);
  });

  it("refuses an oversized image before the model sees it", async () => {
    const transport = fakeTransport(goodRead);
    const handler = createOcrHandler({ transport, maxImageBytes: 1024 });
    const res = await handler(post({ image: { mediaType: "image/jpeg", data: "A".repeat(4096) } }));
    expect(res.status).toBe(413);
    expect(transport.calls).toHaveLength(0);
    expect(base64Bytes("A".repeat(4096))).toBe(3072);
    expect(base64Bytes("QQ==")).toBe(1);
  });

  it("rate-limits per bench and for the function as a whole, and says how long to wait", async () => {
    const transport = fakeTransport(goodRead);
    let clock = 0;
    const handler = createOcrHandler({
      transport,
      perClient: { capacity: 2, perMinute: 2 },
      global: { capacity: 10, perMinute: 10 },
      now: () => clock,
      clientKey: (req) => req.headers.get("x-real-ip") ?? "unknown",
    });
    const fromBench = (ip: string) => handler(post({ image: IMAGE }, { "x-real-ip": ip }));

    expect((await fromBench("10.0.0.1")).status).toBe(200);
    expect((await fromBench("10.0.0.1")).status).toBe(200);
    const refused = await fromBench("10.0.0.1");
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("30");
    expect(await refused.json()).toMatchObject({ retryAfterSeconds: 30 });
    // Another bench has its own bucket, and the model was reached only for the reads that passed.
    expect((await fromBench("10.0.0.2")).status).toBe(200);
    expect(transport.calls).toHaveLength(3);
    // The bucket refills continuously.
    clock += 30_000;
    expect((await fromBench("10.0.0.1")).status).toBe(200);
  });

  it("the global bucket is the spend ceiling, whoever is calling", async () => {
    const transport = fakeTransport(goodRead);
    let clock = 0;
    const handler = createOcrHandler({ transport, perClient: { capacity: 5, perMinute: 5 }, global: { capacity: 2, perMinute: 2 }, now: () => clock, clientKey: (req) => req.headers.get("x-real-ip") ?? "?" });
    expect((await handler(post({ image: IMAGE }, { "x-real-ip": "10.0.0.1" }))).status).toBe(200);
    expect((await handler(post({ image: IMAGE }, { "x-real-ip": "10.0.0.2" }))).status).toBe(200);
    expect((await handler(post({ image: IMAGE }, { "x-real-ip": "10.0.0.3" }))).status).toBe(429);
    expect(transport.calls).toHaveLength(2);
  });

  it("answers only the origins it was configured for", async () => {
    const transport = fakeTransport(goodRead);
    const handler = createOcrHandler({ transport, allowedOrigins: ["https://bench.example"] });

    const allowed = await handler(post({ image: IMAGE }, { origin: "https://bench.example" }));
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://bench.example");

    const preflight = await handler(new Request("http://proxy.test/ocr", { method: "OPTIONS", headers: { origin: "https://bench.example" } }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-methods")).toContain("POST");

    const stranger = await handler(post({ image: IMAGE }, { origin: "https://not-us.example" }));
    expect(stranger.status).toBe(403);
    expect(stranger.headers.get("access-control-allow-origin")).toBeNull();
    // A cross-origin caller we do not know never costs a model call.
    expect(transport.calls).toHaveLength(1);
  });

  it("a model failure is a 502 that leaks nothing, not a guess", async () => {
    const errors: unknown[] = [];
    const transport = fakeTransport("throw:401 invalid x-api-key sk-ant-secret");
    const handler = createOcrHandler({ transport, onError: (e) => errors.push(e) });
    const res = await handler(post({ image: IMAGE }));
    expect(res.status).toBe(502);
    expect(await res.text()).toBe(JSON.stringify({ error: "the nameplate could not be read" }));
    expect(String(errors[0])).toContain("sk-ant-secret"); // the operator sees it; the wire does not
  });
});

describe("ocr proxy: only an OcrRead can come back", () => {
  it("retries malformed output with the reason, then answers on the corrected read", async () => {
    const transport = fakeTransport("I think that says A10VSO 45.", goodRead);
    const handler = createOcrHandler({ transport });
    const res = await handler(post({ image: IMAGE }));
    expect(res.status).toBe(200);
    expect(transport.calls[1]?.[0]?.errors).toEqual(["no JSON object found in the response"]);
  });

  it("refuses a read that does not validate rather than passing it through", async () => {
    const transport = fakeTransport(JSON.stringify({ text: "FX 45", confidence: 7, otherLines: [] }));
    const handler = createOcrHandler({ transport });
    const res = await handler(post({ image: IMAGE }));
    expect(res.status).toBe(502);
    expect(transport.calls).toHaveLength(2);
    expect(transport.calls[1]?.[0]?.errors.join()).toContain("confidence");
  });

  it("accepts JSON wrapped in a fence or in prose", async () => {
    expect(parseJsonLoose("```json\n{\"a\":1}\n```")).toEqual({ value: { a: 1 } });
    expect(parseJsonLoose("Here you go: {\"a\":1} — hope that helps")).toEqual({ value: { a: 1 } });
    expect(parseJsonLoose("no json here")).toMatchObject({ parseError: expect.stringContaining("no JSON object") });
  });

  it("gives up after the configured attempts instead of looping on a broken model", async () => {
    const transport = fakeTransport("nope", "still nope", "nope again");
    await expect(readNameplate(transport, IMAGE, 3)).rejects.toThrow(/did not return a valid read in 3 attempts/);
    expect(transport.calls).toHaveLength(3);
  });
});

describe("the deployed chain stays isolate-safe", () => {
  // The proxy runs in a serverless isolate: no filesystem, no child processes. The rule is
  // written in packages/proxy/CLAUDE.md; this is what keeps it true. `node.ts`, `eval.ts`,
  // and `transport-cli.ts` are host-side tools and are deliberately not in this list.
  const DEPLOYED = ["handler.ts", "worker.ts", "env.ts", "ocr.ts", "limit.ts"];

  it("imports no node: builtin anywhere the worker can reach", () => {
    for (const file of DEPLOYED) {
      const src = readFileSync(join(process.cwd(), "packages", "proxy", "src", file), "utf8");
      const offenders = [...src.matchAll(/from\s+"(node:[^"]+)"/g)].map((m) => m[1]);
      expect(offenders, `${file} must not import a node: builtin`).toEqual([]);
    }
  });

  it("loads the Anthropic SDK inside the call, never at module scope", () => {
    const src = readFileSync(join(process.cwd(), "packages", "proxy", "src", "ocr.ts"), "utf8");
    expect(src).not.toMatch(/^import .*@anthropic-ai\/sdk/m);
    expect(src).toMatch(/await import\("@anthropic-ai\/sdk"\)/);
  });
});

describe("token bucket", () => {
  it("refills at its rate and never exceeds its capacity", () => {
    let clock = 0;
    const buckets = new Buckets({ capacity: 3, perMinute: 60 }, () => clock);
    expect([buckets.take("a").ok, buckets.take("a").ok, buckets.take("a").ok]).toEqual([true, true, true]);
    expect(buckets.take("a")).toEqual({ ok: false, retryAfterSeconds: 1 });
    clock += 1000;
    expect(buckets.take("a").ok).toBe(true);
    clock += 600_000; // idle for ten minutes
    expect([buckets.take("a").ok, buckets.take("a").ok, buckets.take("a").ok, buckets.take("a").ok]).toEqual([true, true, true, false]);
  });
});

describe("read scoring: wrong is not the same as not done", () => {
  const bundle = loadFamily(join(process.cwd(), "data", "families", "fixture-tiny"));
  const golden = bundle.grammar.examples[0]!.code;

  it("an exact read scores exact", () => {
    expect(scoreRead(golden, golden, bundle)).toMatchObject({ verdict: "exact", wrongPositions: [], holePositions: [] });
  });

  it("an unreadable character is a hole, and holes are safe", () => {
    const withHole = golden.replace(/\d/, "?");
    const score = scoreRead(withHole, golden, bundle);
    expect(score.verdict).toBe("holes");
    expect(score.wrongPositions).toEqual([]);
    expect(score.holePositions.length).toBeGreaterThan(0);
  });

  it("a character read as a different legal value is wrong, whatever it parses to", () => {
    const p = bundle.grammar.positions.find((x) => x.tokens.length > 1 && x.tokens.every((t) => t.value !== ""))!;
    const [a, b] = [p.tokens[0]!.value, p.tokens[1]!.value];
    const from = golden.includes(a) ? a : b;
    const to = from === a ? b : a;
    const score = scoreRead(golden.replace(from, to), golden, bundle);
    expect(score.verdict).toBe("wrong");
    expect(score.wrongPositions).toContain(p.id);
  });

  it("scores as text when no family is named", () => {
    expect(scoreRead(" a10vso 45 ", "A10VSO 45", null).verdict).toBe("exact");
    expect(scoreRead("A10VSO ?5", "A10VSO 45", null)).toMatchObject({ verdict: "holes" });
    expect(scoreRead("A10VSO 55", "A10VSO 45", null)).toMatchObject({ verdict: "wrong" });
  });

  it("the report separates the three verdicts and counts what never put a wrong value in a packet", () => {
    const rows: ScoredRead[] = [
      { file: "1.jpg", expected: "AA", read: "AA", confidence: 0.9, complete: true, otherLines: [], note: undefined, familyId: undefined, attempts: 1, verdict: "exact", wrongPositions: [], holePositions: [] },
      { file: "2.jpg", expected: "AA", read: "A?", confidence: 0.5, complete: true, otherLines: [], note: "glare", familyId: undefined, attempts: 1, verdict: "holes", wrongPositions: [], holePositions: ["char 2"] },
      { file: "3.jpg", expected: "AA", read: "AB", confidence: 0.7, complete: true, otherLines: [], note: undefined, familyId: undefined, attempts: 1, verdict: "wrong", wrongPositions: ["char 2"], holePositions: [] },
    ];
    expect(summarize(rows)).toEqual({ total: 3, exact: 1, holes: 1, wrong: 1, safe: 2 });
    const md = markdownReport(rows, { model: "claude-opus-5", at: "2026-08-26", dir: "/photos" });
    expect(md).toContain("exact 1 (33%)");
    expect(md).toContain("**wrong at char 2**");
    expect(md).toContain("2 of 3 reads (67%)");
  });

  it("a read that spans two lines stays inside one table row", () => {
    // A plate whose code wraps is transcribed as it appears, newline and all. Left raw, that
    // newline ends the row early and splits the table in two.
    const rows: ScoredRead[] = [
      { file: "1.jpg", expected: "A10VSO100 DFR1/31R-PPA12N00", read: "A10VS?100 DFR1/31R-\nPPA12N00", confidence: 0.5, complete: true, otherLines: [], note: "code wraps | two lines", familyId: "rexroth-a10vso-31", attempts: 1, verdict: "holes", wrongPositions: [], holePositions: ["mode"] },
    ];
    const md = markdownReport(rows, { model: "claude-opus-5", at: "2026-08-26", dir: "/photos" });
    const body = md.split("\n").filter((l) => l.startsWith("| 1.jpg"));
    expect(body).toHaveLength(1);
    expect(body[0]).toContain("`A10VS?100 DFR1/31R- PPA12N00`");
    // A pipe in free text would do the same; it is escaped rather than dropped.
    expect(body[0]).toContain("code wraps \\| two lines");
  });

  it("a photograph that produced no read is reported apart from the three verdicts", () => {
    const rows: ScoredRead[] = [
      { file: "1.jpg", expected: "AA", read: "AA", confidence: 0.9, complete: true, otherLines: [], note: undefined, familyId: undefined, attempts: 1, verdict: "exact", wrongPositions: [], holePositions: [] },
    ];
    const md = markdownReport(rows, { model: "claude-opus-5", at: "2026-08-26", dir: "/photos" }, [
      { file: "9.jpg", note: "thumb over the plate", error: "the model did not return a valid read in 2 attempts" },
    ]);
    // The rates stay about reads; a failed call is an operational fact and says so.
    expect(md).toContain("exact 1 (100%)");
    expect(md).toContain("**1 photograph produced no read at all**");
    expect(md).toContain("`9.jpg` (thumb over the plate) — the model did not return a valid read in 2 attempts");
  });
});
