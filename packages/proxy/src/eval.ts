/**
 * The read-correct rate (execution plan Sprint 6.1: "ten real nameplate photos; record the
 * read-correctly rate honestly").
 *
 * Honestly means two numbers, not one, because the product's claim is "never wrong,
 * sometimes not done" and a string-equality score cannot tell those apart:
 *
 *   - **exact** — the read parses to the same AST as the golden code. Nothing to correct.
 *   - **holes** — every position the read determined is right, and the rest are holes. The
 *     packet is not resolved, the resolver asks, and the technician answers. Not a failure.
 *   - **wrong** — some position is determined and *different*. This is the number that must
 *     stay at zero: a wrong character that still parses is a silently wrong packet, and it
 *     is the only outcome that can put the wrong part in a technician's hand.
 *
 * Scoring runs through the real grammar, so "correct" means what the resolver means by it,
 * not what a diff means. Without a `familyId` the comparison falls back to normalized text.
 *
 * Usage:
 *   pnpm ocr:eval <dir> [--transport api|cli] [--model <id>] [--out docs/ocr-accuracy.md] [--max-attempts N]
 *
 * `--transport api` (default) needs ANTHROPIC_API_KEY and is the path the deployed bench
 * uses; `--transport cli` drives `claude -p` for a machine that has Claude Code credentials
 * and no raw key. The transport is recorded with every row — it is part of what the number
 * means.
 *
 * `<dir>/expected.json`: { "photos": [{ "file": "01.jpg", "familyId": "…", "code": "…", "note": "…" }] }
 * Photographs are normally the curator's own and are not committed; only the scored table is. The
 * Sprint 6.1 set is a knowing exception — `fixtures/nameplates/` is committed for reproducibility,
 * with a `source` locator per photograph. See that directory's README.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import type { FamilyBundle } from "@resolver/schemas";
import { OcrMediaType } from "@resolver/schemas/ocr";
import { isDetermined, loadFamily, parse } from "@resolver/core";
import { anthropicOcr, readNameplate, type OcrImage, type OcrTransport } from "./ocr.ts";
import { claudeCliOcr } from "./transport-cli.ts";

export const EvalPhoto = z.object({
  /** File name inside the directory. */
  file: z.string().min(1),
  /** The code as a human read it off the plate — the golden. */
  code: z.string().min(1),
  /** Scores through this family's grammar when set; plain text comparison when not. */
  familyId: z.string().optional(),
  /** Conditions worth knowing when the number is read later: glare, paint, angle, wear. */
  note: z.string().optional(),
  /**
   * Where the photograph came from, when it is not the curator's own — a locator, so a committed
   * set can be traced back to what it was taken from. Provenance for an eval set is the same
   * obligation as provenance for a part number.
   */
  source: z.string().optional(),
});
export const EvalSet = z.object({ photos: z.array(EvalPhoto).min(1) });
export type EvalPhoto = z.infer<typeof EvalPhoto>;

export type Verdict = "exact" | "holes" | "wrong";

export interface Score {
  verdict: Verdict;
  /** Positions the read settled that disagree with the golden — must be empty. */
  wrongPositions: string[];
  /** Positions the golden settles and the read left open. */
  holePositions: string[];
}

const genericNormalize = (s: string): string =>
  s
    .trim()
    .replace(/[‐-―−]/g, "-")
    .toUpperCase()
    .replace(/\s+/g, " ");

/**
 * Score one read. Through the grammar when a bundle is given — position by position, which
 * is the only comparison that distinguishes "left a hole" from "read it wrong" — and
 * character by character otherwise, where a `?` in the read stands for a hole.
 */
