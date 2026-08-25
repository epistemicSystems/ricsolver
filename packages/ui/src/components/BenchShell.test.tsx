import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BenchShell } from "./BenchShell";

describe("BenchShell", () => {
  it("frames two labelled panes under the shell header with bench density", () => {
    const { container } = render(<BenchShell left={<p>left pane</p>} right={<p>right pane</p>} leftLabel="Diagram pane" rightLabel="Resolving" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Resolver");
    expect(screen.getByText("Fixture bench")).toBeInTheDocument();
    expect(screen.getByText("left pane").closest("[data-screen-label]")).toHaveAttribute("data-screen-label", "Diagram pane");
    expect(screen.getByText("right pane").closest("[data-screen-label]")).toHaveAttribute("data-screen-label", "Resolving");
    expect(container.querySelector(".rs-bench")).not.toBeNull();
  });

  it("splits the width as asked", () => {
    render(<BenchShell left="l" right="r" split={40} paneHeight={600} />);
    const grid = screen.getByText("l").parentElement!;
    expect(grid.style.gridTemplateColumns).toBe("minmax(0, 40fr) minmax(0, 60fr)");
    expect(grid.style.height).toBe("600px");
  });
});
