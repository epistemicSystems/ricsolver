import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { buildDiagramSvg } from "./diagram-svg";
import { Diagram } from "../components/Diagram";
import { diagramModel } from "../stories/fixtures";

const parse = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml");

describe("buildDiagramSvg", () => {
  it("keeps the Diagram contract: callouts by itemNo, anchors by name", () => {
    const doc = parse(buildDiagramSvg(diagramModel));
    const items = [...doc.querySelectorAll("[data-item]")].map((el) => el.getAttribute("data-item"));
    expect(new Set(items)).toEqual(new Set(["1", "7", "12", "20"]));
    expect(doc.querySelector("#item-20")?.querySelectorAll(".rs-leader")).toHaveLength(2); // both bearings share the callout
    expect(doc.querySelector("#anchor-shaft.rs-anchor .rs-rotation")).not.toBeNull();
    expect(doc.querySelector("#anchor-seal.rs-anchor .rs-seal")).not.toBeNull();
    expect(doc.querySelectorAll(".rs-port")).toHaveLength(2);
  });

  it("projects the flat and isometric treatments from one geometry", () => {
    const iso = buildDiagramSvg(diagramModel, { stamp: "FX" });
    const flat = buildDiagramSvg(diagramModel, { mode: "flat", stamp: "FX" });
    expect(iso).toContain("rotate(30)");
    expect(flat).toContain("rotate(0)");
    expect(iso).toContain('class="rs-stamp">FX<');
    expect(flat).toContain('class="rs-stamp">FX<');
    expect(iso).not.toEqual(flat);
  });

  it("namespaces its defs and can drop motion", () => {
    const svg = buildDiagramSvg(diagramModel, { idPrefix: "a", animate: false });
    expect(svg).toContain("url(#a-d1)");
    expect(svg).not.toContain("#fx-");
    expect(svg).not.toContain("rs-anim");
    expect(svg).not.toContain("<animate");
    expect(buildDiagramSvg(diagramModel)).toContain("<animateMotion");
  });

  it("drives callout state through the Diagram component", () => {
    const { container } = render(
      <Diagram svg={buildDiagramSvg(diagramModel)} activeItems={["1", "7"]} undeterminedItems={["12"]} failedItems={["20"]} selectedItem="7" />,
    );
    const state = (item: string) => container.querySelector(`[data-item="${item}"]`)?.getAttribute("data-state");
    expect(state("1")).toBe("applicable");
    expect(state("12")).toBe("undetermined");
    expect(state("20")).toBe("failed");
    expect(container.querySelector('[data-item="7"]')).toHaveAttribute("data-selected", "true");
  });
});
