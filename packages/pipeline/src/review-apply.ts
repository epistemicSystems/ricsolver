/**
 * Review, write side (TDD §7.2 step 4): apply accept/reject decisions to a family
 * directory on disk.
 *
 * Reads the directory's raw JSON, pre-validates it, applies the decisions
 * (@resolver/schemas/review), re-validates the outcome against the schemas and the
 * cross-file checks, and only then rewrites the files that changed — all-or-nothing:
 * a single failed decision writes nothing. Every request and outcome is appended to
 * `<dir>/drafts/review-log.jsonl` (gitignored) for audit.
 *
 * Called by the dev-server endpoint in apps/web/vite.config.ts, and runnable headless:
 *
 *   pnpm review:apply <familyId> <decisions.json>
 *
 * where decisions.json is `{ "reviewer": "…", "decisions": [{ "ref", "expect", "action", "note?" }] }`.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Diagram, FamilyBundle, checkBundle, checkDiagram } from "@resolver/schemas";
import { applyReview, type FamilyFiles, type ReviewDecision, type ReviewFinding } from "@resolver/schemas/review";

export interface ReviewApplyInput {
  reviewer: string;
  decisions: ReviewDecision[];
  /** ISO datetime for validatedAt; defaults to now. */
  validatedAt?: string;
}

export interface ReviewApplyResult {
  ok: boolean;
  familyId: string;
  accepted: number;
  findings: ReviewFinding[];
  errors: string[];
  /** Files rewritten, relative to the family directory. */
  wrote: string[];
}

const FILES = ["family", "grammar", "bom", "kits", "procedures", "discriminators"] as const;

const readJson = (dir: string, name: string): unknown =>
  existsSync(join(dir, name)) ? JSON.parse(readFileSync(join(dir, name), "utf8")) : undefined;

/** Validate a raw file set the same way `pnpm validate` does; returns error strings. */
function validateFiles(files: FamilyFiles): string[] {
  const bundle = FamilyBundle.safeParse({
    family: files.family ?? null,
    grammar: files.grammar ?? null,
    bom: files.bom ?? [],
    kits: files.kits ?? [],
    procedures: files.procedures ?? [],
    discriminators: files.discriminators ?? [],
  });
  if (!bundle.success) return bundle.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  const errors = checkBundle(bundle.data);
  if (files.diagram !== undefined && files.diagram !== null) {
    const d = Diagram.safeParse(files.diagram);
    if (!d.success) errors.push(...d.error.issues.map((i) => `diagram.${i.path.join(".")}: ${i.message}`));
    else errors.push(...checkDiagram(bundle.data, d.data));
  }
  return errors;
}

export function applyReviewToDir(dir: string, input: ReviewApplyInput): ReviewApplyResult {
  const familyId = str((readJson(dir, "family.json") as Record<string, unknown> | undefined)?.familyId);
  const files: FamilyFiles = {
    family: readJson(dir, "family.json"),
    grammar: readJson(dir, "grammar.json"),
    bom: readJson(dir, "bom.json") ?? [],
    kits: readJson(dir, "kits.json") ?? [],
    procedures: readJson(dir, "procedures.json") ?? [],
    discriminators: readJson(dir, "discriminators.json") ?? [],
    diagram: readJson(dir, "diagram.json"),
  };

  const result = (ok: boolean, accepted: number, findings: ReviewFinding[], errors: string[], wrote: string[]): ReviewApplyResult => {
    const out: ReviewApplyResult = { ok, familyId, accepted, findings, errors, wrote };
    log(dir, input, out);
    return out;
  };

  const before = validateFiles(files);
  if (before.length) return result(false, 0, [], before.map((e) => `pre-check: ${e}`), []);

  const outcome = applyReview(files, {
    reviewer: input.reviewer,
    validatedAt: input.validatedAt ?? new Date().toISOString(),
    decisions: input.decisions,
  });
  if (outcome.errors.length) return result(false, 0, outcome.findings, outcome.errors, []);

  const after = validateFiles(outcome.files);
  if (after.length) return result(false, 0, outcome.findings, after.map((e) => `post-check: ${e}`), []);

  const wrote: string[] = [];
  for (const name of FILES) {
    const file = `${name}.json`;
    const next = JSON.stringify((outcome.files as unknown as Record<string, unknown>)[name], null, 2) + "\n";
    const prevPath = join(dir, file);
    const prev = existsSync(prevPath) ? readFileSync(prevPath, "utf8") : undefined;
    if (prev !== next) {
      writeFileSync(prevPath, next);
      wrote.push(file);
    }
  }
  if (outcome.files.diagram !== undefined && outcome.files.diagram !== null) {
    const next = JSON.stringify(outcome.files.diagram, null, 2) + "\n";
    const prevPath = join(dir, "diagram.json");
    const prev = existsSync(prevPath) ? readFileSync(prevPath, "utf8") : undefined;
    if (prev !== next) {
      writeFileSync(prevPath, next);
      wrote.push("diagram.json");
    }
  }
  return result(true, outcome.accepted, outcome.findings, [], wrote);
}

const str = (x: unknown): string => (typeof x === "string" ? x : "");

/** Append the request and outcome to drafts/review-log.jsonl (gitignored) for audit. */
function log(dir: string, input: ReviewApplyInput, out: ReviewApplyResult): void {
  try {
    mkdirSync(join(dir, "drafts"), { recursive: true });
    const entry = {
      at: input.validatedAt ?? new Date().toISOString(),
      reviewer: input.reviewer,
      decisions: input.decisions,
      ok: out.ok,
      accepted: out.accepted,
      findings: out.findings,
      errors: out.errors,
      wrote: out.wrote,
    };
    appendFileSync(join(dir, "drafts", "review-log.jsonl"), JSON.stringify(entry) + "\n");
  } catch {
    // The log is an audit convenience; failing to write it must not block the review.
  }
}

// ---------------------------------------------------------------------------
// CLI: pnpm review:apply <familyId> <decisions.json>
// ---------------------------------------------------------------------------
const argv1 = process.argv[1];
if (argv1 && import.meta.url === pathToFileURL(argv1).href) {
  const [familyId, decisionsPath] = process.argv.slice(2);
  if (!familyId || !decisionsPath) {
    console.error("usage: pnpm review:apply <familyId> <decisions.json>");
    process.exit(2);
  }
  const input = JSON.parse(readFileSync(decisionsPath, "utf8")) as ReviewApplyInput;
  const res = applyReviewToDir(join(process.cwd(), "data", "families", familyId), input);
  console.log(
    `${res.ok ? "✓" : "✗"} ${res.familyId || familyId}  accepted=${res.accepted} findings=${res.findings.length} wrote=[${res.wrote.join(", ")}]`,
  );
  for (const f of res.findings) console.log(`  rejected ${f.ref} (${f.expect}): ${f.note}`);
  for (const e of res.errors) console.error(`  error: ${e}`);
  process.exit(res.ok ? 0 : 1);
}
