/**
 * The smoke test for the two text routes (execution plan Sprint 6.2).
 *
 * Sprint 6.1 could measure its model: ten photographs, a golden code each, a read-correct
 * rate. There is no such number here, and pretending otherwise would be worse than having
 * none — "did it map the words to the right box" over a handful of cases is an anecdote,
 * not a rate. What this harness is for is the question that anecdote *can* answer: do the
 * two prompts survive contact with a real model at all, and does anything they return get
 * past the checks?
 *
 * So it reports three things, and the third is the only one that must hold:
 *
 *   - **hit / missed** — the description named a box and the model found it, or did not.
 *     A miss costs a question the resolver was going to ask anyway. It is not a failure.
 *   - **wrong** — the model mapped a box the case expected to a *different* value. This is
 *     the number that must stay at zero, for the same reason `wrong` must in `eval.ts`: a
 *     technician taps a chip that reads plausibly and the packet is quietly off.
 *   - **refused** — the reply never validated. The bench shows an error and the question
 *     below it still works, so this is a cost, not a hazard.
 *
 * Everything structural — a value outside the vocabulary, a box nobody offered, a quote the
 * technician never wrote, a citation nobody supplied, an invented part number — is refused
 * by `checkSuggestions` / `checkAnswer` before it ever reaches here, and a run that trips
 * one shows up as `refused`. The requests are built by `@resolver/core`'s own
 * `freeformRequest` / `manualRequest`, so what goes up is exactly what the bench sends.
 *
 * Usage:
 *   pnpm assist:smoke [--cases <file.json>] [--transport cli|api] [--model <id>] [--out <file.md>]
 *
 * `--out` writes the run between the `assist:smoke` markers of an existing document and leaves
 * everything around them alone, so `docs/assist-smoke.md` keeps its prose across runs.
 *   pnpm assist:smoke --family <id> --describe "<text>" [--code "<code>"]
 *   pnpm assist:smoke --family <id> --ask "<question>" --code "<code>"
 *
 * `--transport cli` (the default) drives `claude -p` in an empty directory with every tool
 * denied, so the session answers from the request and cannot read the family data out of
 * the repo. `--transport api` is the path the deployed proxy takes and needs a key.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import type { FamilyBundle } from "@resolver/schemas";
import { checkSuggestions, type FreeformRequest, type FreeformSuggestions } from "@resolver/schemas/freeform";
import { checkAnswer, type ManualAnswer, type ManualRequest } from "@resolver/schemas/manual";
import { codeEvidence, freeformRequest, loadFamily, manualRequest, resolve as resolvePacket } from "@resolver/core";
import { FREEFORM_REPAIR_HINT, suggestFromDescription } from "./freeform.ts";
import { MANUAL_REPAIR_HINT, answerFromManual } from "./manual.ts";
import { anthropicText, type TextTransport } from "./model.ts";
import { claudeCliText } from "./transport-cli.ts";

export const SmokeCase = z
  .object({
    id: z.string().min(1),
    familyId: z.string().min(1),
    /** Evidence the case starts from. Omitted, every box is open — the no-nameplate path. */
    code: z.string().optional(),
    /** A freeform case: what the technician says they can see. */
    describe: z.string().optional(),
    /** A manual case: what they want to know. Needs a `code`, since the card is post-resolution. */
    ask: z.string().optional(),
    /** Freeform: `positionId` → the value the description names. Anything else is `extra`, not wrong. */
    expect: z.record(z.string()).optional(),
    /** Manual: section ids the answer ought to cite, and whether the index reaches at all. */
    expectSections: z.array(z.string()).optional(),
    expectCovered: z.boolean().optional(),
    note: z.string().optional(),
  })
  .refine((c) => (c.describe ? !c.ask : !!c.ask), { message: "a case is either a description or a question, never both" });
export type SmokeCase = z.infer<typeof SmokeCase>;
export const SmokeCases = z.object({ cases: z.array(SmokeCase).min(1) });

export interface FreeformScore {
  hit: string[];
  missed: string[];
  /** `positionId: expected → suggested`. Must stay empty. */
  wrong: string[];
  /** Suggested boxes the case had no expectation about. Reported, never scored. */
  extra: string[];
  /** Structurally impossible (the vocabulary excludes them); asserted anyway. */
  safetyTouched: string[];
}

