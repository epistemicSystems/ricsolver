import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DiagramThreeView } from "./DiagramThreeView";
import { diagramModel } from "../stories/fixtures";

// jsdom has no WebGL: three.js throws when it asks the canvas for a context, and the view must say so.
beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterAll(() => {
  vi.restoreAllMocks();
});

describe("DiagramThreeView", () => {
  it("falls back to a message when WebGL is unavailable", async () => {
    render(<DiagramThreeView diagram={diagramModel} exploded highlightItems={["12"]} label="12 · valve plate — selected" />);
    expect(screen.getByRole("group", { name: "fixture-tiny exploded view — 3D" })).toBeInTheDocument();
    expect(await screen.findByText(/3D view unavailable/, {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Explode|Collapse/ })).not.toBeInTheDocument();
  }, 20000);
});
