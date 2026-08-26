/**
 * The model boundary of the runtime proxy: the discipline every route shares.
 *
 * A model is asked for one JSON object; what comes back is validated — against the schema
 * *and* against whatever the request itself makes true — and a failure is retried once with
 * its own errors appended before the route refuses. Nothing half-valid ever reaches the
 * bench, and a refusal degrades to the deterministic path (type the code, read the section
 * yourself), never to a guess.
 *
 * This is deliberately a separate implementation from the curation pipeline's identical
 * discipline (`packages/pipeline/src/model.ts`): that one writes JSONL audit logs through
 * `node:fs`, and everything here has to run in a serverless isolate with no filesystem.
 */

/** One rejected round: what came back and why it was refused. */
export interface Attempt {
  response: string;
  errors: string[];
}

/** A completion, plus how many rounds it took and which transport ran it. */
export interface Validated<T> {
  value: T;
  /** 1 = first try. */
  attempts: number;
  transport: string;
}

export type Check<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/** The user turn that carries a rejection back. `hint` is the route's own standing warning. */
export function repairMessage(errors: string[], hint?: string): string {
  return [
    "That response was rejected:",
    ...errors.map((e) => `- ${e}`),
    "",
    `Reply with the corrected JSON object and nothing else.${hint ? ` ${hint}` : ""}`,
  ].join("\n");
}

/** Strip fences and any stray prose around the outermost JSON object. */
export function parseJsonLoose(text: string): { value: unknown } | { parseError: string } {
  let t = text.trim();
  const fence = /^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/.exec(t);
  if (fence) t = fence[1]!.trim();
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first < 0 || last < first) return { parseError: "no JSON object found in the response" };
  try {
    return { value: JSON.parse(t.slice(first, last + 1)) as unknown };
  } catch (e) {
    return { parseError: `JSON.parse failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export interface RunOptions<T> {
  /** Recorded on the result; the transport's own name (`api:claude-opus-5`, `fake`). */
  name: string;
  /** One completion. `attempts` carries the failed rounds so the transport can replay them. */
  complete: (attempts: Attempt[]) => Promise<string>;
  /** Schema *and* request-dependent checks, together: whatever the caller cannot accept. */
  validate: (raw: unknown) => Check<T>;
  maxAttempts?: number;
  /** What "rejected" means for this route, e.g. that "?" is a legal character. */
  what: string;
}

/** Ask until the answer validates, or refuse. The one retry loop every route uses. */
export async function runValidated<T>(opts: RunOptions<T>): Promise<Validated<T>> {
  const maxAttempts = opts.maxAttempts ?? 2;
  const attempts: Attempt[] = [];
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await opts.complete(attempts);
    const parsed = parseJsonLoose(response);
    if ("parseError" in parsed) {
      attempts.push({ response, errors: [parsed.parseError] });
      continue;
    }
    const checked = opts.validate(parsed.value);
    if (checked.ok) return { value: checked.value, attempts: attempt, transport: opts.name };
    attempts.push({ response, errors: checked.errors });
  }
  const last = attempts[attempts.length - 1];
  throw new Error(`the model did not return ${opts.what} in ${maxAttempts} attempts: ${last?.errors.join("; ") ?? "no attempts"}`);
}

/** Zod issues as the flat lines a repair message carries. */
export const issueLines = (issues: { path: (string | number | symbol)[]; message: string }[]): string[] =>
  issues.map((i) => `${i.path.map(String).join(".") || "(root)"}: ${i.message}`);

// ---------------------------------------------------------------------------
// The text transport. The nameplate reader sends an image (`ocr.ts`); freeform
// evidence and ask-the-manual send a system prompt and one user turn.
// ---------------------------------------------------------------------------
export interface Prompt {
  system: string;
  user: string;
}

export interface TextTransport {
  readonly name: string;
  complete(prompt: Prompt, attempts: Attempt[]): Promise<string>;
}

export interface AnthropicTextOptions {
  apiKey: string;
  /** Default `claude-opus-5`. */
  model?: string;
  /** The route's standing warning, appended to every rejection. */
  repairHint?: string;
}

/**
 * The Anthropic Messages API, non-streaming: every reply here is one small JSON object and
 * a technician is standing at a bench waiting for it. The SDK is imported inside the call,
 * so an isolate that never answers a question never loads it.
 */
export function anthropicText(opts: AnthropicTextOptions): TextTransport {
  const model = opts.model ?? "claude-opus-5";
  return {
    name: `api:${model}`,
    async complete(prompt: Prompt, attempts: Attempt[]): Promise<string> {
      const { default: AnthropicClient } = await import("@anthropic-ai/sdk");
      const client = new AnthropicClient({ apiKey: opts.apiKey });
      const messages: Parameters<typeof client.messages.create>[0]["messages"] = [{ role: "user", content: prompt.user }];
      for (const a of attempts) {
        messages.push({ role: "assistant", content: a.response });
        messages.push({ role: "user", content: repairMessage(a.errors, opts.repairHint) });
      }
      const message = await client.messages.create({ model, max_tokens: 4000, system: prompt.system, messages });
      return message.content
        .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("");
    },
  };
}
