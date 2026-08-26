/**
 * extract-bom (TDD §7.2 step 2): parts tables in, drafts/bom.draft.json +
 * drafts/kits.draft.json out, with proposed appliesWhen predicates over the family's
 * curated grammar (committed grammar.json, or drafts/grammar.draft.json for a family
 * that has no committed grammar yet).
 *
 *   pnpm pipeline:extract-bom <familyId> --doc <sourceId>=<path>[#pages][|role] …
 *
 * Same discipline as extract-grammar: schema-validated on return with retry-on-errors,
 * cross-checked with the same checkBundle that gates pnpm validate, logged to
 * drafts/extract-bom-log.jsonl, and it never touches the committed files.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { BomLine, Family, Grammar, Kit, checkBundle } from "@resolver/schemas";
import { extractJson } from "./model";
import { buildBomTask } from "./prompts";
import { parseCommonArgs, prepareRun } from "./cli-args";

const BomAndKits = z.object({ bom: z.array(BomLine).min(1), kits: z.array(Kit).default([]) });

export async function extractBom(argv: string[]): Promise<void> {
  const args = parseCommonArgs(argv, "pipeline:extract-bom <familyId> --doc <sourceId>=<path>[#pages][|role] …");
  const dir = join(process.cwd(), "data", "families", args.familyId);

  const grammarPath = existsSync(join(dir, "grammar.json")) ? join(dir, "grammar.json") : join(dir, "drafts", "grammar.draft.json");
  if (!existsSync(grammarPath)) throw new Error(`${args.familyId}: no grammar.json and no drafts/grammar.draft.json — extract or author the grammar first`);
  const grammar = Grammar.parse(JSON.parse(readFileSync(grammarPath, "utf8")));

  const family: Family = existsSync(join(dir, "family.json"))
    ? Family.parse(JSON.parse(readFileSync(join(dir, "family.json"), "utf8")))
    : {
        // A family being drafted from scratch has no family.json yet; checkBundle only needs the id.
        familyId: grammar.familyId,
        manufacturer: "draft",
        series: "draft",
        revision: "draft",
        displayName: grammar.familyId,
        repairParadigm: "piecePart",
        provenance: { sourceId: args.documents[0]!.sourceId, locator: "draft", extractedBy: "model", status: "draft" },
      };

  const { transport, documents } = prepareRun(args);
  const task = buildBomTask({ familyId: args.familyId, grammar, documents, ...(args.hints ? { hints: args.hints } : {}) });
  const crossCheck = (v: z.infer<typeof BomAndKits>): string[] =>
    checkBundle({ family, grammar, bom: v.bom, kits: v.kits, procedures: [], discriminators: [] });

  const { value, attempts } = await extractJson(transport, task, {
    schema: BomAndKits,
    crossCheck,
    logPath: join(dir, "drafts", "extract-bom-log.jsonl"),
    maxAttempts: args.maxAttempts,
  });

  mkdirSync(join(dir, "drafts"), { recursive: true });
  writeFileSync(join(dir, "drafts", "bom.draft.json"), JSON.stringify(value.bom, null, 2) + "\n");
  writeFileSync(join(dir, "drafts", "kits.draft.json"), JSON.stringify(value.kits, null, 2) + "\n");
  console.log(
    `✓ ${args.familyId}: drafted ${value.bom.length} BOM lines, ${value.kits.length} kits (${attempts} attempt${attempts === 1 ? "" : "s"}; grammar from ${grammarPath.includes("drafts") ? "draft" : "committed"})`,
  );
  console.log(`  → ${join(dir, "drafts", "bom.draft.json")} and kits.draft.json`);
  console.log(`  next: pnpm pipeline:diff ${args.familyId} (against a committed transcription) or review the drafts`);
}

const argv1 = process.argv[1];
if (argv1 && import.meta.url === pathToFileURL(argv1).href) {
  extractBom(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
