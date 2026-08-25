import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { placeholder, validated } from "../stories/fixtures";

describe("ProvenanceBadge", () => {
  it("names the status so placeholder data is never silent", () => {
    render(<ProvenanceBadge {...placeholder} />);
    expect(screen.getByLabelText("provenance: placeholder")).toHaveTextContent("placeholder");
  });

  it("renders icon-only when asked", () => {
    render(<ProvenanceBadge {...validated} iconOnly />);
    expect(screen.getByLabelText("provenance: validated")).not.toHaveTextContent("validated");
  });
});
