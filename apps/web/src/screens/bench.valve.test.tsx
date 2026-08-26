import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";

/** The second paradigm on the bench (plan Sprint 5.1): a valveService packet leads with the spool. */
describe("bench: valveService (rexroth-4we-6x)", () => {
  beforeEach(resetBench);

  it("a standard valve code lands on a packet that leads with the spool and its safety note", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.type(screen.getByLabelText(CODE_FIELD), "4WE 6 D6X/EG24N9K4");
    await user.click(screen.getByRole("button", { name: "Decode" }));
    expect(await screen.findByText(/Repair-resolved/)).toBeInTheDocument();
    expect(pane("Resolved")).not.toBeNull();

    const headings = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(headings.indexOf("Spool")).toBeGreaterThan(-1);
    expect(headings.indexOf("Spool")).toBeLessThan(headings.indexOf("Specification"));
    expect(headings).toContain("Service parts");
    expect(screen.getByText(/Safety-critical: the spool symbol and spring return/)).toBeInTheDocument();
    // The replacement code prints the data sheet's spacing, and the session is on the valve family.
    expect(screen.getByText("4WE 6 D6X/EG24N9K4")).toBeInTheDocument();
    expect(onlySession().familyId).toBe("rexroth-4we-6x");
  });

  it("from the family alone, the first question is about the spool, and answering it does not open the packet", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.click(within(pane("Diagram pane") as HTMLElement).getByRole("button", { name: /Bosch Rexroth WE 6/ }));
    expect(await screen.findByText("How many solenoids are on the valve?")).toBeInTheDocument();
    expect(pane("Resolving")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Two solenoids" }));
    // Still resolving: the symbol is safety-critical and a solenoid count cannot determine it.
    expect(pane("Resolving")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Open packet" })).not.toBeInTheDocument();
  });
});
