import type { Evidence } from "@resolver/schemas";
import { TIMING_COLUMNS, toCsv, type TimingRow } from "@resolver/schemas/timing";
import { resolve } from "@resolver/core/browser";
import type { Session } from "../store/types";
import { localDate, secondsToResolve, sessionCode, sessionMethod, type BundleLookup } from "./view";

/**
 * The session-timing export (TDD §6 Timing, §9 "session timing exported locally"): the bench
 * log's own columns — date, family, nameplate readable, time to a confirmed part number, method —
 * plus what the tool can add: the replacement code, and how many questions, picks, and
 * retractions the session took. This CSV is the only source of the north-star number.
 *
 * The column list and the writer live in `@resolver/schemas/timing`, because `pnpm metrics`
 * reads this file back and the two must agree on it: one definition, two programs.
 */
export { TIMING_COLUMNS, toCsv } from "@resolver/schemas/timing";
export type { TimingColumn, TimingRow } from "@resolver/schemas/timing";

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
    // The packet was opened on the bench. It says a technician took the packet, not that
    // anyone audited the part numbers in it — PRD §10 keeps correctness a separate, audited
    // number, and the readout prints them apart for that reason.
    accepted: session.accepted ? "Y" : "N",
  };
}

/** The whole bench log as CSV, oldest session first: a log reads forward. */
export const timingCsv = (sessions: Session[], bundleFor: BundleLookup): string =>
  toCsv(
    TIMING_COLUMNS,
    [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((s) => timingRow(s, bundleFor)),
  );

/** `bench-timing_2026-08-25.csv`, dated like the log's rows (local time). */
export const timingCsvFileName = (now: Date): string => `bench-timing_${localDate(now)}.csv`;
