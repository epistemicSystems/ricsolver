/**
 * The bench log, counted. Nothing here reads a file or knows about markdown: it takes the
 * records `@resolver/schemas/timing` parsed and returns numbers, so the arithmetic behind
 * every figure in the pitch is testable without a CSV on disk.
 *
 * Two rules run through all of it. A median is reported with the count it came from, because
 * a median of three is a different claim from a median of thirty and the pitch must be able
 * to say which it has. And an absent observation is `null`, never 0 — "no session has been
 * logged" and "sessions were logged and none resolved" are opposite findings.
 */
import type { BaselineRecord, SessionRecord } from "@resolver/schemas/timing";

/** A median with the sample it was taken over. `value` is null when the sample is empty. */
export interface Median {
  value: number | null;
  n: number;
}

export function median(xs: number[]): Median {
  if (xs.length === 0) return { value: null, n: 0 };
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const value = s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
  return { value, n: s.length };
}

/** Round to one decimal for display; minutes on a bench are not measured finer than that. */
export const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Seconds from start to repair-resolved. The export carries the number the bench computed;
 * an older file that does not is recomputed from the two timestamps rather than dropped.
 */
export function sessionSeconds(r: SessionRecord): number | null {
  if (r.secondsToResolve !== null) return r.secondsToResolve;
  if (!r.resolvedAt || !r.startedAt) return null;
  const ms = new Date(r.resolvedAt).getTime() - new Date(r.startedAt).getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 1000)) : null;
}

/**
 * The bench exports the whole log every time, so two exports taken a week apart share most
 * of their rows. Keeping both would count those sessions twice and halve the median's
 * apparent noise; the later row also knows more (a session open at the first export may be
 * resolved by the second), so the last one seen wins.
 */
export function dedupeSessions(rows: SessionRecord[]): SessionRecord[] {
  const by = new Map<string, SessionRecord>();
  for (const r of rows) by.set(r.sessionId || `${r.familyId}@${r.startedAt}`, r);
  return [...by.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** A session the technician could not start from a code: the fail-narrow population. */
export function isNoNameplate(r: SessionRecord): boolean {
  return r.nameplateReadable === null ? r.method === "family" : !r.nameplateReadable;
}

export const isResolved = (r: SessionRecord): boolean => r.resolvedAt !== null;

export interface FamilySessions {
  familyId: string;
  family: string;
  sessions: number;
  resolved: number;
  minutes: Median;
}

export interface SessionMetrics {
  sessions: number;
  resolved: number;
  /** Started and never reached repair-resolved: abandoned, or still open on someone's bench. */
  open: number;
  /** resolved / sessions, or null when there are no sessions to take a share of. */
  resolutionRate: number | null;
  /** The north-star number, over resolved sessions only. */
  minutes: Median;
  noNameplate: {
    sessions: number;
    resolved: number;
    /** Discriminator questions answered, over *resolved* no-nameplate sessions: an abandoned
     *  session asked fewer questions and would flatter the figure. */
    questions: Median;
  };
  byMethod: { method: string; sessions: number }[];
  byFamily: FamilySessions[];
  /** Packets opened on the bench; null when no row carried the column. */
  accepted: number | null;
  /** Whether any row said, which is what separates "none were" from "the export predates it". */
  earliest: string | null;
  latest: string | null;
}

export function sessionMetrics(input: SessionRecord[]): SessionMetrics {
  const rows = dedupeSessions(input);
  const resolved = rows.filter(isResolved);
  const minutesOf = (rs: SessionRecord[]): Median => {
    const m = median(rs.map(sessionSeconds).filter((s): s is number => s !== null).map((s) => s / 60));
    return m.value === null ? m : { value: round1(m.value), n: m.n };
  };
  const noNameplate = rows.filter(isNoNameplate);
  const noNameplateResolved = noNameplate.filter(isResolved);

  const methods = new Map<string, number>();
  for (const r of rows) methods.set(r.method ?? "unrecorded", (methods.get(r.method ?? "unrecorded") ?? 0) + 1);

  const families = new Map<string, SessionRecord[]>();
  for (const r of rows) families.set(r.familyId, [...(families.get(r.familyId) ?? []), r]);

  const acceptedRows = rows.filter((r) => r.accepted !== null);

  return {
    sessions: rows.length,
    resolved: resolved.length,
    open: rows.length - resolved.length,
    resolutionRate: rows.length === 0 ? null : resolved.length / rows.length,
    minutes: minutesOf(resolved),
    noNameplate: {
      sessions: noNameplate.length,
      resolved: noNameplateResolved.length,
      questions: median(noNameplateResolved.map((r) => r.questions).filter((q): q is number => q !== null)),
    },
    byMethod: [...methods].map(([method, sessions]) => ({ method, sessions })).sort((a, b) => b.sessions - a.sessions),
    byFamily: [...families]
      .map(([familyId, rs]) => ({
        familyId,
        family: rs[0]?.family ?? familyId,
        sessions: rs.length,
        resolved: rs.filter(isResolved).length,
        minutes: minutesOf(rs.filter(isResolved)),
      }))
      .sort((a, b) => b.sessions - a.sessions),
    accepted: acceptedRows.length === 0 ? null : acceptedRows.filter((r) => r.accepted === true).length,
    earliest: rows[0]?.startedAt ?? null,
    latest: rows[rows.length - 1]?.startedAt ?? null,
  };
}

export interface BaselineMetrics {
  sessions: number;
  minutes: Median;
  noNameplate: { sessions: number; minutes: Median };
  byFamily: { familyId: string; sessions: number; minutes: Median }[];
  earliest: string | null;
  latest: string | null;
}

/** The manual baseline, counted the same way so the two medians are comparable. */
export function baselineMetrics(rows: BaselineRecord[]): BaselineMetrics {
  const minutesOf = (rs: BaselineRecord[]): Median => {
    const m = median(rs.map((r) => r.minutes));
    return m.value === null ? m : { value: round1(m.value), n: m.n };
  };
  const families = new Map<string, BaselineRecord[]>();
  for (const r of rows) families.set(r.familyId ?? "unrecorded", [...(families.get(r.familyId ?? "unrecorded") ?? []), r]);
  const dates = rows.map((r) => r.date).filter(Boolean).sort();
  return {
    sessions: rows.length,
    minutes: minutesOf(rows),
    noNameplate: {
      sessions: rows.filter((r) => r.nameplateReadable === false).length,
      minutes: minutesOf(rows.filter((r) => r.nameplateReadable === false)),
    },
    byFamily: [...families]
      .map(([familyId, rs]) => ({ familyId, sessions: rs.length, minutes: minutesOf(rs) }))
      .sort((a, b) => b.sessions - a.sessions),
    earliest: dates[0] ?? null,
    latest: dates[dates.length - 1] ?? null,
  };
}

/**
 * The comparison the plan asks for: median minutes before, median minutes with the tool, and
 * the difference. It is only computed when both sides exist — a saving against a baseline
 * nobody measured is the kind of number PRD §1.2 forbids.
 */
export function savedMinutes(before: Median, withTool: Median): { minutes: number; share: number } | null {
  if (before.value === null || withTool.value === null || before.value === 0) return null;
  return { minutes: round1(before.value - withTool.value), share: (before.value - withTool.value) / before.value };
}
