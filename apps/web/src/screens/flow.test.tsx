import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../App";
import { useSessionStore } from "../store/session";

function renderApp() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useSessionStore.getState().reset();
  window.localStorage.clear();
});

describe("bench flow on fixture-tiny", () => {
  it("decodes a full code into a repair-resolved packet with the right lines", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText("Model code"), "FX 20 C1/10L-VM");
    await user.click(screen.getByRole("button", { name: "Decode" }));

    expect(await screen.findByText("repair-resolved")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /view packet/i }));

    expect(await screen.findByText("FX-HSG-20")).toBeInTheDocument();
    expect(screen.getByText("FX-VP-L")).toBeInTheDocument();
    expect(screen.getByText("FX-SK-V")).toBeInTheDocument();
    expect(screen.getByText("FX 20 C1/10L-VM")).toBeInTheDocument();
    expect(screen.queryByText("FX-HSG-10")).not.toBeInTheDocument();
  });

  it("no-nameplate path asks the safety-critical question first, then narrows to resolved", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: /start from the family/i }));

    expect(await screen.findByText("Which way does the shaft turn viewed from the shaft end?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clockwise" }));

    expect(await screen.findByText("What size is stamped on the cylinder block?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "45" }));

    expect(await screen.findByText("What color is the shaft seal?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Black" }));

    expect(await screen.findByText("repair-resolved")).toBeInTheDocument();
  });

  it("picking a token for a hole becomes evidence, and retracting it reopens the hole", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText("Model code"), "FX 45 ?/10-N");
    await user.click(screen.getByRole("button", { name: "Decode" }));

    await user.click(await screen.findByRole("button", { name: "Control: choose a value" }));
    await user.click(await screen.findByRole("button", { name: /^C1\b/ }));
    expect(await screen.findByText("Control = C1 (Load sensing, variant 1)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Control: choose a value" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Retract: Control = C1/ }));
    expect(await screen.findByText("retracted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Control: choose a value" })).toBeInTheDocument();
  });
});
