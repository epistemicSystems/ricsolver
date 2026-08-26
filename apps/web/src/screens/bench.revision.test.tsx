import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { familyForCode } from "../lib/route";
import { onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";

/** A product number's design code picks its revision directory, and the packet says which (PRD F16). */
describe("bench: revision routing on Char-Lynn 2000 (designs 003 / 004 / 005)", () => {
  beforeEach(resetBench);

  it("routes each design code to its own family; an unreadable suffix falls to the current design", () => {
    expect(familyForCode("104-1004-003")?.bundle.family.familyId).toBe("danfoss-charlynn-2000-003");
    expect(familyForCode("104-1004-004")?.bundle.family.familyId).toBe("danfoss-charlynn-2000-004");
    expect(familyForCode("104-1004-005")?.bundle.family.familyId).toBe("danfoss-charlynn-2000-005");
    expect(familyForCode("104-1004-???")?.bundle.family.familyId).toBe("danfoss-charlynn-2000-005");
    // A second real family with a different code shape routes on its printed tokens; its absent
    // "(without code)" prefix matches anything and must not pull unreadable input its way.
    expect(familyForCode("A10VSO45DFR/31R-VSA12N00")?.bundle.family.familyId).toBe("rexroth-a10vso-31");
    expect(familyForCode("A10VSO 71 DFR1/31L-VSA42K07H")?.bundle.family.familyId).toBe("rexroth-a10vso-31");
    expect(familyForCode("ZZZ")?.bundle.family.familyId).toBe("danfoss-charlynn-2000-005");
    expect(familyForCode("FX 45 ?/10-N")?.bundle.family.familyId).toBe("fixture-tiny");
  });

  it("shows one chip per lineage — the current design, never a superseded one", () => {
    renderAt("/");
    expect(screen.getByRole("button", { name: /design 005/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /design 004/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /design 003/ })).not.toBeInTheDocument();
  });

  it("a design-004 product number resolves against the 004 directory with its own part numbers", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.type(screen.getByLabelText(CODE_FIELD), "104-1004-004");
    expect(screen.getByText("Char-Lynn 2000 series Geroler motor, design 004")).toBeInTheDocument(); // live decode names the routed family
    await user.click(screen.getByRole("button", { name: "Decode" }));

    expect(await screen.findByText(/grammar danfoss-charlynn-2000-004 v1/)).toBeInTheDocument();
    expect(pane("Resolved")).not.toBeNull();
    expect(onlySession().familyId).toBe("danfoss-charlynn-2000-004");
    expect(screen.getByText("61203")).toBeInTheDocument(); // spacer bearing kit: 003/004 only
    expect(screen.getByText("8433")).toBeInTheDocument(); // valve drive: 004 and 005
    expect(screen.queryByText("8038")).not.toBeInTheDocument(); // the 003 valve drive
    expect(screen.getByText("104-1004-004")).toBeInTheDocument(); // replacement code prints the same product number
  });

  it("the same product on design 003 and 005 gets that design's parts", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.type(screen.getByLabelText(CODE_FIELD), "104-1004-003");
    await user.click(screen.getByRole("button", { name: "Decode" }));
    expect(await screen.findByText(/grammar danfoss-charlynn-2000-003 v1/)).toBeInTheDocument();
    expect(screen.getByText("8038")).toBeInTheDocument(); // valve drive, design 003
    expect(screen.getByText("8289")).toBeInTheDocument(); // drive for 9.6 in³, design 003
    expect(screen.queryByText("8433")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New session" }));
    await user.type(await screen.findByLabelText(CODE_FIELD), "104-1004-005");
    await user.click(screen.getByRole("button", { name: "Decode" }));
    expect(await screen.findByText(/grammar danfoss-charlynn-2000-005 v1/)).toBeInTheDocument();
    expect(screen.getByText("8433")).toBeInTheDocument();
    expect(screen.queryByText("61203")).not.toBeInTheDocument(); // spacer kit does not apply on 005
    // Human-validated against the on-domain parts list 2026-08-25; nothing renders as draft.
    expect(screen.getAllByLabelText("provenance: validated").length).toBeGreaterThan(10);
    expect(screen.queryByLabelText("provenance: draft")).not.toBeInTheDocument();
  });
});
