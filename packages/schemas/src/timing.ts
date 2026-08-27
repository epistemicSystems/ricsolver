/**
 * The records the pitch is allowed to quote (PRD §1.2, §10).
 *
 * Three of them, and this file is the single definition of all three because two programs
 * meet over each: the bench writes the timing CSV and `pnpm metrics` reads it; a human keeps
 * the baseline CSV in a spreadsheet and `pnpm metrics` reads that too; the validation track
 * holds what no session can know — what the concierge was asked for, who paid, how long a
 * human spent reading a document.
 *
 * The discipline these shapes exist to serve: a number the pitch quotes comes from one of
 * these files or it does not get quoted. Every field a record cannot supply is `null` here
 * rather than absent, so a missing number stays visibly missing instead of defaulting to a
 * plausible zero — the same rule `placeholder` provenance follows in family data.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// The bench log's export (TDD §6 Timing) — written by apps/web, read by pnpm metrics.
// ---------------------------------------------------------------------------

/**
 * The bench log's own columns — date, family, nameplate readable, time to a confirmed part
 * number, method — plus what the tool can add: the replacement code, whether the packet was
 * opened, and how many questions, picks and retractions the session took.
 *
 * Append to this list, never reorder or rename: an export sitting in someone's downloads
 * folder from a month ago is still a record, and `readTimingCsv` reads by header name so an
 * older file keeps working with its later columns reported as unknown.
 */
export const TIMING_COLUMNS = [
  "sessionId",
  "familyId",
  "family",
  "startedAt",
  "resolvedAt",
  "secondsToResolve",
  "method",
  "nameplateReadable",
  "code",
  "replacementCode",
  "status",
  "candidates",
  "questions",
  "fragments",
  "retractions",
  "failedParts",
  "accepted",
] as const;

export type TimingColumn = (typeof TIMING_COLUMNS)[number];
export type TimingRow = Record<TimingColumn, string | number | null>;

/** The columns without which a file is not a bench export; the rest may be absent in an older one. */
const TIMING_REQUIRED: TimingColumn[] = ["sessionId", "familyId", "startedAt"];

/**
 * One session as the readout uses it. `null` means the export did not say — either the
 * session has not reached that moment (an open session has no `resolvedAt`) or the column
 * predates this export. Neither is an occasion to guess.
 */
export interface SessionRecord {
  sessionId: string;
  familyId: string;
  family: string;
  startedAt: string;
  resolvedAt: string | null;
  secondsToResolve: number | null;
  method: string | null;
  /** The plate was readable enough to start from a code. `null` when the column is absent. */
  nameplateReadable: boolean | null;
  code: string | null;
  replacementCode: string | null;
  status: string | null;
  candidates: number | null;
  questions: number | null;
  fragments: number | null;
  retractions: number | null;
  failedParts: number | null;
  /** "Open packet" was pressed. Not an audit of correctness — see PRD §10. */
  accepted: boolean | null;
}

// ---------------------------------------------------------------------------
// The manual baseline (execution plan §0, "Bench log begins (paper or a spreadsheet)").
// ---------------------------------------------------------------------------

/**
 * The 30-day baseline log, transcribed from paper. Five columns because those are the five
 * the plan says to write down; `note` is the sixth because a log with nowhere to say
 * "catalogue was wrong" stops being kept.
 */
export const BASELINE_COLUMNS = ["date", "familyId", "nameplateReadable", "minutes", "method", "note"] as const;
export type BaselineColumn = (typeof BASELINE_COLUMNS)[number];

export interface BaselineRecord {
  date: string;
  familyId: string | null;
  nameplateReadable: boolean | null;
  /** Minutes from component-on-counter to a confirmed part number, by whatever method was used. */
  minutes: number;
  method: string | null;
  note: string | null;
}

// ---------------------------------------------------------------------------
// The validation track (execution plan, "Parallel validation track") — hand-kept JSON.
// ---------------------------------------------------------------------------

/**
 * What sessions cannot record. Every field is optional and every count may be `null`,
 * which reads as "not recorded" and is a different statement from `0`: nobody asked versus
 * nobody has written it down. The readout prints the difference.
 */
export const ValidationTrack = z
  .object({
    /** What the file is and who keeps it; free text, printed above the numbers. */
    note: z.string().optional(),
    concierge: z
      .object({
        requests: z.number().int().nonnegative().nullable().default(null),
        /** Requests the tool could have handled as it stands — the plan's Week 6–9 column. */
        toolCouldHaveHandled: z.number().int().nonnegative().nullable().default(null),
        payingUsers: z.number().int().nonnegative().nullable().default(null),
        note: z.string().optional(),
      })
      .default({}),
    /** Packets a human audited against the unit or the catalogue, and how many were wrong. */
    packets: z
      .object({
        audited: z.number().int().nonnegative().nullable().default(null),
        incorrect: z.number().int().nonnegative().nullable().default(null),
        note: z.string().optional(),
      })
      .default({}),
    /**
     * Hours from the document landing to a merged family, per family id. The honest gap
     * recorded in docs/pipeline-acceptance.md: this is the human's read, not machine time,
     * and it is instrumented for no family yet.
     */
    curationHours: z.record(z.string(), z.number().nonnegative().nullable()).default({}),
  })
  .strict();
