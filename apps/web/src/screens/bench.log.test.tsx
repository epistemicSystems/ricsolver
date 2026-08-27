import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { answerEvidence, codeEvidence } from "@resolver/core/browser";
import { families } from "../data/families";
import { readTimingCsv } from "@resolver/schemas/timing";
import { TIMING_COLUMNS, timingCsv, toCsv } from "../lib/csv";
import { localDate } from "../lib/view";
import { usePwaStore } from "../store/pwa";
import { useSessionStore } from "../store/session";
import { pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";
const bundleFor = (id: string) => families.find((f) => f.bundle.family.familyId === id)?.bundle;
const logCard = () => screen.getByRole("heading", { name: "Bench log" }).closest("section")!;

describe("bench: the log (fixture-tiny)", () => {
  beforeEach(async () => {
    await resetBench();
    usePwaStore.setState({ cached: false, updateReady: false, applyUpdate: () => undefined });
  });

  it("lists past sessions on entry, newest first, with time to resolved, and reopens one", async () => {
    const user = userEvent.setup();
    renderAt("/");
    expect(screen.queryByRole("heading", { name: "Bench log" })).not.toBeInTheDocument();

    // Session 1: typed, resolved at once.
    await user.type(screen.getByLabelText(CODE_FIELD), "FX 20 C1/10L-VM");
    await user.click(screen.getByRole("button", { name: "Decode" }));
    expect(await screen.findByText(/Repair-resolved/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New session" }));
    expect(await screen.findByRole("heading", { name: "Bench log" })).toBeInTheDocument();
    expect(screen.getByText("1 session · 1 resolved")).toBeInTheDocument();

    // Session 2: from the family alone, still open.
    await user.click(within(pane("Diagram pane") as HTMLElement).getByRole("button", { name: /Fixture FX \/10/ }));
    expect(await screen.findByText("Family: Fixture FX /10 (synthetic test family)")).toBeInTheDocument();
    cleanup();
    renderAt("/");
    expect(screen.getByText("2 sessions · 1 resolved")).toBeInTheDocument();
    const rows = within(logCard()).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/family only/);
    expect(rows[0]).toHaveTextContent("open");
    expect(rows[1]).toHaveTextContent("FX 20 C1/10L-VM");
    expect(rows[1]).toHaveTextContent(/\d+s/);
    expect(rows[1]).toHaveTextContent("resolved");

    await user.click(within(rows[1]!).getByRole("button"));
    expect(await screen.findByText("FX-HSG-20")).toBeInTheDocument();
    expect(pane("Resolved")).not.toBeNull();
  });

  it("exports the log as CSV and confirms the file name", async () => {
    const user = userEvent.setup();
    useSessionStore.getState().start("fixture-tiny", [codeEvidence("e1", "FX 20 C1/10L-VM")]);
    renderAt("/");
    await user.click(screen.getByRole("button", { name: "Export timing CSV (1)" }));
    expect(await screen.findByText(`bench-timing_${localDate(new Date())}.csv → bench export folder`)).toBeInTheDocument();
  });

  it("the CSV has one row per session, oldest first, with seconds to resolve, method, and what the session took", () => {
    const store = useSessionStore.getState();
    const a = store.start("fixture-tiny", [codeEvidence("e1", "FX 20 C1/10L-VM")]);
    store.markResolved(a);
    const b = store.start("fixture-tiny", [{ id: "e2", kind: "familyGuess", source: "manual", confidence: 1, implies: { always: true }, raw: "fixture-tiny" }]);
    const rot = bundleFor("fixture-tiny")!.discriminators.find((d) => d.targets.includes("rot"))!;
    store.append(b, answerEvidence("e3", rot, rot.answers[0]!.label));
    store.append(b, { id: "e4", kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: ["size", "45"] } });
    store.retract(b, "e4");

    const csv = timingCsv(Object.values(useSessionStore.getState().sessions), bundleFor);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(TIMING_COLUMNS.join(","));
    expect(lines).toHaveLength(4);
    expect(lines[3]).toBe("");
    const row = (line: string) => Object.fromEntries(TIMING_COLUMNS.map((c, i) => [c, line.split(",")[i]]));
    const [first, second] = [row(lines[1]!), row(lines[2]!)];
    expect(first).toMatchObject({
      sessionId: a,
      familyId: "fixture-tiny",
      family: "Fixture FX /10 (synthetic test family)",
      secondsToResolve: "0",
      method: "typed",
      nameplateReadable: "Y",
      code: "FX 20 C1/10L-VM",
      replacementCode: "FX 20 C1/10L-VM",
      status: "resolved",
      candidates: "1",
      questions: "0",
      fragments: "0",
      retractions: "0",
      failedParts: "0",
    });
    expect(first.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(first.resolvedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(second).toMatchObject({
      sessionId: b,
      resolvedAt: "",
      secondsToResolve: "",
      method: "family",
      nameplateReadable: "N",
      code: "",
      status: "partial",
      questions: "1",
      fragments: "0",
      retractions: "1",
    });
  });

  it("reads back through the readout's parser: the bench writes this file and `pnpm metrics` reads it", () => {
    const store = useSessionStore.getState();
    const a = store.start("fixture-tiny", [codeEvidence("e1", "FX 20 C1/10L-VM")]);
    store.markResolved(a);
    store.accept(a);
    const b = store.start("fixture-tiny", [{ id: "e2", kind: "familyGuess", source: "manual", confidence: 1, implies: { always: true }, raw: "fixture-tiny" }]);

    const [first, second] = readTimingCsv(timingCsv(Object.values(useSessionStore.getState().sessions), bundleFor));
    expect(first).toMatchObject({ sessionId: a, secondsToResolve: 0, nameplateReadable: true, accepted: true, status: "resolved", candidates: 1 });
    // The open session: no resolution time and no packet opened — nulls, which the readout
    // prints as "not recorded" rather than as a zero-minute session.
    expect(second).toMatchObject({ sessionId: b, resolvedAt: null, secondsToResolve: null, nameplateReadable: false, accepted: false });
  });

  it("quotes CSV fields that carry commas, quotes, or line breaks", () => {
    expect(toCsv(["a", "b"], [{ a: 'x,"y"', b: null }, { a: "line\nbreak", b: 3 }])).toBe('a,b\r\n"x,""y""",\r\n"line\nbreak",3\r\n');
  });

  it("says when the bench is cached for offline use, and offers an update only as a reload", async () => {
    const user = userEvent.setup();
    renderAt("/");
    expect(screen.queryByText(/Cached for offline use/)).not.toBeInTheDocument();
    usePwaStore.setState({ cached: true });
    expect(await screen.findByText(/Cached for offline use/)).toBeInTheDocument();

    const applyUpdate = vi.fn();
    usePwaStore.setState({ updateReady: true, applyUpdate });
    await user.click(await screen.findByRole("button", { name: "Reload for the update" }));
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Cached for offline use/)).not.toBeInTheDocument();
  });
});
