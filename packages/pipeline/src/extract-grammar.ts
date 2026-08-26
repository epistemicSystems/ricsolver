/**
 * extract-grammar (TDD §7.2 step 1): source PDFs in, drafts/grammar.draft.json out.
 *
 *   pnpm pipeline:extract-grammar <familyId> \
 *     --doc <sourceId>=<path>[#pages][|role] [--doc …] \
 *     [--hints <file>] [--transport api|cli] [--model <id>] [--max-attempts N] [--allow-no-examples]
 *
 * --allow-no-examples is for a data sheet that prints no complete code (Rexroth RE 23178):
 * the cross-check otherwise rejects an empty examples[] as a skipped transcription.
 *
 * The draft is schema-validated on return (invalid output retried with the errors
 * appended), cross-checked by parsing its own examples, and logged to
 * drafts/extract-grammar-log.jsonl. It never touches grammar.json — the review flow
 * (/review/<familyId> or pnpm review:apply) is the only path from draft to validated,
 * and pipeline:diff is the acceptance instrument against an existing transcription.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "@resolver/core";
import { Grammar } from "@resolver/schemas";
import { extractJson } from "./model";
import { buildGrammarTask } from "./prompts";
import { parseCommonArgs, prepareRun } from "./cli-args";

export async function extractGrammar(argv: string[]): Promise<void> {
  const args = parseCommonArgs(argv, "pipeline:extract-grammar <familyId> --doc <sourceId>=<path>[#pages][|role] …");
  const dir = join(process.cwd(), "data", "families", args.familyId);
  const { transport, documents } = prepareRun(args);
  const task = buildGrammarTask({ familyId: args.familyId, documents, ...(args.hints ? { hints: args.hints } : {}) });

  const crossCheck = (g: Grammar): string[] => {
    const errors: string[] = [];
    if (g.familyId !== args.familyId) errors.push(`familyId must be "${args.familyId}", got "${g.familyId}"`);
    if (g.examples.length === 0 && !args.allowNoExamples) errors.push("examples[] is empty — include the codes the documents attest");
    for (const e of g.examples) {
      const r = parse(g, e.code);
      for (const d of r.diagnostics) errors.push(`example "${e.code}" does not parse against the drafted grammar: ${d.message}`);
    }
    return errors;
  };

  const { value, attempts } = await extractJson(transport, task, {
    schema: Grammar,
    crossCheck,
    logPath: join(dir, "drafts", "extract-grammar-log.jsonl"),
    maxAttempts: args.maxAttempts,
  });

  mkdirSync(join(dir, "drafts"), { recursive: true });
  const out = join(dir, "drafts", "grammar.draft.json");
  writeFileSync(out, JSON.stringify(value, null, 2) + "\n");
  const tokens = value.positions.reduce((n, p) => n + p.tokens.length, 0);
  console.log(
    `✓ ${args.familyId}: drafted grammar — ${value.positions.length} positions, ${tokens} tokens, ${value.examples.length} examples (${attempts} attempt${attempts === 1 ? "" : "s"})`,
  );
  console.log(`  → ${out}`);
  console.log(`  next: pnpm pipeline:diff ${args.familyId} (against a committed transcription) or review the draft`);
}

const argv1 = process.argv[1];
if (argv1 && import.meta.url === pathToFileURL(argv1).href) {
  extractGrammar(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