export type ValidationTrack = z.infer<typeof ValidationTrack>;

/** An empty track: what the readout uses when no file is given, so every line says "not recorded". */
export const EMPTY_TRACK: ValidationTrack = ValidationTrack.parse({});

// ---------------------------------------------------------------------------
// CSV, both directions. RFC 4180.
// ---------------------------------------------------------------------------

/** Comma-separated, CRLF rows, a field quoted when it holds a comma, a quote, or a line break; null is empty. */
export function toCsv<C extends string>(columns: readonly C[], rows: Record<C, string | number | null>[]): string {
  const cell = (v: string | number | null): string => {
    if (v === null) return "";
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))];
  return lines.join("\r\n") + "\r\n";
}

/**
 * Rows keyed by header name. A spreadsheet is the other author of these files, so this
 * tolerates what one emits: LF or CRLF, a UTF-8 BOM, quoted fields with doubled quotes,
 * a line break inside a quoted field, and a short final row.
 */
export function parseCsv(text: string): { header: string[]; rows: Record<string, string>[] } {
  const src = text.replace(/^﻿/, "");
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  let started = false;
  const endField = () => {
    record.push(field);
    field = "";
    started = false;
  };
  const endRecord = () => {
    endField();
    // A trailing newline must not become a row of one empty field.
    if (!(record.length === 1 && record[0] === "")) records.push(record);
    record = [];
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"' && !started) {
      quoted = true;
      started = true;
    } else if (c === ",") endField();
    else if (c === "\r") {
      if (src[i + 1] === "\n") i++;
      endRecord();
    } else if (c === "\n") endRecord();
    else {
      field += c;
      started = true;
    }
  }
  if (field !== "" || record.length > 0) endRecord();
  const header = (records.shift() ?? []).map((h) => h.trim());
  const rows = records.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { header, rows };
}

const num = (v: string | undefined): number | null => {
  if (v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: string | undefined): string | null => (v === undefined || v === "" ? null : v);
/** `Y`/`N` as the bench writes them; `yes`/`no`/`true`/`false`/`1`/`0` as a spreadsheet may. */
const bool = (v: string | undefined): boolean | null => {
  const s = str(v)?.toLowerCase();
  if (s === null || s === undefined) return null;
  if (["y", "yes", "true", "1"].includes(s)) return true;
  if (["n", "no", "false", "0"].includes(s)) return false;
  return null;
};

function requireColumns(header: string[], required: readonly string[], what: string): void {
  const missing = required.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`${what}: missing column${missing.length === 1 ? "" : "s"} ${missing.join(", ")} (header: ${header.join(", ") || "empty"})`);
}

/** Read a bench export. Throws when the file is not one; silent on columns it postdates. */
export function readTimingCsv(text: string): SessionRecord[] {
  const { header, rows } = parseCsv(text);
  requireColumns(header, TIMING_REQUIRED, "bench timing CSV");
  return rows.map((r) => ({
    sessionId: r["sessionId"] ?? "",
    familyId: r["familyId"] ?? "",
    family: str(r["family"]) ?? r["familyId"] ?? "",
    startedAt: r["startedAt"] ?? "",
    resolvedAt: str(r["resolvedAt"]),
    secondsToResolve: num(r["secondsToResolve"]),
    method: str(r["method"]),
    nameplateReadable: bool(r["nameplateReadable"]),
    code: str(r["code"]),
    replacementCode: str(r["replacementCode"]),
    status: str(r["status"]),
    candidates: num(r["candidates"]),
    questions: num(r["questions"]),
    fragments: num(r["fragments"]),
    retractions: num(r["retractions"]),
    failedParts: num(r["failedParts"]),
    accepted: bool(r["accepted"]),
  }));
}

/** Read the hand-kept baseline. A row with no minutes is not a timing observation and is dropped. */
export function readBaselineCsv(text: string): BaselineRecord[] {
  const { header, rows } = parseCsv(text);
  requireColumns(header, ["date", "minutes"], "baseline CSV");
  const out: BaselineRecord[] = [];
  for (const r of rows) {
    const minutes = num(r["minutes"]);
    if (minutes === null) continue;
    out.push({
      date: r["date"] ?? "",
      familyId: str(r["familyId"]),
      nameplateReadable: bool(r["nameplateReadable"]),
      minutes,
      method: str(r["method"]),
      note: str(r["note"]),
    });
  }
  return out;
}
