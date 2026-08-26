import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DecodeStrip } from "./DecodeStrip";
import { segmentsFull, segmentsPartial } from "../stories/fixtures";

describe("DecodeStrip", () => {
  it("renders determined tokens with their meanings", () => {
    render(<DecodeStrip segments={segmentsFull} />);
    expect(screen.getByText("C1")).toBeInTheDocument();
    expect(screen.getByText("Load sensing, variant 1")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(segmentsFull.length);
  });

  it("marks holes and lets the user pick from the remaining domain", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<DecodeStrip segments={segmentsPartial} onPick={onPick} />);

    expect(screen.getByText('unrecognized Control at "?/10"')).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Control: choose a value" }));
    await user.click(await screen.findByRole("button", { name: /^C1\b/ }));
    expect(onPick).toHaveBeenCalledWith("control", "C1");
  });

  it('draws a determined "(without code)" token as a dash, never as a hole', () => {
    render(
      <DecodeStrip
        segments={[
          { id: "version", label: "Version", optional: true, value: "", meaning: "Standard version for mineral oil (without code)" },
          { id: "size", label: "Size", value: "45", meaning: "45 cm³" },
        ]}
      />,
    );
    expect(screen.getByTitle("Standard version for mineral oil (without code)")).toHaveTextContent("—");
    expect(screen.queryByLabelText("Version: undetermined")).not.toBeInTheDocument();
  });

  it("is read-only without onPick", () => {
    render(<DecodeStrip segments={segmentsPartial} />);
    expect(screen.queryByRole("button", { name: "Control: choose a value" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Control: undetermined")).toBeInTheDocument();
  });
});
