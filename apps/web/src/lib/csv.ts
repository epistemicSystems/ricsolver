import type { Evidence } from "@resolver/schemas";
import { resolve } from "@resolver/core/browser";
import type { Session } from "../store/types";
import { localDate, secondsToResolve, sessionCode, sessionMethod, type BundleLookup } from "./view";

/**
 * The session-timing export (TDD §6 Timing, §9 "session timing exported locally"): the bench
 * log's own columns — date, family, nameplate readable, time to a confirmed part number, method —
 * plus what the tool can add: the replacement code, and how many questions, picks, and
 * retractions the session took. This CSV is the only source of the north-star number.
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
] as const;

export type TimingColumn = (typeof TIMING_COLUMNS)[number];
export type TimingRow = Record<TimingColumn, string | number | null>;

/** One row per session, resolved once more from its log so the row reports what the packet said. */
export function timingRow(session: Session, bundleFor: BundleLookup): TimingRow {
  const bundle = bundleFor(session.familyId);
  const packet = bundle ? resolve(bundle, session.evidence) : null;
  const trail = packet?.evidenceTrail ?? [];
  const count = (kind: Evidence["kind"]) => trail.filter((e) => e.kind === kind).length;
  const code = sessionCode(trail);
  return {
    sessionId: session.id,
    familyId: session.familyId,
    family: bundle?.family.displayName ?? session.familyId,
    startedAt: session.startedAt,
    resolvedAt: session.resolvedAt,
    secondsToResolve: secondsToResolve(session),
    method: sessionMethod(session),
    nameplateReadable: code === null ? "N" : "Y",
    code,
    replacementCode: packet?.replacementCode ?? null,
    status: packet?.status ?? null,
    candidates: packet?.candidateCount ?? null,
    questions: count("discriminatorAnswer"),
    fragments: count("codeFragment"),
    retractions: session.evidence.filter((e) => e.retracts).length,
    failedParts: session.failedItems.length,
  };
}

/** RFC 4180: comma-separated, CRLF rows, a field quoted when it holds a comma, a quote, or a line break; null is empty. */
export function toCsv<C extends string>(columns: readonly C[], rows: Record<C, string | number | null>[]): string {
  const cell = (v: string | number | null): string => {
    if (v === null) return "";
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))];
  return lines.join("\r\n") + "\r\n";
}

/** The whole bench log as CSV, oldest session first: a log reads forward. */
export const timingCsv = (sessions: Session[], bundleFor: BundleLookup): string =>
  toCsv(
    TIMING_COLUMNS,
    [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((s) => timingRow(s, bundleFor)),
  );

/** `bench-timing_2026-08-25.csv`, dated like the log's rows (local time). */
export const timingCsvFileName = (now: Date): string => `bench-timing_${localDate(now)}.csv`;
