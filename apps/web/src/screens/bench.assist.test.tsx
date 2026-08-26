/**
 * The two model-assisted cards on the bench (execution plan Sprint 6.2). Both sit *on top of*
 * the deterministic path and the tests say so from both sides:
 *
 *  - unconfigured or offline, neither card exists and the panes are the panes Sprint 4.3 and
 *    Sprint 4.2 shipped;
 *  - configured, a description can only ever speak to boxes the resolver still has open —
 *    never a safety-critical one — nothing is applied without a tap, and anything the grammar
 *    does not allow is stopped here, one step short of the evidence log;
 *  - an answer from the manual is display only: it cites sections out of `procedures.json`
 *    and leaves the packet and the evidence log exactly where they were.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FreeformRequest, FreeformSuggestions } from "@resolver/schemas/freeform";
import type { ManualAnswer, ManualRequest } from "@resolver/schemas/manual";
import { useSessionStore } from "../store/session";
import { onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";
const DESCRIBE_FIELD = "What can you see on the unit?";
const QUESTION_FIELD = "Your question about this unit";

/** A proxy that answers with one reply, and records what it was sent. */
function stubProxy(reply: unknown | Error) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (reply instanceof Error) throw reply;
    return { ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => reply } as unknown as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const sentBody = <T,>(fetchMock: ReturnType<typeof stubProxy>): T => JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as T;

const SUGGESTED: FreeformSuggestions = {
  suggestions: [{ positionId: "control", value: "C1", confidence: 0.86, quote: "load sensing", why: "the control is named outright" }],
  unmatched: ["it whines at pressure"],
};

const startFromFamily = async (user: ReturnType<typeof userEvent.setup>) => {
  renderAt("/");
  await user.click(within(pane("Diagram pane") as HTMLElement).getByRole("button", { name: /Fixture FX \/10/ }));
  expect(await screen.findByText("Which way does the shaft turn viewed from the shaft end?")).toBeInTheDocument();
};

