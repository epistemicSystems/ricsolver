import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";

/** Headings of the packet, in the order the right pane puts them. */
const headings = () => screen.getAllByRole("heading").map((h) => h.textContent);
const leads = (section: string) => {
  const hs = headings();
  expect(hs).toContain(section);
  expect(hs.indexOf(section)).toBeLessThan(hs.indexOf("Specification"));
};

async function decode(code: string) {
  const user = userEvent.setup();
  renderAt("/");
  await user.type(screen.getByLabelText(CODE_FIELD), code);
  await user.click(screen.getByRole("button", { name: "Decode" }));
  expect(await screen.findByText(/Repair-resolved/)).toBeInTheDocument();
  return user;
}

/**
 * Plan Sprint 5.3 — what the resolved screen leads with, per paradigm (PRD §5.3, F14). The other two
 * paradigms have their own files: `bench.resolved.test.tsx` (piecePart) and `bench.valve.test.tsx`
 * (valveService). Nothing here is family-specific code; the lead follows `family.repairParadigm`.
 */
describe("bench: cartridgeKit (fixture-vx-1)", () => {
  beforeEach(resetBench);

  it("leads with the kit to order and never shows a piece-part BOM", async () => {
    await decode("VX 12-2M/1L");
    expect(pane("Resolved")).not.toBeNull();
    expect(onlySession().familyId).toBe("fixture-vx-1");

    leads("Order these kits");
    expect(screen.getByText("VX-CK-12")).toBeInTheDocument();
    expect(headings()).not.toContain("Bill of materials");
    // Nothing to mark failed: the cartridge is ordered whole.
    expect(screen.queryByRole("button", { name: /Mark failed/i })).not.toBeInTheDocument();
  });
});

describe("bench: replaceUnit (fixture-gx-2)", () => {
  beforeEach(resetBench);

  it("leads with the replacement code and says the unit is not rebuilt", async () => {
    const user = await decode("GX 08-RKM/2");
    // Repair-resolved, but the optional seal box leaves two variants, so the bench offers to narrow
    // further before it opens the packet.
    await user.click(screen.getByRole("button", { name: "Open packet" }));
    expect(pane("Resolved")).not.toBeNull();
    expect(onlySession().familyId).toBe("fixture-gx-2");

    leads("Replacement unit");
    expect(screen.getByText("GX 08-RKM/2")).toBeInTheDocument();
    expect(screen.getByText(/replaced, not rebuilt/)).toBeInTheDocument();
    // The code is the packet: no parts list, and no second copy of the code at the bottom.
    expect(headings()).not.toContain("Bill of materials");
    expect(headings()).not.toContain("Replacement code");
    expect(headings().filter((h) => h === "Replacement unit")).toHaveLength(1);
  });

  it("will not open the packet until every box the code needs is determined", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.click(within(pane("Diagram pane") as HTMLElement).getByRole("button", { name: /Fixture GX \/2/ }));
    expect(await screen.findByText("Which way does the shaft turn viewed from the shaft end?")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clockwise" }));
    // Rotation was the safety-critical box; for a replace-unit family the rest of the code is
    // required too, so the bench keeps asking rather than issuing a packet with nothing to order.
    expect(pane("Resolving")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Open packet" })).not.toBeInTheDocument();
    expect(await screen.findByText("What displacement is stamped on the body?")).toBeInTheDocument();
  });
});
