/**
 * The model boundary of the runtime proxy (TDD §7.1, execution plan Sprint 6.1).
 *
 * A photo goes up, a transcription comes back, and it is validated against `OcrRead`
 * before anyone sees it — invalid output is retried with the errors appended, the same
 * discipline the curation pipeline uses (`packages/pipeline/src/model.ts`). The two loops
 * are deliberately separate implementations: the pipeline's writes JSONL through `node:fs`
 * and this one has to run in a serverless isolate with no filesystem.
 *
 * The prompt is transcription-only, and that is the whole safety argument for putting a
 * model in front of the bench: it reads characters, it never reasons about what part they
 * imply. Anything it cannot read is `?`, which the grammar already treats as a hole, so an
 * unsure read degrades into a question the resolver asks — never into a wrong answer.
 */
import type { OcrRead as OcrReadType, OcrRequest } from "@resolver/schemas/ocr";
import { OcrRead } from "@resolver/schemas/ocr";

export type OcrImage = OcrRequest["image"];

/** One rejected round: what came back and why it was refused. */
export interface Attempt {
  response: string;
  errors: string[];
}

export interface OcrTransport {
  readonly name: string;
  /** One completion. `attempts` carries the failed rounds so the transport replays them. */
  complete(image: OcrImage, attempts: Attempt[]): Promise<string>;
}

export const OCR_INSTRUCTIONS = `You transcribe the nameplate of a hydraulic component from a photograph. You are a reader, not an identifier.

Transcribe the ordering code — the model / type code stamped or printed on the plate, usually the longest structured line, often labelled Model, Type, Typ, Code, Mat., or Part.

Rules, in order of importance:
1. Transcribe exactly what is printed, character for character, including spaces, slashes, hyphens, and dots as they appear. Do not normalize spacing, do not expand abbreviations, do not reorder anything.
2. Never complete, correct, or guess a character. If a character is worn, glared, painted over, or cropped, write exactly one "?" for it. If a whole run is illegible and you cannot count the characters, write a single "?" for the run.
3. Do not use knowledge of any manufacturer's code shape to fill a gap or to "fix" a character that looks wrong. A "?" is always the right answer where the photograph does not settle it. A wrong character is far worse than a missing one.
4. Distinguish characters that the plate itself distinguishes only by shape (0/O, 1/I, 5/S, 8/B, 2/Z) only when the photograph settles it; otherwise "?".
5. Put every other legible line — serial number, date code, displacement, pressure rating, patent, distributor sticker — in otherLines, one entry per line, transcribed the same way. Never fold a serial number into the code.
6. If no code-like line is legible at all, return "?" as the text with confidence 0 and put whatever you could read in otherLines.
7. complete answers one question about the photograph: can you see where the code ends? Set it false if the code runs off the edge of the frame or the plate, if its tail is under paint, dirt, or a sticker, or if it wraps to a line the photograph does not show — even when what you did read looks like a whole code. Set it true only when you can see that the code ends where your transcription ends. This is an observation about the photograph, like "?", not a judgement about the code: never reason from what a complete code of this kind would look like.

confidence is your own probability, 0 to 1, that text is character-for-character correct as printed. A "?" you are sure about does not lower it; a character you had to lean on does.

Reply with one JSON object and nothing else:
{"text": "<the code as printed>", "confidence": <0-1>, "complete": <true if you can see the code end, false otherwise>, "otherLines": ["<other legible lines>"]}`;

const repairMessage = (errors: string[]): string =>
  [
    "That response was rejected:",
    ...errors.map((e) => `- ${e}`),
    "",
    "Reply with the corrected JSON object and nothing else. Do not invent characters to satisfy the schema — \"?\" is a legal character in text.",
  ].join("\n");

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

export interface OcrResult {
  read: OcrReadType;
  /** How many completions it took (1 = first try). */
  attempts: number;
  transport: string;
}

/** Read one nameplate to a validated `OcrRead`, retrying invalid output with its errors. */
export async function readNameplate(transport: OcrTransport, image: OcrImage, maxAttempts = 2): Promise<OcrResult> {
  const attempts: Attempt[] = [];
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await transport.complete(image, attempts);
    const parsed = parseJsonLoose(response);
    if ("parseError" in parsed) {
      attempts.push({ response, errors: [parsed.parseError] });
      continue;
    }
    const checked = OcrRead.safeParse(parsed.value);
    if (checked.success) return { read: checked.data, attempts: attempt, transport: transport.name };
    attempts.push({ response, errors: checked.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) });
  }
  const last = attempts[attempts.length - 1];
  throw new Error(`the model did not return a valid read in ${maxAttempts} attempts: ${last?.errors.join("; ") ?? "no attempts"}`);
}

export interface AnthropicOcrOptions {
  apiKey: string;
  /** Default `claude-opus-5`. Whatever is set here is recorded with every eval run. */
  model?: string;
}

/**
 * The Anthropic Messages API with the photo as a base64 image block. Non-streaming: the
 * reply is one small JSON object, and a technician is holding the component while it runs.
 */
export function anthropicOcr(opts: AnthropicOcrOptions): OcrTransport {
  const model = opts.model ?? "claude-opus-5";
  return {
    name: `api:${model}`,
    async complete(image: OcrImage, attempts: Attempt[]): Promise<string> {
      const { default: AnthropicClient } = await import("@anthropic-ai/sdk");
      const client = new AnthropicClient({ apiKey: opts.apiKey });

      const messages: Parameters<typeof client.messages.create>[0]["messages"] = [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
            { type: "text", text: "Transcribe this nameplate." },
          ],
        },
      ];
      for (const a of attempts) {
        messages.push({ role: "assistant", content: a.response });
        messages.push({ role: "user", content: repairMessage(a.errors) });
      }

      const message = await client.messages.create({ model, max_tokens: 8000, system: OCR_INSTRUCTIONS, messages });
      return message.content
        .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("");
    },
  };
}
