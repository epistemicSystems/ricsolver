import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { itemState, onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";
const ROTATION = "Which way does the shaft turn viewed from the shaft end?";

async function startPartial(user: ReturnType<typeof userEvent.setup>) {
  renderAt("/");
  await user.type(screen.getByLabelText(CODE_FIELD), "FX 45 ?/10-N");
  await user.click(screen.getByRole("button", { name: "Decode" }));
  expect(await screen.findByText(ROTATION)).toBeInTheDocument();
}

describe("bench: resolving state (fixture-tiny)", () => {
  beforeEach(resetBench);

  it("asks the safety-critical question first and keeps the diagram in step with the packet", async () => {
    const user = userEvent.setup();
    await startPartial(user);
    expect(pane("Resolving")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Next question" })).toBeInTheDocument();
    expect(screen.getByText("12 variants match")).toBeInTheDocument();
    expect(screen.getByText("still needed: Rotation")).toBeInTheDocument();
    // Item 12 (valve plate) depends on rotation: undetermined; the housing and bearings apply already.
    expect(itemState("12")).toBe("undetermined");
    expect(itemState("1")).toBe("applicable");
    expect(itemState("20")).toBe("applicable");

    await user.click(screen.getByRole("button", { name: "Clockwise" }));
    // Repair-ready with variants left: still resolving, packet on offer, item 12 now applicable.
    expect(await screen.findByText(/Repair-resolved/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open packet" })).toBeInTheDocument();
    expect(screen.getByText("6 variants match")).toBeInTheDocument();
    expect(itemState("12")).toBe("applicable");
    expect(pane("Resolving")).not.toBeNull();
  });

  it("holes are pickable from the strip; retracting evidence appends and moves the bench back", async () => {
    const user = userEvent.setup();
    await startPartial(user);
    await user.click(screen.getByRole("button", { name: "Clockwise" }));
    await screen.findByRole("button", { name: "Open packet" });

    await user.click(screen.getByRole("button", { name: "Control: choose a value" }));
    await user.click(await screen.findByRole("button", { name: /^C1\b/ }));
    expect(await screen.findByText("Control = C1 (Load sensing, variant 1)")).toBeInTheDocument();
    expect(screen.getByText("2 variants match")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Retract: Which way does the shaft turn/ }));
    expect(await screen.findByRole("heading", { name: "Next question" })).toBeInTheDocument();
    expect(screen.getByText(ROTATION)).toBeInTheDocument();
    expect(screen.getByText("retracted")).toBeInTheDocument();
    expect(itemState("12")).toBe("undetermined");

    // Append-only: code, answer, fragment, retraction — nothing filtered.
    const { evidence } = onlySession();
    expect(evidence.map((e) => e.kind)).toEqual(["codeText", "discriminatorAnswer", "codeFragment", "discriminatorAnswer"]);
    expect(evidence[3]).toMatchObject({ retracts: evidence[1]!.id });
  });

  it("Open packet accepts a repair-ready session with variants left", async () => {
    const user = userEvent.setup();
    await startPartial(user);
    await user.click(screen.getByRole("button", { name: "Clockwise" }));
    await user.click(await screen.findByRole("button", { name: "Open packet" }));
    expect(await screen.findByText("FX-HSG-45")).toBeInTheDocument();
    expect(pane("Resolved")).not.toBeNull();
    expect(onlySession().accepted).toBe(true);
    // Still 6 variants, so no orderable code yet.
    expect(screen.getByText(/Cannot print yet/)).toBeInTheDocument();
  });
});
