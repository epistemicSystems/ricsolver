/**
 * The model boundary of the curation pipeline (TDD §7.2).
 *
 * Prompts request JSON only. Every response is validated against the schemas (and any
 * cross-checks the caller supplies) before it becomes a draft; invalid output is retried
 * with the validation errors appended to the conversation; every request/response pair
 * is appended to a JSONL log under the family's drafts/ directory for audit. The model
 * never touches the committed data files — extraction writes `*.draft.json` only, and
 * the review flow is the sole path from draft to validated.
 *
 * The loop is transport-agnostic: transports live in transports.ts (Anthropic SDK, or
 * Claude Code in print mode) and tests inject fakes.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface SourceDocument {
  /** Official document id, e.g. "AX456267232683en-000101" — the provenance sourceId. */
  sourceId: string;
  /** Path to the local PDF (gitignored under the family's sources/). */
  path: string;
  /** Page range the extraction should read, e.g. "5-8". */
  pages?: string;
  /** What this document contributes; quoted into the prompt. */
  role: string;
}

export interface ExtractionTask {
  instructions: string;
  documents: SourceDocument[];
}

/** One failed round: what the model produced and why it was rejected. */
export interface Attempt {
  response: string;
  errors: string[];
}

export interface ModelTransport {
  readonly name: string;
  /** One completion. `attempts` carries the failed rounds so the transport replays them. */
  complete(task: ExtractionTask, attempts: Attempt[]): Promise<string>;
}

interface SchemaIssueish {
  path: (string | number)[];
  message: string;
}
/** Structural subset of a Zod schema — keeps this module free of a zod import. */
export interface SchemaLike<T> {
  safeParse(x: unknown): { success: true; data: T } | { success: false; error: { issues: SchemaIssueish[] } };
}

export interface ExtractJsonOptions<T> {
  schema: SchemaLike<T>;
  /** Errors a schema can't see (golden parses, cross-file checks); non-empty → retry. */
  crossCheck?: (value: T) => string[];
  /** JSONL audit log, one line per attempt (TDD §7.2). */
  logPath: string;
  /** Total attempts including the first. Default 3. */
  maxAttempts?: number;
}

export interface ExtractJsonResult<T> {
  value: T;
  /** How many completions it took (1 = first try). */
  attempts: number;
}

/** Strip markdown fences and any stray prose around the outermost JSON value. */
export function parseJsonLoose(text: string): { value: unknown } | { parseError: string } {
  let t = text.trim();
  const fence = /^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/.exec(t);
  if (fence) t = fence[1]!.trim();
  const first = Math.min(...[t.indexOf("{"), t.indexOf("[")].filter((i) => i >= 0));
  const last = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (!Number.isFinite(first) || last < first) return { parseError: "no JSON object or array found in the response" };
  try {
    return { value: JSON.parse(t.slice(first, last + 1)) as unknown };
  } catch (e) {
    return { parseError: `JSON.parse failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}

function log(path: string, entry: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, JSON.stringify(entry) + "\n");
}

/**
 * Run one extraction to a validated value: complete → parse → schema → cross-check,
 * feeding every failure back to the model until it validates or attempts run out.
 */
export async function extractJson<T>(transport: ModelTransport, task: ExtractionTask, opts: ExtractJsonOptions<T>): Promise<ExtractJsonResult<T>> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const attempts: Attempt[] = [];
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await transport.complete(task, attempts);
    const errors: string[] = [];
    let value: T | undefined;

    const parsed = parseJsonLoose(response);
    if ("parseError" in parsed) {
      errors.push(parsed.parseError);
    } else {
      const checked = opts.schema.safeParse(parsed.value);
      if (!checked.success) {
        for (const issue of checked.error.issues.slice(0, 40)) errors.push(`${issue.path.join(".") || "(root)"}: ${issue.message}`);
        const extra = checked.error.issues.length - 40;
        if (extra > 0) errors.push(`…and ${extra} more schema issues`);
      } else {
        value = checked.data;
        if (opts.crossCheck) errors.push(...opts.crossCheck(checked.data));
      }
    }

    log(opts.logPath, {
      at: new Date().toISOString(),
      transport: transport.name,
      attempt,
      documents: task.documents.map((d) => ({ sourceId: d.sourceId, pages: d.pages ?? "all" })),
      priorErrors: attempts.map((a) => a.errors),
      response,
      errors,
      ok: errors.length === 0,
    });

    if (errors.length === 0 && value !== undefined) return { value, attempts: attempt };
    attempts.push({ response, errors });
  }
  const last = attempts[attempts.length - 1]!;
  throw new Error(`extraction failed after ${maxAttempts} attempts; last errors:\n  ${last.errors.join("\n  ")}`);
}

/** The repair message appended after a failed round — shared by every transport. */
export function repairMessage(errors: string[]): string {
  return [
    "Your previous output failed validation:",
    ...errors.map((e) => `- ${e}`),
    "",
    "Produce the complete corrected JSON document. Same rules: JSON only, no prose, no code fences, transcribe only what the source documents print.",
  ].join("\n");
}
