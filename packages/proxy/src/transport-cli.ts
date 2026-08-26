/**
 * `claude -p` transports for the harnesses — **eval and smoke test only**.
 *
 * The deployed proxy always reaches the model through the Messages API (`ocr.ts`). This
 * exists for the same reason the pipeline has one (`packages/pipeline/src/transports.ts`):
 * the curator's machine may hold Claude Code credentials and no raw API key, and a read
 * rate that cannot be measured is a read rate nobody has. Whatever ran is recorded with
 * every row, because "which transport" is part of what a number means.
 *
 * It imports `node:child_process`, so it must never be reachable from `handler.ts` or
 * `worker.ts` — only `eval.ts` and `smoke.ts` import it.
 *
 * **Hermetic by construction.** Each read runs in a fresh directory holding exactly one
 * image, with reads path-scoped to it (`Read(./**)`). The pipeline's first acceptance run
 * came back byte-identical to the committed answer because the nested session had simply
 * read it out of the repo (`docs/pipeline-acceptance.md`); here the answer lives in
 * `expected.json`, which must therefore be unreachable from the session's cwd.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repairMessage, type Attempt, type Prompt, type TextTransport } from "./model.ts";
import { OCR_INSTRUCTIONS, type OcrImage, type OcrTransport } from "./ocr.ts";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export interface ClaudeCliOcrOptions {
  model?: string;
  /** Wall-clock cap per read. Default 5 minutes — a transcription is not an extraction. */
  timeoutMs?: number;
}

export function claudeCliOcr(opts: ClaudeCliOcrOptions = {}): OcrTransport {
  const timeoutMs = opts.timeoutMs ?? 5 * 60 * 1000;
  return {
    name: opts.model ? `cli:${opts.model}` : "cli",
    async complete(image: OcrImage, attempts: Attempt[]): Promise<string> {
      // One image, one directory, nothing else the session could read.
      const dir = mkdtempSync(join(tmpdir(), "ocr-read-"));
      const file = `plate.${EXT[image.mediaType] ?? "jpg"}`;
      writeFileSync(join(dir, file), Buffer.from(image.data, "base64"));
      try {
        const sections = [
          OCR_INSTRUCTIONS,
          "",
          `The photograph is ./${file} — read it with the Read tool, which renders images.`,
          "",
          "Deliverable: your final reply text IS the harness's input. Output the JSON object as the text of your reply. Do not write it to a file and do not reply with a summary; anything other than the JSON itself is discarded.",
        ];
        for (const a of attempts) {
          sections.push("", "--- Your previous attempt produced:", a.response, "", "That was rejected:", ...a.errors.map((e) => `- ${e}`), "", 'Reply with the corrected JSON object and nothing else. Do not invent characters to satisfy the schema — "?" is a legal character in text.');
        }
        const args = ["-p", "--output-format", "json", "--allowedTools", "Read(./**)"];
        if (opts.model) args.push("--model", opts.model);

        const stdout = await run("claude", args, sections.join("\n"), timeoutMs, dir);
        return resultOf(stdout);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

/** `claude -p --output-format json` wraps the reply in an envelope; the reply is `result`. */
export function resultOf(stdout: string): string {
  let envelope: unknown;
  try {
    envelope = JSON.parse(stdout);
  } catch {
    throw new Error(`claude -p did not return a JSON envelope: ${stdout.slice(0, 300)}`);
  }
  const result = (envelope as { result?: unknown }).result;
  if (typeof result !== "string") throw new Error(`claude -p envelope has no string result: ${stdout.slice(0, 300)}`);
  return result;
}

function run(cmd: string, args: string[], input: string, timeoutMs: number, cwd: string): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"], cwd });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`${cmd} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    child.stdout.on("data", (c: Buffer) => out.push(c));
    child.stderr.on("data", (c: Buffer) => err.push(c));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(`${cmd} exited ${code}: ${Buffer.concat(err).toString().slice(0, 500)}`));
      else resolvePromise(Buffer.concat(out).toString());
    });
    child.stdin.write(input);
    child.stdin.end();
  });
}

/** Every tool that could reach the repo, the network, or another session. `-p` cannot prompt for one anyway; say it out loud. */
const DENIED = ["Read", "Glob", "Grep", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];

export interface ClaudeCliTextOptions {
  model?: string;
  /** Wall-clock cap per call. Default 5 minutes; a suggestion or an answer is one small object. */
  timeoutMs?: number;
  /** The route's standing warning, repeated on every rejection (`FREEFORM_REPAIR_HINT`, `MANUAL_REPAIR_HINT`). */
  repairHint?: string;
}

/**
 * The same transport for the two text routes (`freeform.ts`, `manual.ts`) — **smoke test
 * only** (`smoke.ts`), for the same reason: a prompt that has only ever met a scripted
 * transport has not been tested.
 *
 * Hermetic the same way, and here it matters more than it does for a photograph: the
 * family's grammar and its procedures are files in this repo, so a nested session that
 * could read them would answer from the data instead of from the request, and the run
 * would prove nothing. It gets an empty directory and no tools at all — verified: asked to
 * read `data/families/fixture-tiny/grammar.json`, the session replies that it cannot.
 */
export function claudeCliText(opts: ClaudeCliTextOptions = {}): TextTransport {
  const timeoutMs = opts.timeoutMs ?? 5 * 60 * 1000;
  return {
    name: opts.model ? `cli:${opts.model}` : "cli",
    async complete(prompt: Prompt, attempts: Attempt[]): Promise<string> {
      // Nothing in it, and nothing it may reach: the request is the whole of what it knows.
      const dir = mkdtempSync(join(tmpdir(), "assist-ask-"));
      try {
        const sections = [
          prompt.user,
          "",
          "Deliverable: your final reply text IS the harness's input. Output the JSON object as the text of your reply. Do not write it to a file and do not reply with a summary; anything other than the JSON itself is discarded.",
        ];
        // No assistant turn to replay in `-p`, so a rejected round is quoted into the prompt.
        for (const a of attempts) {
          sections.push("", "--- Your previous attempt produced:", a.response, "", repairMessage(a.errors, opts.repairHint));
        }
        const args = ["-p", "--output-format", "json", "--append-system-prompt", prompt.system, "--disallowedTools", ...DENIED];
        if (opts.model) args.push("--model", opts.model);

        const stdout = await run("claude", args, sections.join("\n"), timeoutMs, dir);
        return resultOf(stdout);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}