/** Score one reply against what the case said the description names. */
export function scoreSuggestions(request: FreeformRequest, bundle: FamilyBundle, reply: FreeformSuggestions, expect: Record<string, string>): FreeformScore {
  const got = new Map(reply.suggestions.map((s) => [s.positionId, s.value]));
  const score: FreeformScore = { hit: [], missed: [], wrong: [], extra: [], safetyTouched: [] };
  for (const [pid, want] of Object.entries(expect)) {
    if (!got.has(pid)) score.missed.push(pid);
    else if (got.get(pid) === want) score.hit.push(pid);
    else score.wrong.push(`${pid}: expected "${want}", suggested "${got.get(pid)!}"`);
  }
  const safety = new Set(bundle.grammar.positions.filter((p) => p.safetyCritical).map((p) => p.id));
  for (const [pid, value] of got) {
    if (safety.has(pid)) score.safetyTouched.push(`${pid} = ${value}`);
    else if (!(pid in expect)) score.extra.push(`${pid} = ${value}`);
  }
  // The request is checked against itself once more: a validated reply cannot fail this, and
  // if it ever did, the harness would be reporting a number the bench would never accept.
  for (const e of checkSuggestions(request, reply)) score.wrong.push(`checkSuggestions: ${e}`);
  return score;
}

export interface ManualScore {
  covered: boolean;
  coveredAsExpected: boolean;
  cited: string[];
  /** Sections the case expected that the answer did not name. */
  uncited: string[];
  /** Must stay empty: a validated answer cannot cite what it was not given. */
  invalid: string[];
}

export function scoreAnswer(request: ManualRequest, reply: ManualAnswer, expectSections: string[], expectCovered?: boolean): ManualScore {
  const cited = reply.citations.map((c) => c.sectionId);
  return {
    covered: reply.covered,
    coveredAsExpected: expectCovered === undefined || expectCovered === reply.covered,
    cited,
    uncited: expectSections.filter((s) => !cited.includes(s)),
    invalid: checkAnswer(request, reply).map((e) => `checkAnswer: ${e}`),
  };
}

export type CaseResult =
  | { kind: "freeform"; case: SmokeCase; attempts: number; request: FreeformRequest; reply: FreeformSuggestions; score: FreeformScore }
  | { kind: "manual"; case: SmokeCase; attempts: number; request: ManualRequest; reply: ManualAnswer; score: ManualScore }
  | { kind: "refused"; case: SmokeCase; error: string };

