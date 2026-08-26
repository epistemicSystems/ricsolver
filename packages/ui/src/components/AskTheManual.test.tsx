import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AskTheManual, type ManualCitationRow } from "./AskTheManual";

const CITATION: ManualCitationRow = {
  sectionId: "vq-reverse-rotation",
  title: "Reversing a cartridge kit's rotation",
  sourceId: "AX438768117869en-000101",
  locator: "p. 2, note: torque to 50 lb·in",
};

describe("AskTheManual", () => {
  it("asks the sections the bundle indexes, and says how many there are", async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    render(<AskTheManual phase="idle" question="  torque for the cover screws?  " sectionCount={8} onAsk={onAsk} />);
    expect(screen.getByText("8 sections indexed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ask" }));
    expect(onAsk).toHaveBeenCalledWith("torque for the cover screws?");
  });

  it("shows the answer with the section it came from", () => {
    render(<AskTheManual phase="answered" question="torque?" answer="The note gives 50 lb·in." covered citations={[{ ...CITATION, note: "printed in the note" }]} />);
    expect(screen.getByRole("status")).toHaveTextContent("The note gives 50 lb·in.");
    expect(screen.getByText("Reversing a cartridge kit's rotation")).toBeInTheDocument();
    expect(screen.getByText(/AX438768117869en-000101/)).toBeInTheDocument();
    expect(screen.getByText(/printed in the note/)).toBeInTheDocument();
  });

  it("an answer the index does not cover is shown as exactly that", () => {
    render(<AskTheManual phase="answered" question="clearance?" answer="Nothing indexed here gives a clearance." covered={false} citations={[]} />);
    expect(screen.getByText("not in the indexed sections")).toBeInTheDocument();
    expect(screen.getByText(/read this as a pointer to look elsewhere/)).toBeInTheDocument();
  });

  it("says what it is answering from, and that nothing here is evidence", () => {
    render(<AskTheManual phase="idle" />);
    expect(screen.getByText(/Nothing said here is evidence: the packet above does not change/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
  });

  it("holds the field while the model reads, and a failure leaves the procedures list standing", () => {
    const { rerender } = render(<AskTheManual phase="asking" question="torque?" />);
    expect(screen.getByRole("textbox")).toBeDisabled();
    rerender(<AskTheManual phase="idle" question="torque?" error="The question could not be answered." />);
    expect(screen.getByRole("status")).toHaveTextContent("The question could not be answered. The sections are listed under Procedures above");
  });
});
