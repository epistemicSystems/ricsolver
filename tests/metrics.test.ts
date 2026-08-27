/**
 * The demo-day readout (execution plan Stage 7). What is being proved here is not arithmetic
 * for its own sake — it is the numbers policy (PRD §1.2) made mechanical:
 *
 *  1. A number with no record prints as **not recorded**, never as 0 and never as a dash that
 *     a reader could mistake for one. The pitch quotes this document, so a zero invented here
 *     is a zero invented on stage.
 *  2. A median is reported with the count it came from, and the "saved" figure exists only
 *     when both medians do.
 *  3. The bench writes the timing CSV and the readout reads it: one contract, checked from
 *     both ends. (The bench's own writer is exercised in `apps/web/src/screens/bench.log.test.tsx`.)
 */
import { describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import {
  BASELINE_COLUMNS,
  EMPTY_TRACK,
  TIMING_COLUMNS,
  ValidationTrack,
  parseCsv,
  readBaselineCsv,
  readTimingCsv,
  toCsv,
  type TimingRow,
} from "@resolver/schemas/timing";
import { coverage, isFixture, totals } from "@resolver/metrics/coverage";
import { baselineMetrics, dedupeSessions, median, savedMinutes, sessionMetrics } from "@resolver/metrics/sessions";
import { markdownReport, missing, spliceReport, METRICS_BEGIN, METRICS_END, type ReadoutInput } from "@resolver/metrics/report";

// ---------------------------------------------------------------------------
// The CSV contract, from both ends.
// ---------------------------------------------------------------------------

const row = (over: Partial<TimingRow>): TimingRow => ({
  sessionId: "s1", familyId: "fixture-tiny", family: "Fixture FX /10", startedAt: "2026-08-26T09:00:00.000Z",
  resolvedAt: "2026-08-26T09:04:00.000Z", secondsToResolve: 240, method: "typed", nameplateReadable: "Y",
  code: "FX 20 C1/10L-VM", replacementCode: "FX 20 C1/10L-VM", status: "resolved", candidates: 1,
  questions: 0, fragments: 0, retractions: 0, failedParts: 0, accepted: "Y", ...over,
});

describe("the timing CSV is one contract with two ends", () => {
  it("round-trips what the bench writes", () => {
    const csv = toCsv(TIMING_COLUMNS, [row({}), row({ sessionId: "s2", resolvedAt: null, secondsToResolve: null, status: "partial", accepted: "N" })]);
    const back = readTimingCsv(csv);
    expect(back).toHaveLength(2);
    expect(back[0]).toMatchObject({ sessionId: "s1", secondsToResolve: 240, nameplateReadable: true, accepted: true, candidates: 1 });
    // An open session has no resolution time, and that is null — not zero minutes.
    expect(back[1]).toMatchObject({ resolvedAt: null, secondsToResolve: null, accepted: false });
  });

  it("reads by header name, so an export that predates a column still counts", () => {
    const old = ["sessionId,familyId,family,startedAt,resolvedAt,secondsToResolve,method,nameplateReadable,questions",
      "s1,fixture-tiny,Fixture FX /10,2026-08-26T09:00:00.000Z,2026-08-26T09:05:00.000Z,300,typed,Y,2"].join("\r\n");
    const [r] = readTimingCsv(old);
    expect(r).toMatchObject({ secondsToResolve: 300, questions: 2 });
    // Nothing said whether the packet was opened. "Nobody opened one" would be a different claim.
    expect(r!.accepted).toBeNull();
    expect(sessionMetrics(readTimingCsv(old)).accepted).toBeNull();
  });

  it("survives what a spreadsheet emits: BOM, LF endings, quotes, commas and a line break in a field", () => {
    const csv = "﻿date,familyId,minutes,note\n2026-08-01,vickers-vq-20,42,\"waited, then \"\"guessed\"\"\"\n2026-08-02,,17,\"two\nlines\"\n";
    const rows = readBaselineCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ date: "2026-08-01", familyId: "vickers-vq-20", minutes: 42, note: 'waited, then "guessed"' });
    expect(rows[1]).toMatchObject({ familyId: null, minutes: 17, note: "two\nlines" });
  });

  it("refuses a file that is not a bench export rather than reporting an empty log", () => {
    expect(() => readTimingCsv("a,b\r\n1,2\r\n")).toThrow(/missing columns sessionId, familyId, startedAt/);
    expect(parseCsv("").rows).toEqual([]);
    expect(BASELINE_COLUMNS).toContain("minutes");
  });

  it("drops a baseline row with no minutes: it is a note, not a timing observation", () => {
    expect(readBaselineCsv("date,minutes\n2026-08-01,\n2026-08-02,30\n")).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// The arithmetic behind every figure in the pitch.
// ---------------------------------------------------------------------------

describe("session arithmetic", () => {
  it("takes a median both ways and always reports the sample it came from", () => {
    expect(median([3, 1, 2])).toEqual({ value: 2, n: 3 });
    expect(median([4, 1, 2, 3])).toEqual({ value: 2.5, n: 4 });
    expect(median([])).toEqual({ value: null, n: 0 });
  });

  it("counts open sessions apart and takes the median over resolved ones only", () => {
    const m = sessionMetrics(readTimingCsv(toCsv(TIMING_COLUMNS, [
      row({ sessionId: "a", secondsToResolve: 120 }),
      row({ sessionId: "b", secondsToResolve: 360 }),
      row({ sessionId: "c", resolvedAt: null, secondsToResolve: null }),
    ])));
    expect(m).toMatchObject({ sessions: 3, resolved: 2, open: 1 });
    expect(m.resolutionRate).toBeCloseTo(2 / 3);
    expect(m.minutes).toEqual({ value: 4, n: 2 });
  });

  it("recomputes the duration when an export did not carry one", () => {
    const m = sessionMetrics(readTimingCsv(toCsv(TIMING_COLUMNS, [
      row({ secondsToResolve: null, startedAt: "2026-08-26T09:00:00.000Z", resolvedAt: "2026-08-26T09:03:00.000Z" }),
    ])));
    expect(m.minutes).toEqual({ value: 3, n: 1 });
  });

  it("deduplicates overlapping exports, keeping the later row — the bench exports the whole log every time", () => {
    const first = readTimingCsv(toCsv(TIMING_COLUMNS, [row({ sessionId: "a", resolvedAt: null, secondsToResolve: null })]));
    const second = readTimingCsv(toCsv(TIMING_COLUMNS, [row({ sessionId: "a", secondsToResolve: 300 }), row({ sessionId: "b", secondsToResolve: 60 })]));
    expect(dedupeSessions([...first, ...second]).map((r) => r.sessionId)).toEqual(["a", "b"]);
    const m = sessionMetrics([...first, ...second]);
    expect(m.sessions).toBe(2);
    expect(m.minutes).toEqual({ value: 3, n: 2 });
  });

  it("counts fail-narrow over resolved no-nameplate sessions, so an abandoned one cannot flatter it", () => {
    const m = sessionMetrics(readTimingCsv(toCsv(TIMING_COLUMNS, [
      row({ sessionId: "a", nameplateReadable: "N", method: "family", questions: 2 }),
      row({ sessionId: "b", nameplateReadable: "N", method: "family", questions: 4 }),
      row({ sessionId: "c", nameplateReadable: "N", method: "family", questions: 0, resolvedAt: null, secondsToResolve: null }),
      row({ sessionId: "d", questions: 9 }),
    ])));
    expect(m.noNameplate).toEqual({ sessions: 3, resolved: 2, questions: { value: 3, n: 2 } });
  });

  it("refuses to compute a saving against a baseline nobody measured", () => {
    expect(savedMinutes({ value: null, n: 0 }, { value: 4, n: 3 })).toBeNull();
    expect(savedMinutes({ value: 40, n: 9 }, { value: null, n: 0 })).toBeNull();
    expect(savedMinutes({ value: 40, n: 9 }, { value: 10, n: 3 })).toEqual({ minutes: 30, share: 0.75 });
  });

  it("summarises the manual baseline the same way, so the two medians are comparable", () => {
    const b = baselineMetrics(readBaselineCsv("date,familyId,nameplateReadable,minutes,method,note\n2026-08-01,vickers-vq-20,Y,30,catalogue,\n2026-08-02,vickers-vq-20,N,50,phoned the distributor,\n"));
    expect(b.minutes).toEqual({ value: 40, n: 2 });
    expect(b.noNameplate.minutes).toEqual({ value: 50, n: 1 });
    expect(b.byFamily[0]).toMatchObject({ familyId: "vickers-vq-20", sessions: 2 });
  });
});

// ---------------------------------------------------------------------------
// Coverage: counted from the committed data, fixtures kept out of it.
// ---------------------------------------------------------------------------

describe("coverage counts the families, not the fixtures", () => {
  const rows = coverage("data/families");
  const t = totals(rows);

  it("counts every directory and separates the synthetic ones", () => {
    expect(rows).toHaveLength(readdirSync("data/families", { withFileTypes: true }).filter((d) => d.isDirectory()).length);
    expect(t.families + t.fixtures).toBe(rows.length);
    expect(rows.filter((r) => r.fixture).map((r) => r.familyId).every(isFixture)).toBe(true);
    expect(t.families).toBeGreaterThan(0);
  });

  it("never calls a family with no parts list a zero-placeholder packet", () => {
    // A gated family carries no BOM at all, so it trivially has no placeholder in it. The demo
    // packet rule wants a packet that names parts; this is the difference between the two.
    for (const id of t.zeroPlaceholder) {
      const f = rows.find((r) => r.familyId === id)!;
      expect(f.bom + f.kits).toBeGreaterThan(0);
      expect(f.facts.placeholder).toBe(0);
    }
    expect(t.paradigms.length).toBeGreaterThan(1);
  });
});

// ---------------------------------------------------------------------------
// The document. This is where the numbers policy is enforced.
// ---------------------------------------------------------------------------

const emptyReadout = (): ReadoutInput => {
  const rows = coverage("data/families");
  return { sessions: null, baseline: null, coverage: rows, totals: totals(rows), track: EMPTY_TRACK, meta: { at: "2026-08-26", sources: ["data/families"] } };
};

describe("the readout says what it does not know", () => {
  it("prints not-recorded rather than zero when nothing has been logged", () => {
    const md = markdownReport(emptyReadout());
    expect(md).toContain("| Before, by hand | **not recorded** |");
    expect(md).toContain("| With the tool | **not recorded** |");
    expect(md).toContain("| Saved | **not recorded** |");
    expect(md).toContain("| Concierge requests | **not recorded** |");
    expect(md).not.toMatch(/Median minutes \| 0 /);
    expect(md).not.toContain("| Sessions | 0 |");
  });

  it("lists what is missing and the one action that would record it", () => {
    const gaps = missing(emptyReadout()).map((g) => g.what);
    expect(gaps).toContain("Sessions with the tool");
    expect(gaps).toContain("The manual baseline (minutes before)");
    expect(gaps).toContain("Paying users");
    expect(gaps.some((g) => g.startsWith("Curation hours"))).toBe(true);
    expect(missing(emptyReadout()).every((g) => g.how.length > 0)).toBe(true);
  });

  it("stops saying it once the record exists", () => {
    const input = emptyReadout();
    input.sessions = sessionMetrics(readTimingCsv(toCsv(TIMING_COLUMNS, [row({})])));
    input.baseline = baselineMetrics(readBaselineCsv("date,minutes\n2026-08-01,40\n"));
    input.track = ValidationTrack.parse({ concierge: { requests: 6, payingUsers: 1 }, packets: { audited: 3, incorrect: 0 } });
    const md = markdownReport(input);
    expect(md).toContain("| Saved | 36 (90%) |");
    expect(md).toContain("| Concierge requests | 6 |");
    // Zero is a finding once someone has audited: it is only forbidden as a stand-in for silence.
    expect(md).toContain("| …incorrect | 0 |");
    const gaps = missing(input).map((g) => g.what);
    expect(gaps).not.toContain("Sessions with the tool");
    expect(gaps).not.toContain("Paying users");
  });

  it("refreshes itself inside a document and leaves the prose around it alone", () => {
    const doc = `# Metrics\n\nWhat the run cannot show.\n\n${METRICS_BEGIN}\nold\n${METRICS_END}\n\nA human's note.\n`;
    const next = spliceReport(doc, "new");
    expect(next).toContain("What the run cannot show.");
    expect(next).toContain("A human's note.");
    expect(next).toContain(`${METRICS_BEGIN}\nnew\n${METRICS_END}`);
    expect(next).not.toContain("old");
    expect(spliceReport(null, "new")).toBe(`${METRICS_BEGIN}\nnew\n${METRICS_END}\n`);
  });
});
