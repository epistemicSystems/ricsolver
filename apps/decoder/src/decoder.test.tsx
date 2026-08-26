import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Decoder } from "./Decoder";
import { bundledFamilyDirs, families } from "./data/families";

const CODE_FIELD = "Model code — type or paste from the nameplate";

describe("public decoder (Sprint 3.1)", () => {
  it("bundles only real families — synthetic fixtures never ship on the public page", () => {
    expect(families.length).toBeGreaterThan(0);
    // The glob itself excludes fixtures, so their data is absent from the bundle — not merely hidden from the chips.
    expect(bundledFamilyDirs.length).toBeGreaterThan(0);
    expect(bundledFamilyDirs.some((d) => d.startsWith("fixture-"))).toBe(false);
    expect(families.some((f) => f.family.familyId.startsWith("fixture-"))).toBe(false);
    expect(families.map((f) => f.family.familyId)).toContain("danfoss-charlynn-2000-005");
    expect(families.map((f) => f.family.familyId)).toContain("rexroth-a10vso-31");
  });

  it("a tapped family chip loads that family's own datasheet example and decodes it", async () => {
    const user = userEvent.setup();
    render(<Decoder />);
    expect(screen.queryByRole("list", { name: "decoded model code" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /design 005/ }));
    expect(screen.getByRole("list", { name: "decoded model code" })).toBeInTheDocument();
    expect(screen.getByText("1 variant — fully determined")).toBeInTheDocument();
  });

  it("a typed code routes to its revision directory and shows the spec", async () => {
    const user = userEvent.setup();
    render(<Decoder />);
    await user.type(screen.getByLabelText(CODE_FIELD), "104-1228-004");
    expect(screen.getByText("Char-Lynn 2000 series Geroler motor, design 004")).toBeInTheDocument();
    expect(screen.getAllByText("104-1228").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1-1\/4 in straight/).length).toBeGreaterThan(0);
  });

  it("a truncated code narrows: the single legal design code fills itself in", async () => {
    const user = userEvent.setup();
    render(<Decoder />);
    await user.type(screen.getByLabelText(CODE_FIELD), "104-1228");
    // The resolver, not the parser: design has one legal token on 005, so narrowing determines it.
    expect(screen.getByText("1 variant — fully determined")).toBeInTheDocument();
    expect(screen.getAllByText("005").length).toBeGreaterThan(0);
  });

  it("an unreadable code shows the open position and how many values stay legal", async () => {
    const user = userEvent.setup();
    render(<Decoder />);
    await user.type(screen.getByLabelText(CODE_FIELD), "ZZZ");
    expect(screen.getByLabelText("Product number: undetermined")).toBeInTheDocument();
    expect(screen.getByText("184 possible")).toBeInTheDocument();
    expect(screen.getByText("184 variants match")).toBeInTheDocument();
  });

  it("a Rexroth code decodes to one variant with its absent boxes drawn as dashes", async () => {
    const user = userEvent.setup();
    render(<Decoder />);
    await user.type(screen.getByLabelText(CODE_FIELD), "A10VSO45DFR/31R-VSA12N00");
    expect(screen.getByText("1 variant — fully determined")).toBeInTheDocument();
    expect(screen.getByTitle("Standard version for mineral oil (without code)")).toHaveTextContent("—");
    expect(screen.queryByLabelText("Version: undetermined")).not.toBeInTheDocument();
    expect(screen.getAllByText("DFR").length).toBeGreaterThan(0);
  });

  it("with no capture endpoint or concierge configured, nothing offers to send anything", async () => {
    const user = userEvent.setup();
    render(<Decoder />);
    await user.type(screen.getByLabelText(CODE_FIELD), "104-1228-005");
    expect(screen.queryByText(/Share this code/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Send a nameplate/)).not.toBeInTheDocument();
  });
});
