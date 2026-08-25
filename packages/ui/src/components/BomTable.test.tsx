import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BomTable } from "./BomTable";
import { bomRows, bomUndetermined } from "../stories/fixtures";

describe("BomTable", () => {
  it("separates applicable lines from undetermined ones", () => {
    render(<BomTable rows={bomRows.filter((r) => r.itemNo !== "12")} undetermined={bomUndetermined} />);
    expect(screen.getByText("FX-HSG-20")).toBeInTheDocument();
    expect(screen.getByText(/Undetermined · withheld/)).toBeInTheDocument();
    expect(screen.getAllByText("needs Rotation")).toHaveLength(2);
  });

  it("toggles failed items in mark-failed mode", async () => {
    const user = userEvent.setup();
    const onToggleFailed = vi.fn();
    render(<BomTable rows={bomRows} markFailedMode failedItems={["7"]} onToggleFailed={onToggleFailed} />);
    expect(screen.getByRole("checkbox", { name: "Mark item 7 failed" })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Mark item 20 failed" }));
    expect(onToggleFailed).toHaveBeenCalledWith("20");
  });
});
