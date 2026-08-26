/**
 * The two text routes of the runtime model proxy (execution plan Sprint 6.2). What is being
 * proved here is the same thing Sprint 6.1 proved about the reader, one step further out:
 *
 *  1. **The vocabulary is the option set.** Freeform evidence can only ever return a value
 *     the bench offered, for a box the bench said was open, quoted from words the technician
 *     actually wrote. Everything else is rejected, retried with its own errors, and refused —
 *     a description the model cannot map becomes a question the resolver asks, which is safe.
 *  2. **An answer cites, or it is not an answer.** Ask-the-manual may name only the sections
 *     it was handed, must cite one whenever it claims the literature settles the question, and
 *     may not write an identifier that appears nowhere in what it was given. That last check is
 *     the mechanical half of "the model never produces a part number".
 */
import { describe, expect, it } from "vitest";
import { checkSuggestions, type FreeformRequest, type FreeformSuggestions } from "@resolver/schemas/freeform";
import { checkAnswer, unsupportedIdentifiers, type ManualAnswer, type ManualRequest } from "@resolver/schemas/manual";
import { createProxyHandler, routeOf } from "@resolver/proxy/handler";
import { suggestFromDescription } from "@resolver/proxy/freeform";
import { answerFromManual } from "@resolver/proxy/manual";
import type { Attempt, Prompt, TextTransport } from "@resolver/proxy/model";

/** A transport that answers with whatever the test scripted, and records what it was asked. */
function fakeText(...responses: string[]): TextTransport & { calls: { prompt: Prompt; attempts: Attempt[] }[] } {
  const calls: { prompt: Prompt; attempts: Attempt[] }[] = [];
  return {
    name: "fake",
    calls,
    complete(prompt, attempts) {
      calls.push({ prompt, attempts: attempts.map((a) => ({ ...a })) });
      const next = responses[calls.length - 1] ?? responses[responses.length - 1] ?? "";
      return next.startsWith("throw:") ? Promise.reject(new Error(next.slice(6))) : Promise.resolve(next);
    },
  };
}

const DESCRIPTION: FreeformRequest = {
  text: "Splined shaft, SAE B flange, rear ports. Came off a press brake.",
  family: { displayName: "Fixture FX /10", manufacturer: "Fixture", series: "FX" },
  vocabulary: [
    { id: "shaft", label: "Shaft", tokens: [{ value: "S", meaning: "Splined, SAE B" }, { value: "P", meaning: "Parallel keyed" }] },
    { id: "ports", label: "Ports", tokens: [{ value: "R", meaning: "Rear ports" }, { value: "S", meaning: "Side ports" }] },
  ],
};

const suggestion = (over: Partial<FreeformSuggestions["suggestions"][number]> = {}) => ({
  positionId: "shaft",
  value: "S",
  confidence: 0.9,
  quote: "Splined shaft",
  why: "the shaft is named outright",
  ...over,
});
const reply = (body: Partial<FreeformSuggestions>) => JSON.stringify({ suggestions: [], unmatched: [], ...body });