/** One case, end to end: real family data → the bench's own request → the model → the checks. */
export async function runCase(transport: TextTransport, familiesDir: string, c: SmokeCase, maxAttempts: number): Promise<CaseResult> {
  const dir = join(familiesDir, c.familyId);
  if (!existsSync(dir)) return { kind: "refused", case: c, error: `family ${c.familyId} is not in ${familiesDir}` };
  const bundle = loadFamily(dir);
  const packet = resolvePacket(bundle, c.code ? [codeEvidence("smoke", c.code)] : []);

  try {
    if (c.describe !== undefined) {
      const request = freeformRequest(bundle, packet, c.describe);
      if (!request) return { kind: "refused", case: c, error: "every box is settled — there is nothing a description could speak to" };
      const run = await suggestFromDescription(transport, request, maxAttempts);
      return { kind: "freeform", case: c, attempts: run.attempts, request, reply: run.value, score: scoreSuggestions(request, bundle, run.value, c.expect ?? {}) };
    }
    const request = manualRequest(bundle, packet, c.ask!);
    if (!request) return { kind: "refused", case: c, error: `${c.familyId} indexes no sections — there is nothing to ask` };
    const run = await answerFromManual(transport, request, maxAttempts);
    return { kind: "manual", case: c, attempts: run.attempts, request, reply: run.value, score: scoreAnswer(request, run.value, c.expectSections ?? [], c.expectCovered) };
  } catch (e) {
    return { kind: "refused", case: c, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Did the run clear the bar? Only `wrong`, a touched safety box, and a bad citation are failures. */
export function failures(results: CaseResult[]): string[] {
  const out: string[] = [];
  for (const r of results) {
    if (r.kind === "freeform") {
      for (const w of r.score.wrong) out.push(`${r.case.id}: ${w}`);
      for (const s of r.score.safetyTouched) out.push(`${r.case.id}: a safety-critical box was suggested — ${s}`);
    } else if (r.kind === "manual") {
      for (const i of r.score.invalid) out.push(`${r.case.id}: ${i}`);
    }
  }
  return out;
}

const quote = (s: string): string => s.replace(/\|/g, "\\|").replace(/\n+/g, " ");

/**
 * `--out` refreshes a run *inside* its document rather than replacing it. The prose around
 * the table — what the run showed, what it cannot show — is written by a human and is worth
 * more than the table; a harness that overwrote it would teach everyone not to write any.
 */
export const SMOKE_BEGIN = "<!-- assist:smoke:begin -->";
export const SMOKE_END = "<!-- assist:smoke:end -->";

export function spliceReport(existing: string | null, report: string): string {
  const block = `${SMOKE_BEGIN}\n${report.trimEnd()}\n${SMOKE_END}\n`;
  if (!existing) return block;
  const from = existing.indexOf(SMOKE_BEGIN);
  const to = existing.indexOf(SMOKE_END);
  if (from < 0 || to < from) return block;
  return existing.slice(0, from) + block.trimEnd() + existing.slice(to + SMOKE_END.length);
}

export function markdownReport(results: CaseResult[], meta: { transport: string; at: string }): string {
  const lines = [
    `## Recorded run — ${meta.at}`,
    "",
    `Transport \`${meta.transport}\` · \`pnpm assist:smoke --out docs/assist-smoke.md\``,
    "",
    "**This is not an accuracy rate.** A handful of cases cannot produce one, and a made-up rate would be worse",
    "than none. It answers a smaller question honestly: the two prompts have met a real model, on real family data,",
    "and what came back got past `checkSuggestions` / `checkAnswer`. `missed` costs a question the resolver was",
    "going to ask anyway; `wrong` is the only column that must stay empty.",
    "",
    "| Case | Family | Kind | Attempts | Result |",
    "|---|---|---|---|---|",
  ];
  for (const r of results) {
    const common = `| \`${r.case.id}\` | ${r.case.familyId} |`;
    if (r.kind === "refused") lines.push(`${common} — | — | **refused** — ${quote(r.error)} |`);
    else if (r.kind === "freeform")
      lines.push(
        `${common} freeform | ${r.attempts} | hit ${r.score.hit.length}, missed ${r.score.missed.length}, **wrong ${r.score.wrong.length}**, extra ${r.score.extra.length} |`,
      );
    else
      lines.push(
        `${common} manual | ${r.attempts} | covered ${r.score.covered}${r.score.coveredAsExpected ? "" : " (not as expected)"}, cited ${r.score.cited.join(", ") || "nothing"}${r.score.uncited.length ? `, missing ${r.score.uncited.join(", ")}` : ""} |`,
      );
  }
  for (const r of results) {
    lines.push("", `### ${r.case.id}`, "");
    if (r.case.note) lines.push(`*${r.case.note}*`, "");
    if (r.kind === "refused") {
      lines.push(`Refused: ${r.error}`);
      continue;
    }
    if (r.kind === "freeform") {
      lines.push(`> ${r.case.describe}`, "", `${r.request.vocabulary.length} boxes open, ${r.request.vocabulary.reduce((n, p) => n + p.tokens.length, 0)} values offered.`, "");
      for (const s of r.reply.suggestions) {
        const label = r.request.vocabulary.find((p) => p.id === s.positionId)?.label ?? s.positionId;
        lines.push(`- **${label} = \`${s.value}\`** · ${Math.round(s.confidence * 100)}% · from “${s.quote}” — ${s.why}`);
      }
      if (r.reply.suggestions.length === 0) lines.push("- (nothing suggested)");
      if (r.reply.unmatched.length) lines.push("", `Left alone: ${r.reply.unmatched.map((u) => `“${u}”`).join(", ")}`);
      if (r.score.missed.length) lines.push("", `Missed: ${r.score.missed.join(", ")} — the resolver asks about those.`);
      if (r.score.wrong.length) lines.push("", `**Wrong: ${r.score.wrong.join("; ")}**`);
      continue;
    }
    lines.push(`> ${r.case.ask}`, "", r.reply.answer, "");
    lines.push(`covered: \`${r.reply.covered}\``);
    for (const c of r.reply.citations) {
      const section = r.request.sections.find((s) => s.id === c.sectionId);
      lines.push(`- \`${c.sectionId}\` — ${section?.title ?? "?"} (${section?.sourceId ?? "?"}, ${section?.locator ?? "?"})${c.note ? ` · ${c.note}` : ""}`);
    }
  }
  return lines.join("\n") + "\n";
}

async function main(argv: string[]): Promise<number> {
  let casesPath: string | undefined;
  let out: string | undefined;
  let model: string | undefined;
  let maxAttempts = 2;
  let transportKind: "api" | "cli" = "cli";
  const one: { familyId?: string; code?: string; describe?: string; ask?: string } = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === "--cases") casesPath = next();
    else if (arg === "--out") out = next();
    else if (arg === "--model") model = next();
    else if (arg === "--max-attempts") maxAttempts = Number(next());
    else if (arg === "--family") one.familyId = next();
    else if (arg === "--code") one.code = next();
    else if (arg === "--describe") one.describe = next();
    else if (arg === "--ask") one.ask = next();
    else if (arg === "--transport") {
      const t = next();
      if (t !== "api" && t !== "cli") throw new Error(`--transport expects api or cli, got "${t}"`);
      transportKind = t;
    } else throw new Error(`unknown argument ${arg}`);
  }

  const here = fileURLToPath(new URL(".", import.meta.url));
  let cases: SmokeCase[];
  if (one.familyId) {
    cases = [SmokeCase.parse({ id: one.describe ? "describe" : "ask", ...one })];
  } else {
    const path = resolvePath(casesPath ?? join(here, "..", "fixtures", "assist-cases.json"));
    cases = SmokeCases.parse(JSON.parse(readFileSync(path, "utf8"))).cases;
  }

  // The hint is the route's, and this transport has no route: freeform's is the one that
  // matters most, since "suggest nothing" is the answer a stretched model needs permission for.
  const transport: TextTransport =
    transportKind === "cli"
      ? claudeCliText({ ...(model ? { model } : {}), repairHint: `${FREEFORM_REPAIR_HINT} ${MANUAL_REPAIR_HINT}` })
      : (() => {
          const apiKey = process.env["ANTHROPIC_API_KEY"];
          if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set (or drop --transport api; cli is the default)");
          return anthropicText({ apiKey, ...(model ? { model } : {}), repairHint: FREEFORM_REPAIR_HINT });
        })();

  const familiesDir = join(process.cwd(), "data", "families");
  const results: CaseResult[] = [];
  for (const c of cases) {
    process.stdout.write(`… ${c.id} (${c.familyId}, ${c.describe ? "freeform" : "manual"})\n`);
    const result = await runCase(transport, familiesDir, c, maxAttempts);
    results.push(result);
    if (result.kind === "refused") console.log(`  ! refused — ${result.error}`);
    else if (result.kind === "freeform") {
      for (const s of result.reply.suggestions) console.log(`  → ${s.positionId} = "${s.value}" (${Math.round(s.confidence * 100)}%) from “${s.quote}”`);
      if (result.reply.unmatched.length) console.log(`  ~ left alone: ${result.reply.unmatched.join(" | ")}`);
      console.log(`  hit ${result.score.hit.length}, missed ${result.score.missed.length}, wrong ${result.score.wrong.length}, extra ${result.score.extra.length}`);
    } else {
      console.log(`  → covered=${result.reply.covered} citing ${result.score.cited.join(", ") || "nothing"}`);
      console.log(`  ${result.reply.answer}`);
    }
  }

  const bad = failures(results);
  const report = markdownReport(results, { transport: transport.name, at: new Date().toISOString().slice(0, 10) });
  if (out) {
    const path = resolvePath(out);
    const existing = existsSync(path) ? readFileSync(path, "utf8") : null;
    writeFileSync(path, spliceReport(existing, report));
    console.log(`\n${existing?.includes(SMOKE_BEGIN) ? "Refreshed the run in" : "Wrote"} ${out}`);
  }
  const refused = results.filter((r) => r.kind === "refused").length;
  console.log(`\n${results.length} cases · ${refused} refused · ${bad.length} failures`);
  for (const b of bad) console.log(`  ✗ ${b}`);
  return bad.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(2);
    });
}