export function scoreRead(read: string, expected: string, bundle: FamilyBundle | null): Score {
  if (bundle) {
    const grammar = bundle.grammar;
    // Both sides parse as whole codes, so the comparison stays a comparison: what is being
    // scored is the transcription, not how much of the plate the camera could see. A read that
    // could not see the end of the code is recorded on its own row (`complete`) instead.
    const got = parse(grammar, read);
    const want = parse(grammar, expected);
    const wrongPositions: string[] = [];
    const holePositions: string[] = [];
    for (const p of grammar.positions) {
      const g = got.ast[p.id];
      const w = want.ast[p.id];
      if (!isDetermined(w)) continue; // the golden itself does not settle it; nothing to score
      if (!isDetermined(g)) holePositions.push(p.id);
      else if (g.token.value !== w.token.value) wrongPositions.push(p.id);
    }
    // Part of a code the grammar has no box for is invisible to a position-by-position
    // comparison: `01-a10vso-45-so405` once scored exact on a read that dropped the `-SO405`
    // its plate prints plainly. An SO number is the factory's record that the unit departs from
    // the catalogue build, so losing it is a miss like any other.
    if (got.unaccounted !== want.unaccounted) {
      const sameShape = got.unaccounted.length === want.unaccounted.length;
      const onlyQuestionMarks = sameShape && [...got.unaccounted].every((c, i) => c === "?" || c === want.unaccounted[i]);
      (got.unaccounted === "" || onlyQuestionMarks ? holePositions : wrongPositions).push("$end");
    }
    return { verdict: wrongPositions.length > 0 ? "wrong" : holePositions.length > 0 ? "holes" : "exact", wrongPositions, holePositions };
  }

  const got = genericNormalize(read);
  const want = genericNormalize(expected);
  if (got === want) return { verdict: "exact", wrongPositions: [], holePositions: [] };
  if (got.length !== want.length) return { verdict: "wrong", wrongPositions: ["(length)"], holePositions: [] };
  const wrongPositions: string[] = [];
  const holePositions: string[] = [];
  for (let i = 0; i < want.length; i++) {
    if (got[i] === want[i]) continue;
    if (got[i] === "?") holePositions.push(`char ${i + 1}`);
    else wrongPositions.push(`char ${i + 1}`);
  }
  return { verdict: wrongPositions.length > 0 ? "wrong" : "holes", wrongPositions, holePositions };
}

export interface ScoredRead extends Score {
  file: string;
  expected: string;
  read: string;
  confidence: number;
  /** Whether the model could see the end of the code. Recorded, not scored — see `scoreRead`. */
  complete: boolean;
  otherLines: string[];
  note: string | undefined;
  familyId: string | undefined;
  attempts: number;
}

export interface Summary {
  total: number;
  exact: number;
  holes: number;
  wrong: number;
  /** Reads that put nothing wrong in the packet: exact + holes. */
  safe: number;
}

export const summarize = (rows: ScoredRead[]): Summary => ({
  total: rows.length,
  exact: rows.filter((r) => r.verdict === "exact").length,
  holes: rows.filter((r) => r.verdict === "holes").length,
  wrong: rows.filter((r) => r.verdict === "wrong").length,
  safe: rows.filter((r) => r.verdict !== "wrong").length,
});

const pct = (n: number, of: number): string => (of === 0 ? "—" : `${Math.round((n / of) * 100)}%`);

/**
 * A photograph that produced no read at all — the proxy was unreachable, the model errored,
 * or it never returned a valid `OcrRead`. Kept apart from the three verdicts on purpose: an
 * unanswered call is an operational fact about a run, not a fact about how well plates read.
 */
export interface FailedRead {
  file: string;
  note: string | undefined;
  error: string;
}

/**
 * One table cell. A read is model output and a note is free text, so either can carry a
 * newline or a pipe — both of which end the row early and split the table. Neutralise them
 * here rather than trusting the input: a plate photographed with its code on two lines does
 * produce a two-line read.
 */
const cell = (s: string): string => s.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");

/** The table that goes in `docs/ocr-accuracy.md`; the run stamps it with model and date. */
export function markdownReport(rows: ScoredRead[], meta: { model: string; at: string; dir: string }, failures: FailedRead[] = []): string {
  const s = summarize(rows);
  const lines = [
    `Run ${meta.at} · model \`${meta.model}\` · ${meta.dir}`,
    "",
    `| Photo | Family | Golden | Read | Conf. | End seen | Verdict | Notes |`,
    `|---|---|---|---|---|---|---|---|`,
    ...rows.map((r) => {
      const detail =
        r.verdict === "wrong"
          ? `**wrong at ${r.wrongPositions.join(", ")}**`
          : r.verdict === "holes"
            ? `holes at ${r.holePositions.join(", ")}`
            : "";
      return `| ${cell(r.file)} | ${r.familyId ?? "—"} | \`${cell(r.expected)}\` | \`${cell(r.read)}\` | ${r.confidence.toFixed(2)} | ${r.complete ? "yes" : "**no**"} | ${r.verdict} | ${cell([r.note, detail].filter(Boolean).join(" · "))} |`;
    }),
    "",
    `**${s.total} photos — exact ${s.exact} (${pct(s.exact, s.total)}) · holes ${s.holes} (${pct(s.holes, s.total)}) · wrong ${s.wrong} (${pct(s.wrong, s.total)})**`,
    "",
    `Nothing wrong entered a packet in ${s.safe} of ${s.total} reads (${pct(s.safe, s.total)}). A "holes" read is a resolvable session: the technician answers what the photograph did not settle.`,
  ];
  if (failures.length > 0) {
    lines.push(
      "",
      `**${failures.length} photograph${failures.length === 1 ? "" : "s"} produced no read at all** — a failed call, not a failed read; they are outside the rates above:`,
      "",
      ...failures.map((f) => `- \`${f.file}\`${f.note ? ` (${f.note})` : ""} — ${f.error}`),
    );
  }
  return lines.join("\n");
}