const post = (path: string, body: unknown, headers: Record<string, string> = {}): Request =>
  new Request(`http://proxy.test${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("freeform evidence: the vocabulary is the whole option set", () => {
  it("maps a description onto the family's own values, and says what it could not place", async () => {
    const transport = fakeText(reply({ suggestions: [suggestion(), suggestion({ positionId: "ports", value: "R", quote: "rear ports", confidence: 0.8 })], unmatched: ["Came off a press brake"] }));
    const res = await suggestFromDescription(transport, DESCRIPTION);
    expect(res.attempts).toBe(1);
    expect(res.value.suggestions.map((s) => [s.positionId, s.value])).toEqual([
      ["shaft", "S"],
      ["ports", "R"],
    ]);
    expect(res.value.unmatched).toEqual(["Came off a press brake"]);
    // Every open box and every value it may still take went up; nothing else did.
    expect(transport.calls[0]?.prompt.user).toContain('[shaft] Shaft');
    expect(transport.calls[0]?.prompt.user).toContain('- "P" — Parallel keyed');
  });

  it("suggesting nothing is a legal answer — the resolver asks instead", async () => {
    const res = await suggestFromDescription(fakeText(reply({ unmatched: ["it whines at pressure"] })), DESCRIPTION);
    expect(res.value.suggestions).toEqual([]);
    expect(res.value.unmatched).toEqual(["it whines at pressure"]);
  });

  it("a value outside the box's list is refused, and the retry is told what the list was", async () => {
    const transport = fakeText(reply({ suggestions: [suggestion({ value: "K" })] }), reply({ suggestions: [suggestion()] }));
    const res = await suggestFromDescription(transport, DESCRIPTION);
    expect(res.attempts).toBe(2);
    expect(transport.calls[1]?.attempts[0]?.errors.join(" ")).toContain('"K" is not a legal value of shaft');
    expect(res.value.suggestions).toHaveLength(1);
  });

  it("a box the bench did not offer is refused outright", async () => {
    const transport = fakeText(reply({ suggestions: [suggestion({ positionId: "rot", value: "R" })] }));
    await expect(suggestFromDescription(transport, DESCRIPTION)).rejects.toThrow(/not one of the open positions/);
    expect(transport.calls).toHaveLength(2);
  });

  it("a quote the technician never wrote is refused: the model may not add observations", async () => {
    const transport = fakeText(reply({ suggestions: [suggestion({ quote: "tapered shaft, keyed" })] }));
    await expect(suggestFromDescription(transport, DESCRIPTION)).rejects.toThrow(/does not appear in the description/);
  });

  it("one box, one suggestion — a second opinion about the same box is refused", () => {
    const errors = checkSuggestions(DESCRIPTION, { suggestions: [suggestion(), suggestion({ value: "P", quote: "Splined shaft" })], unmatched: [] });
    expect(errors.join(" ")).toContain("one suggestion per position");
  });

  it("punctuation and case are the plate's business, not the technician's", () => {
    expect(checkSuggestions(DESCRIPTION, { suggestions: [suggestion({ quote: "SAE-B flange" })], unmatched: [] })).toEqual([]);
  });
});

describe("ask-the-manual: an answer cites, or it is not an answer", () => {
  const REQUEST: ManualRequest = {
    question: "What torque do the support plate screws take?",
    family: { displayName: "Vickers VQ (design 20)", manufacturer: "Vickers", series: "VQ", revision: "20" },
    spec: [{ label: "Capacity", value: "12" }],
    parts: [{ itemNo: "7", partNo: "413834", desc: "Screw" }],
    sections: [
      { id: "vq-reverse-rotation", title: "Reversing a cartridge kit's rotation", sourceId: "AX438768117869en-000101", locator: "p. 2, note: remove the two 413834 screws, torque to 50 lb·in" },
      { id: "vq-cartridge-replacement", title: "Cartridge kit replacement", sourceId: "AX438768117869en-000101", locator: "p. 2, exploded view" },
    ],
  };
  const answer = (over: Partial<ManualAnswer> = {}): string =>
    JSON.stringify({ answer: "The note on p. 2 gives 50 lb·in for the two screws.", covered: true, citations: [{ sectionId: "vq-reverse-rotation" }], ...over });

  it("answers from the sections it was given, and names the one it read", async () => {
    const transport = fakeText(answer());
    const res = await answerFromManual(transport, REQUEST);
    expect(res.value.covered).toBe(true);
    expect(res.value.citations.map((c) => c.sectionId)).toEqual(["vq-reverse-rotation"]);
    // The sections, the specification and the applicable parts are the whole of the context.
    expect(transport.calls[0]?.prompt.user).toContain("[vq-reverse-rotation]");
    expect(transport.calls[0]?.prompt.user).toContain("item 7 — 413834 — Screw");
  });

  it("\"the literature here does not say\" is a good answer, and needs no citation", async () => {
    const res = await answerFromManual(fakeText(answer({ answer: "The sections the bench carries index the cartridge work only; they do not give a shaft seal clearance.", covered: false, citations: [] })), REQUEST);
    expect(res.value.covered).toBe(false);
    expect(res.value.citations).toEqual([]);
  });

  it("a section nobody supplied cannot be cited", () => {
    expect(checkAnswer(REQUEST, { answer: "See the overhaul section.", covered: true, citations: [{ sectionId: "vq-overhaul" }] }).join(" ")).toContain("not one of the sections you were given");
  });

  it("an answer that claims the literature settles it must say where", () => {
    expect(checkAnswer(REQUEST, { answer: "Torque them to 50 lb·in.", covered: true, citations: [] }).join(" ")).toContain("must cite the section that settles it");
  });

  it("a part number that appears in no section, spec or parts list is refused", async () => {
    const transport = fakeText(answer({ answer: "Order screw kit 923771 and torque to 50 lb·in." }));
    await expect(answerFromManual(transport, REQUEST)).rejects.toThrow(/"923771" appears in none of the sections/);
    expect(transport.calls).toHaveLength(2);
  });

  it("…but the identifiers it was handed may be repeated, however they are respelled", () => {
    expect(checkAnswer(REQUEST, { answer: "The two screws (413-834) take 50 lb·in — AX438768117869en-000101.", covered: true, citations: [{ sectionId: "vq-reverse-rotation" }] })).toEqual([]);
  });

  it("figures, sizes and page numbers are not identifiers", () => {
    expect(unsupportedIdentifiers("Torque to 50 lb·in, p. 12, M8 screws, 0.05 mm end float.", ["nothing at all"])).toEqual([]);
    expect(unsupportedIdentifiers("Order R900561274.", ["nothing at all"])).toEqual(["R900561274"]);
  });
});

describe("the proxy gate, over three routes", () => {
  it("routes /ocr, /freeform and /manual — and / is the reader, because a dev mount strips its prefix", () => {
    expect(routeOf("http://p/ocr")).toBe("ocr");
    expect(routeOf("http://p/")).toBe("ocr");
    expect(routeOf("http://p/freeform")).toBe("freeform");
    expect(routeOf("http://p/manual/")).toBe("manual");
    expect(routeOf("http://p/anything")).toBeNull();
  });

  it("answers a description with suggestions, and refuses a request that is not one", async () => {
    const handler = createProxyHandler({ textTransport: fakeText(reply({ suggestions: [suggestion()] })) });
    const ok = await handler(post("/freeform", DESCRIPTION));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ suggestions: [suggestion()], unmatched: [] });

    const bad = await handler(post("/freeform", { text: "splined", family: DESCRIPTION.family }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toContain("not a FreeformRequest");
  });

  it("a route with no transport configured is 503, and never a guess", async () => {
    const handler = createProxyHandler({ transport: { name: "fake", complete: () => Promise.resolve("{}") } });
    expect((await handler(post("/freeform", DESCRIPTION))).status).toBe(503);
    expect((await handler(post("/manual", { question: "x" }))).status).toBe(400);
    expect((await handler(post("/nowhere", DESCRIPTION))).status).toBe(404);
  });

  it("a model that cannot be held to the vocabulary is a 502 with nothing of the upstream in it", async () => {
    const seen: unknown[] = [];
    const handler = createProxyHandler({ textTransport: fakeText(reply({ suggestions: [suggestion({ positionId: "rot" })] })), onError: (e) => seen.push(e) });
    const res = await handler(post("/freeform", DESCRIPTION));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "the description could not be read" });
    expect(String(seen[0])).toContain("not one of the open positions");
  });

  it("a question is a question, not a document: the text routes cap the body", async () => {
    const transport = fakeText(reply({}));
    const handler = createProxyHandler({ textTransport: transport, maxTextBytes: 512 });
    const res = await handler(post("/freeform", { ...DESCRIPTION, text: "x".repeat(600) }));
    expect(res.status).toBe(413);
    expect(transport.calls).toHaveLength(0);
  });

  it("the buckets are the function's, not the route's: reads and questions share the ceiling", async () => {
    const text = fakeText(reply({}));
    const handler = createProxyHandler({
      transport: { name: "fake", complete: () => Promise.resolve(JSON.stringify({ text: "FX", confidence: 1, complete: true, otherLines: [] })) },
      textTransport: text,
      perClient: { capacity: 2, perMinute: 1 },
    });
    const question: ManualRequest = {
      question: "What is the end float?",
      family: { displayName: "Fixture FX /10", manufacturer: "Fixture", series: "FX", revision: "10" },
      spec: [],
      parts: [],
      sections: [{ id: "fx-overhaul", title: "Overhaul", sourceId: "fixture", locator: "§1" }],
    };
    expect((await handler(post("/ocr", { image: { mediaType: "image/jpeg", data: "/9j/4AAQ" } }))).status).toBe(200);
    expect((await handler(post("/freeform", DESCRIPTION))).status).toBe(200);
    expect((await handler(post("/manual", question))).status).toBe(429);
    // And the refused caller never reached the model: only the freeform call was ever made.
    expect(text.calls).toHaveLength(1);
  });
});