describe("bench: freeform evidence (fixture-tiny)", () => {
  beforeEach(resetBench);
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("with no assistant configured, the resolving pane is the pane it has always been", async () => {
    await startFromFamily(userEvent.setup());
    expect(screen.queryByLabelText(DESCRIBE_FIELD)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clockwise" })).toBeInTheDocument();
  });

  describe("with a freeform proxy configured", () => {
    beforeEach(() => vi.stubEnv("VITE_FREEFORM_URL", "/__ocr/freeform"));

    it("offers only the boxes the resolver still has open, and never a safety-critical one", async () => {
      const user = userEvent.setup();
      const fetchMock = stubProxy(SUGGESTED);
      await startFromFamily(user);

      await user.type(screen.getByLabelText(DESCRIBE_FIELD), "Load sensing, it whines at pressure");
      await user.click(screen.getByRole("button", { name: "Read this description" }));
      expect(await screen.findByText(/Load sensing, variant 1/)).toBeInTheDocument();

      const request = sentBody<FreeformRequest>(fetchMock);
      expect(fetchMock).toHaveBeenCalledWith("/__ocr/freeform", expect.objectContaining({ method: "POST" }));
      // Rotation is safety-critical: it is asked, with its howTo, and never suggested.
      expect(request.vocabulary.map((p) => p.id)).not.toContain("rot");
      expect(request.vocabulary.map((p) => p.id)).toEqual(expect.arrayContaining(["size", "control", "seals"]));
      // A one-token box is already settled, so there is nothing to suggest about it.
      expect(request.vocabulary.map((p) => p.id)).not.toContain("type");
      expect(request.vocabulary.find((p) => p.id === "control")?.tokens.map((t) => t.value)).toEqual(["A", "B", "C1"]);
    });

    it("a suggestion is a proposal: it reaches the evidence log only when it is tapped", async () => {
      const user = userEvent.setup();
      stubProxy(SUGGESTED);
      await startFromFamily(user);

      await user.type(screen.getByLabelText(DESCRIBE_FIELD), "Load sensing, it whines at pressure");
      await user.click(screen.getByRole("button", { name: "Read this description" }));
      expect(await screen.findByText(/From “load sensing”/)).toBeInTheDocument();
      // What the vocabulary had no home for is shown, not folded into the evidence.
      expect(screen.getByText("“it whines at pressure”")).toBeInTheDocument();
      expect(screen.getByText("72 variants match")).toBeInTheDocument();
      expect(onlySession().evidence).toHaveLength(1);

      await user.click(screen.getByRole("button", { name: "Apply: Control = C1" }));
      const entry = (await screen.findByText("Control = C1 (Load sensing, variant 1)")).closest("li") as HTMLElement;
      expect(onlySession().evidence[1]).toMatchObject({ kind: "codeFragment", source: "model", confidence: 0.86, implies: { eq: ["control", "C1"] } });
      // The model's own confidence travels with it — the mapping is the model's claim.
      expect(within(entry).getByText("86%")).toBeInTheDocument();
      expect(within(entry).getByText("model")).toBeInTheDocument();
      expect(screen.getByText("applied — it is in the evidence trail")).toBeInTheDocument();
      // And it narrows like any other evidence — C1 rules out size 10 (constraint c1-needs-size),
      // so the candidate set falls by more than the control box alone.
      expect(screen.getByText("16 variants match")).toBeInTheDocument();
    });

    it("applying one suggestion re-checks the others: a chip the constraints rule out disappears", async () => {
      const user = userEvent.setup();
      stubProxy({
        suggestions: [
          { positionId: "control", value: "C1", confidence: 0.86, quote: "Load sensing", why: "named outright" },
          { positionId: "size", value: "10", confidence: 0.5, quote: "10 cc", why: "displacement named" },
        ],
        unmatched: [],
      });
      await startFromFamily(user);

      await user.type(screen.getByLabelText(DESCRIBE_FIELD), "Load sensing, 10 cc");
      await user.click(screen.getByRole("button", { name: "Read this description" }));
      expect(await screen.findByRole("button", { name: "Apply: Size (cc) = 10" })).toBeInTheDocument();

      // c1-needs-size: load sensing exists only on 20 and 45, so 10 leaves the domain and with it
      // the chip — rather than appending evidence that would quietly do nothing.
      await user.click(screen.getByRole("button", { name: "Apply: Control = C1" }));
      expect(screen.queryByRole("button", { name: "Apply: Size (cc) = 10" })).not.toBeInTheDocument();
      expect(onlySession().evidence).toHaveLength(2);
    });

    it("a value the grammar does not allow is stopped one step short of the log", async () => {
      const user = userEvent.setup();
      stubProxy({ suggestions: [{ positionId: "control", value: "Z9", confidence: 0.99, quote: "load sensing", why: "invented" }], unmatched: [] });
      await startFromFamily(user);

      await user.type(screen.getByLabelText(DESCRIBE_FIELD), "Load sensing");
      await user.click(screen.getByRole("button", { name: "Read this description" }));
      expect(await screen.findByRole("status")).toHaveTextContent("The description could not be read.");
      expect(screen.queryByRole("button", { name: /^Apply/ })).not.toBeInTheDocument();
      expect(onlySession().evidence).toHaveLength(1);
    });

    it("an unreachable proxy leaves the question standing", async () => {
      const user = userEvent.setup();
      stubProxy(new Error("network down"));
      await startFromFamily(user);

      await user.type(screen.getByLabelText(DESCRIBE_FIELD), "Load sensing");
      await user.click(screen.getByRole("button", { name: "Read this description" }));
      expect(await screen.findByRole("status")).toHaveTextContent("The description could not be read.");
      expect(screen.getByRole("button", { name: "Clockwise" })).toBeEnabled();
    });

    it("offline there is no card at all — the bench does not know it exists", async () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      await startFromFamily(userEvent.setup());
      expect(screen.queryByLabelText(DESCRIBE_FIELD)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Clockwise" })).toBeInTheDocument();
    });
  });
});

describe("bench: ask-the-manual (rexroth-4we-6x)", () => {
  const ANSWER: ManualAnswer = {
    answer: "Technical data covers the switching times and the seal compatibility for this valve.",
    covered: true,
    citations: [{ sectionId: "technical-data", note: "switching times are tabulated there" }],
  };

  const resolveAValve = async (user: ReturnType<typeof userEvent.setup>) => {
    renderAt("/");
    await user.type(screen.getByLabelText(CODE_FIELD), "4WE 6 D6X/EG24N9K4");
    await user.click(screen.getByRole("button", { name: "Decode" }));
    expect(await screen.findByText(/Repair-resolved/)).toBeInTheDocument();
  };

  beforeEach(resetBench);
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is not on the packet unless it is configured", async () => {
    await resolveAValve(userEvent.setup());
    expect(screen.queryByLabelText(QUESTION_FIELD)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Procedures" })).toBeInTheDocument();
  });

  describe("with a manual proxy configured", () => {
    beforeEach(() => vi.stubEnv("VITE_MANUAL_URL", "/__ocr/manual"));

    it("answers from the sections the bundle indexes, and cites them out of the bundle", async () => {
      const user = userEvent.setup();
      const fetchMock = stubProxy(ANSWER);
      await resolveAValve(user);

      await user.type(screen.getByLabelText(QUESTION_FIELD), "How long does it take to switch?");
      await user.click(screen.getByRole("button", { name: "Ask" }));
      expect(await screen.findByText(/Technical data covers the switching times/)).toBeInTheDocument();

      const request = sentBody<ManualRequest>(fetchMock);
      expect(request.sections.map((s) => s.id)).toContain("technical-data");
      expect(request.spec.length).toBeGreaterThan(0);
      // The citation is titled and located from procedures.json, not from what the model said.
      const card = within(document.querySelector('[aria-label="Ask the manual"]') as HTMLElement);
      expect(card.getByText(/pp\. 11–13, Technical data/)).toBeInTheDocument();
      expect(card.getByText(/switching times are tabulated there/)).toBeInTheDocument();
    });

    it("nothing it says is evidence: the packet and the log are where they were", async () => {
      const user = userEvent.setup();
      stubProxy(ANSWER);
      await resolveAValve(user);
      const before = onlySession().evidence.length;

      await user.type(screen.getByLabelText(QUESTION_FIELD), "How long does it take to switch?");
      await user.click(screen.getByRole("button", { name: "Ask" }));
      expect(await screen.findByText(/Technical data covers the switching times/)).toBeInTheDocument();

      expect(onlySession().evidence).toHaveLength(before);
      expect(pane("Resolved")).not.toBeNull();
      expect(screen.getByText("4WE 6 D6X/EG24N9K4")).toBeInTheDocument();
    });

    it("a citation naming a section nobody supplied is refused before it is shown", async () => {
      const user = userEvent.setup();
      stubProxy({ answer: "See the overhaul section.", covered: true, citations: [{ sectionId: "invented-section" }] });
      await resolveAValve(user);

      await user.type(screen.getByLabelText(QUESTION_FIELD), "Torque?");
      await user.click(screen.getByRole("button", { name: "Ask" }));
      expect(await screen.findByRole("status")).toHaveTextContent("The question could not be answered.");
      expect(useSessionStore.getState().sessions).toBeTruthy();
    });

    it("offline there is no card at all", async () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      await resolveAValve(userEvent.setup());
      expect(screen.queryByLabelText(QUESTION_FIELD)).not.toBeInTheDocument();
    });
  });
});
