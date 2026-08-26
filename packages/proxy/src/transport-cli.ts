/**
 * A `claude -p` transport for the accuracy harness — **eval only**.
 *
 * The deployed proxy always reaches the model through the Messages API (`ocr.ts`). This
 * exists for the same reason the pipeline has one (`packages/pipeline/src/transports.ts`):
 * the curator's machine may hold Claude Code credentials and no raw API key, and a read
 * rate that cannot be measured is a read rate nobody has. Whatever ran is recorded with
 * every row, because "which transport" is part of what a number means.
 *
 * It imports `node:child_process`, so it must never be reachable from `handler.ts` or
 * `worker.ts` — only `eval.ts` imports it.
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
import { type Attempt } from "./model.ts";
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
        let envelope: unknown;
        try {
          envelope = JSON.parse(stdout);
        } catch {
          throw new Error(`claude -p did not return a JSON envelope: ${stdout.slice(0, 300)}`);
        }
        const result = (envelope as { result?: unknown }).result;
        if (typeof result !== "string") throw new Error(`claude -p envelope has no string result: ${stdout.slice(0, 300)}`);
        return result;
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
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