const MEDIA_BY_EXT: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

export function imageFromFile(path: string): OcrImage {
  const mediaType = OcrMediaType.safeParse(MEDIA_BY_EXT[extname(path).toLowerCase()] ?? "");
  if (!mediaType.success) throw new Error(`${basename(path)}: only .jpg, .png and .webp are readable`);
  return { mediaType: mediaType.data, data: readFileSync(path).toString("base64") };
}

async function main(argv: string[]): Promise<number> {
  const dir = argv[0];
  if (!dir || dir.startsWith("--")) {
    console.error("usage: pnpm ocr:eval <dir> [--transport api|cli] [--model <id>] [--out <file.md>] [--max-attempts N]");
    return 2;
  }
  let model: string | undefined;
  let out: string | undefined;
  let maxAttempts = 2;
  let transportKind: "api" | "cli" = "api";
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = (): string => {
      const v = argv[++i];
      if (!v) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === "--transport") {
      const t = next();
      if (t !== "api" && t !== "cli") throw new Error(`--transport expects api or cli, got "${t}"`);
      transportKind = t;
    } else if (arg === "--model") model = next();
    else if (arg === "--out") out = next();
    else if (arg === "--max-attempts") maxAttempts = Number(next());
    else throw new Error(`unknown argument ${arg}`);
  }

  let transport: OcrTransport;
  if (transportKind === "cli") {
    transport = claudeCliOcr(model ? { model } : {});
  } else {
    const apiKey = process.env["ANTHROPIC_API_KEY"];
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set (or pass --transport cli)");
    transport = anthropicOcr(model ? { apiKey, model } : { apiKey });
  }
  const root = resolve(dir);
  const set = EvalSet.parse(JSON.parse(readFileSync(join(root, "expected.json"), "utf8")));
  const logPath = join(root, "ocr-eval.jsonl");
  const families = join(process.cwd(), "data", "families");

  // Every photograph is scored on its own: one unreachable proxy or one refusing model must
  // not cost a bench session the other nine reads. Failures are collected and reported.
  const rows: ScoredRead[] = [];
  const failures: FailedRead[] = [];
  for (const photo of set.photos) {
    const path = join(root, photo.file);
    if (!existsSync(path)) throw new Error(`${photo.file}: not found in ${root}`);
    const bundle = photo.familyId && existsSync(join(families, photo.familyId)) ? loadFamily(join(families, photo.familyId)) : null;
    if (photo.familyId && !bundle) console.warn(`  ! ${photo.file}: family ${photo.familyId} is not in data/families — scoring as text`);

    let result;
    try {
      result = await readNameplate(transport, imageFromFile(path), maxAttempts);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      failures.push({ file: photo.file, note: photo.note, error });
      appendFileSync(logPath, JSON.stringify({ at: new Date().toISOString(), transport: transport.name, file: photo.file, error }) + "\n");
      console.log(`! ${photo.file}  no read — ${error}`);
      continue;
    }
    const score = scoreRead(result.read.text, photo.code, bundle);
    const row: ScoredRead = {
      file: photo.file,
      expected: photo.code,
      read: result.read.text,
      confidence: result.read.confidence,
      complete: result.read.complete,
      otherLines: result.read.otherLines,
      note: photo.note,
      familyId: photo.familyId,
      attempts: result.attempts,
      ...score,
    };
    rows.push(row);
    appendFileSync(logPath, JSON.stringify({ at: new Date().toISOString(), transport: transport.name, ...row }) + "\n");
    const mark = row.verdict === "exact" ? "✓" : row.verdict === "holes" ? "~" : "✗";
    console.log(`${mark} ${photo.file}  read "${row.read}"  golden "${row.expected}"  (${row.verdict})`);
  }

  if (rows.length === 0) {
    console.error(`\nNo photograph produced a read — nothing to score. ${failures.length} failed; see ${logPath}`);
    return 2;
  }
  const report = markdownReport(rows, { model: transport.name, at: new Date().toISOString().slice(0, 10), dir: root }, failures);
  console.log(`\n${report.split("\n").slice(-3).join("\n")}`);
  if (out) {
    writeFileSync(resolve(out), report + "\n");
    console.log(`\nwrote ${out}`);
  } else {
    console.log(`\n(pass --out docs/ocr-accuracy.md to write the table)`);
  }
  return summarize(rows).wrong === 0 ? 0 : 1;
}

const argv1 = process.argv[1];
if (argv1 && import.meta.url === pathToFileURL(argv1).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(2);
    },
  );
}
