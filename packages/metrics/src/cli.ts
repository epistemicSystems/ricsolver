/**
 * pnpm metrics — the demo-day readout (execution plan Stage 7).
 *
 *   pnpm metrics [--sessions <bench-timing.csv>]… [--baseline <log.csv>]
 *                [--track docs/validation-track.json] [--families data/families]
 *                [--out docs/metrics.md]
 *
 * Three records go in and one page comes out. `--sessions` is what the bench exports from its
 * entry pane (pass it more than once; the exports overlap and are deduplicated by session id).
 * `--baseline` is the paper log transcribed — `date,familyId,nameplateReadable,minutes,method,note`
 * — and is the only source of the "before" half of the north-star number. `--track` is the
 * hand-kept JSON for what no session can know: the concierge, paying users, audited packets,
 * curation hours — and it defaults to `docs/validation-track.json`, this repository's own copy,
 * because that file is where those numbers are supposed to be written down. Coverage needs no
 * flag either: it is counted from `data/families` every run.
 *
 * With no flags at all it still runs, and says so — a readout of coverage with every session
 * number marked **not recorded** is the true state of the metrics today, and printing it is
 * more use than refusing to print anything.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { pathToFileURL } from "node:url";
import { EMPTY_TRACK, ValidationTrack, readBaselineCsv, readTimingCsv, type SessionRecord } from "@resolver/schemas/timing";
import { coverage, totals } from "./coverage";
import { markdownReport, missing, spliceReport, METRICS_BEGIN, type ReadoutInput } from "./report";
import { baselineMetrics, sessionMetrics } from "./sessions";

const DEFAULT_TRACK = "docs/validation-track.json";

const USAGE =
  "usage: pnpm metrics [--sessions <file.csv>]… [--baseline <file.csv>] [--track <file.json>] [--families <dir>] [--out <file.md>]";

interface Args {
  sessions: string[];
  baseline: string | undefined;
  track: string | undefined;
  families: string;
  out: string | undefined;
}

export function parseArgs(argv: string[]): Args {
  const args: Args = { sessions: [], baseline: undefined, track: undefined, families: "data/families", out: undefined };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value\n${USAGE}`);
      return v;
    };
    if (arg === "--sessions") args.sessions.push(next());
    else if (arg === "--baseline") args.baseline = next();
    else if (arg === "--track") args.track = next();
    else if (arg === "--families") args.families = next();
    else if (arg === "--out") args.out = next();
    else throw new Error(`unknown argument "${arg}"\n${USAGE}`);
  }
  return args;
}

/** `2026-08-26` in local time: the same calendar day the bench log and the family READMEs use, not UTC's. */
const localDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const readFile = (path: string, what: string): string => {
  const full = resolvePath(path);
  if (!existsSync(full)) throw new Error(`${what}: file not found: ${path}`);
  return readFileSync(full, "utf8");
};

export function readout(args: Args, at: string): ReadoutInput {
  const sources: string[] = [];
  const rows: SessionRecord[] = [];
  for (const file of args.sessions) {
    rows.push(...readTimingCsv(readFile(file, "--sessions")));
    sources.push(file);
  }
  const baseline = args.baseline ? readBaselineCsv(readFile(args.baseline, "--baseline")) : null;
  if (args.baseline) sources.push(args.baseline);
  // The default is the committed track file; its absence is not an error, it is a repository
  // that has not started keeping one.
  const trackPath = args.track ?? (existsSync(resolvePath(DEFAULT_TRACK)) ? DEFAULT_TRACK : undefined);
  const track = trackPath ? ValidationTrack.parse(JSON.parse(readFile(trackPath, "--track"))) : EMPTY_TRACK;
  if (trackPath) sources.push(trackPath);
  sources.push(args.families);
  const families = coverage(resolvePath(args.families));
  return {
    sessions: args.sessions.length === 0 ? null : sessionMetrics(rows),
    baseline: baseline === null ? null : baselineMetrics(baseline),
    coverage: families,
    totals: totals(families),
    track,
    meta: { at, sources },
  };
}

function main(argv: string[]): number {
  const args = parseArgs(argv);
  const input = readout(args, localDate(new Date()));
  const report = markdownReport(input);

  const t = input.totals;
  console.log(
    `\n${t.families} families · ${t.paradigms.length} paradigms · ${t.goldens} goldens · ` +
      `${t.facts.validated}/${t.facts.total} facts validated · ${t.facts.placeholder} placeholders`,
  );
  console.log(
    input.sessions === null
      ? "no bench export read — every session number is unrecorded"
      : `${input.sessions.sessions} sessions · ${input.sessions.resolved} resolved · median ${input.sessions.minutes.value ?? "—"} min with the tool` +
          (input.baseline?.minutes.value != null ? ` · ${input.baseline.minutes.value} min by hand` : " · no manual baseline"),
  );

  const gaps = missing(input);
  if (gaps.length) {
    console.log(`\n${gaps.length} number${gaps.length === 1 ? "" : "s"} still unrecorded:`);
    for (const g of gaps) console.log(`  · ${g.what} — ${g.how}`);
  } else console.log("\nEvery number in the readout has a record behind it.");

  if (args.out) {
    const path = resolvePath(args.out);
    const existing = existsSync(path) ? readFileSync(path, "utf8") : null;
    writeFileSync(path, spliceReport(existing, report));
    console.log(`\n${existing?.includes(METRICS_BEGIN) ? "Refreshed the readout in" : "Wrote"} ${args.out}`);
  } else {
    console.log(`\n${report}\n\n(pass --out docs/metrics.md to write it)`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (e: unknown) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  }
}
