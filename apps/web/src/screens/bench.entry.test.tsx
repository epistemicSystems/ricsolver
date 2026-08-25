import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSessionStore } from "../store/session";
import { onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";

describe("bench: entry state (fixture-tiny)", () => {
  beforeEach(resetBench);

  it("frames capture and family chips on the left, and decodes what is typed before it is submitted", async () => {
    const user = userEvent.setup();
    renderAt("/");
    expect(pane("Diagram pane")).not.toBeNull();
    expect(pane("Entry")).not.toBeNull();
    expect(screen.getByText("Fixture bench")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Photograph the nameplate" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Decode" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(CODE_FIELD), "FX 45 ?/10-N");
    expect(screen.getByRole("heading", { name: "Decode" })).toBeInTheDocument();
    expect(screen.getByText("12 variants match")).toBeInTheDocument();
    // The live strip is read-only: holes show, nothing is pickable until the code is submitted.
    expect(screen.getByLabelText("Control: undetermined")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Control: choose a value" })).not.toBeInTheDocument();
    expect(Object.keys(useSessionStore.getState().sessions)).toHaveLength(0);
  });

  it("an unloaded family only leaves a note; the loaded family is evidence on its own", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.click(screen.getByRole("button", { name: /Fixture VX \/1/ }));
    expect(screen.getByText(/is loaded on this bench — other families sync from the library/)).toBeInTheDocument();
    expect(Object.keys(useSessionStore.getState().sessions)).toHaveLength(0);
    expect(pane("Entry")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /Fixture FX \/10/ }));
    expect(await screen.findByText("Family: Fixture FX /10 (synthetic test family)")).toBeInTheDocument();
    expect(pane("Resolving")).not.toBeNull();
    expect(screen.getByText("Which way does the shaft turn viewed from the shaft end?")).toBeInTheDocument();
    expect(onlySession().evidence).toMatchObject([{ kind: "familyGuess", source: "manual", raw: "fixture-tiny" }]);
  });

  it("a confirmed nameplate read becomes OCR evidence with its confidence and starts resolving", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.click(screen.getByRole("button", { name: "Photograph the nameplate" }));
    const read = screen.getByRole("textbox", { name: /confirm or correct/ });
    expect(read).toHaveValue("FX 45 ?/10-N");
    expect(screen.getByText(/OCR confidence 0\.82/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Use this code" }));
    expect(await screen.findByText('Code "FX 45 ?/10-N" (nameplate photo)')).toBeInTheDocument();
    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(pane("Resolving")).not.toBeNull();
    expect(onlySession().evidence).toMatchObject([{ kind: "codeText", source: "ocr", confidence: 0.82, raw: "FX 45 ?/10-N" }]);
  });
});
