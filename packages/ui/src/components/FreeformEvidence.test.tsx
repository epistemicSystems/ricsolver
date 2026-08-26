import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FreeformEvidence, type FreeformSuggestionRow } from "./FreeformEvidence";

const SHAFT: FreeformSuggestionRow = {
  id: "shaft",
  positionLabel: "Shaft",
  value: "S",
  meaning: "Splined, SAE B",
  quote: "splined shaft",
  why: "the shaft is named outright",
  confidence: 0.93,
};

describe("FreeformEvidence", () => {
  it("hands over the description, trimmed, and only on the technician's word", async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    const onTextChange = vi.fn();
    render(<FreeformEvidence phase="idle" text="  splined shaft  " onAsk={onAsk} onTextChange={onTextChange} />);
    await user.click(screen.getByRole("button", { name: "Read this description" }));
    expect(onAsk).toHaveBeenCalledWith("splined shaft");
  });

  it("has nothing to send while the field is empty", () => {
    render(<FreeformEvidence phase="idle" text="" />);
    expect(screen.getByRole("button", { name: "Read this description" })).toBeDisabled();
  });

  it("shows each mapping with the words it was read from, and applies only on a tap", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onDismiss = vi.fn();
    render(<FreeformEvidence phase="suggested" text="splined shaft" suggestions={[SHAFT]} onApply={onApply} onDismiss={onDismiss} />);
    expect(screen.getByText(/Splined, SAE B/)).toBeInTheDocument();
    expect(screen.getByText(/From “splined shaft” — the shaft is named outright/)).toBeInTheDocument();
    expect(screen.getByText("93%")).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Apply: Shaft = S" }));
    expect(onApply).toHaveBeenCalledWith("shaft");
    await user.click(screen.getByRole("button", { name: "Not that" }));
    expect(onDismiss).toHaveBeenCalledWith("shaft");
  });

  it("says out loud when a mapping is weak — and still will not apply it", () => {
    render(<FreeformEvidence phase="suggested" suggestions={[{ ...SHAFT, confidence: 0.3 }]} />);
    expect(screen.getByText("uncertain")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply: Shaft = S" })).toBeEnabled();
  });

  it("an applied suggestion is spent: the evidence trail is the record", () => {
    render(<FreeformEvidence phase="suggested" suggestions={[{ ...SHAFT, applied: true }]} />);
    expect(screen.getByText("applied — it is in the evidence trail")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Apply/ })).not.toBeInTheDocument();
  });

  it("keeps what it could not place in the technician's own words", () => {
    render(<FreeformEvidence phase="suggested" suggestions={[]} unmatched={["it whines at pressure"]} />);
    expect(screen.getByRole("status")).toHaveTextContent("Nothing in that description matched a box that is still open");
    expect(screen.getByText("“it whines at pressure”")).toBeInTheDocument();
  });

  it("says what it will never suggest, and what a failure costs (nothing)", () => {
    const { rerender } = render(<FreeformEvidence phase="idle" />);
    expect(screen.getByText(/safety-critical boxes are never suggested/)).toBeInTheDocument();
    rerender(<FreeformEvidence phase="idle" text="splined shaft" error="The description could not be read." />);
    expect(screen.getByRole("status")).toHaveTextContent("The description could not be read. Answer the question below instead");
    expect(screen.getByRole("button", { name: "Read this description" })).toBeEnabled();
  });

  it("holds the field while the model reads", () => {
    render(<FreeformEvidence phase="asking" text="splined shaft" />);
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reading your description…" })).toBeDisabled();
  });
});
