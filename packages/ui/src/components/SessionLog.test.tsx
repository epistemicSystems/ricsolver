import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SessionLog } from "./SessionLog";
import { sessionRows } from "../stories/fixtures";

describe("SessionLog", () => {
  it("shows each session's start, identity, and time to resolved, and reopens on tap", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<SessionLog rows={sessionRows} onOpen={onOpen} />);
    expect(screen.getByText("FX 20 C1/10L-VM")).toBeInTheDocument();
    expect(screen.getByText("FX 45 ?/10-N → FX 45 C2/10R-N")).toBeInTheDocument();
    expect(screen.getByText("family only")).toBeInTheDocument();
    expect(screen.getAllByText("resolved")).toHaveLength(2);
    expect(screen.getByText("open")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /family only/ }));
    expect(onOpen).toHaveBeenCalledWith("s3");
  });

  it("renders read-only without a handler, and says so when empty", () => {
    render(<SessionLog rows={sessionRows} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    render(<SessionLog rows={[]} />);
    expect(screen.getByText("No sessions on this bench yet.")).toBeInTheDocument();
  });
});
