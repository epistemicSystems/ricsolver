/**
 * The two ways the pipeline reaches a model (model.ts owns the loop; these only move
 * bytes):
 *
 *  - `anthropicTransport` — the Anthropic SDK. The primary path (TDD §9: the pipeline
 *    runs on the curator's machine and holds the credentials — ANTHROPIC_API_KEY or an
 *    `ant auth login` profile). Source PDFs go up as base64 document blocks; responses
 *    stream so long JSON never hits the HTTP timeout.
 *
 *  - `claudeCliTransport` — Claude Code in print mode (`claude -p --output-format json`).
 *    Same models through the operator's existing Claude Code auth, for machines with no
 *    raw API key. The nested session reads the PDFs itself with its Read tool, so page
 *    ranges are honored without any PDF tooling here. Callers MUST run it hermetically:
 *    pass `cwd` pointing at a staging directory that holds only the source documents
 *    (cli-args.ts stageDocuments), and reads are path-scoped to it — the first
 *    un-staged acceptance run came back byte-identical to the committed transcription
 *    because the nested session had simply read the answer out of the repo.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { repairMessage, type Attempt, type ExtractionTask, type ModelTransport } from "./model";

const documentNotes = (task: ExtractionTask): string =>
  task.documents
    .map((d) => `- ${d.sourceId} — ${d.role}${d.pages ? ` (relevant pages: ${d.pages})` : ""}`)
    .join("\n");

export function anthropicTransport(model = "claude-opus-5"): ModelTransport {
  return {
    name: `api:${model}`,
    async complete(task: ExtractionTask, attempts: Attempt[]): Promise<string> {
      const { default: AnthropicClient } = await import("@anthropic-ai/sdk");
      const client = new AnthropicClient();

      const content: Anthropic.ContentBlockParam[] = task.documents.map((d) => ({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: readFileSync(resolve(d.path)).toString("base64") },
      }));
      content.push({ type: "text", text: `${task.instructions}\n\nThe attached documents, in order:\n${documentNotes(task)}` });

      const messages: Anthropic.MessageParam[] = [{ role: "user", content }];
      for (const a of attempts) {
        messages.push({ role: "assistant", content: a.response });
        messages.push({ role: "user", content: repairMessage(a.errors) });
      }

      const stream = client.messages.stream({ model, max_tokens: 64000, messages });
      const final = await stream.finalMessage();
      return final.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
    },
  };
}

export interface ClaudeCliOptions {
  model?: string;
  /** Wall-clock cap per completion. Default 30 minutes. */
  timeoutMs?: number;
  /**
   * Hermetic working directory for the nested session — a staging dir holding only the
   * source documents. Reads are path-scoped to it (`Read(./**)`), so the session cannot
   * see the repository, and in particular not the committed data a diff compares against.
   */
  cwd?: string;
}

export function claudeCliTransport(opts: ClaudeCliOptions = {}): ModelTransport {
  const timeoutMs = opts.timeoutMs ?? 30 * 60 * 1000;
  return {
    name: opts.model ? `cli:${opts.model}` : "cli",
    async complete(task: ExtractionTask, attempts: Attempt[]): Promise<string> {
      const docPath = (p: string): string => (opts.cwd ? `./${relative(opts.cwd, resolve(p))}` : resolve(p));
      const sections: string[] = [
        task.instructions,
        "",
        "Source documents — read them yourself with the Read tool (it accepts a `pages` range for PDFs; stay within the relevant pages):",
        ...task.documents.map(
          (d) => `- ${d.sourceId}: ${docPath(d.path)} — ${d.role}${d.pages ? `; read pages ${d.pages}` : ""}`,
        ),
        "",
        "Deliverable: your final reply text IS the pipeline's input. Output the complete JSON document as the text of your reply — however long it is. Do not write it to a file and do not reply with a summary; anything other than the JSON itself is discarded.",
      ];
      for (const a of attempts) {
        sections.push("", "--- Your previous attempt produced:", a.response, "", repairMessage(a.errors));
      }
      const args = ["-p", "--output-format", "json", "--allowedTools", opts.cwd ? "Read(./**)" : "Read"];
      if (opts.model) args.push("--model", opts.model);

      const stdout = await run("claude", args, sections.join("\n"), timeoutMs, opts.cwd);
      let envelope: unknown;
      try {
        envelope = JSON.parse(stdout);
      } catch {
        throw new Error(`claude -p did not return a JSON envelope: ${stdout.slice(0, 500)}`);
      }
      const result = (envelope as { result?: unknown }).result;
      if (typeof result !== "string") throw new Error(`claude -p envelope has no string result: ${stdout.slice(0, 500)}`);
      return result;
    },
  };
}

function run(cmd: string, args: string[], input: string, timeoutMs: number, cwd?: string): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"], ...(cwd ? { cwd } : {}) });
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
      if (code !== 0) reject(new Error(`${cmd} exited ${code}: ${Buffer.concat(err).toString().slice(0, 2000)}`));
      else resolvePromise(Buffer.concat(out).toString());
    });
    child.stdin.write(input);
    child.stdin.end();
  });
}
