import { describe, expect, it } from "vitest";
import { buildDiagramSvg } from "@resolver/ui";
import { families } from "./data/families";

/**
 * `checkDiagram` (packages/schemas) checks a discriminator's `diagramAnchor` against the diagram
 * *model*. The bench zooms to `#anchor-<name>` in the *rendered* SVG, and the two can disagree:
 * `buildDiagramSvg` folds a part that rides on another into its parent's anchor group, so an
 * anchor on an attached part never reaches the output. Caught on vickers-vq-20, whose rotation
 * arc rides on the shaft (`docs/diagrams.md`).
 */
const withDiagram = families.filter((f) => f.diagram !== null);

it("every family with a diagram model is covered here", () => {
  expect(withDiagram.length).toBeGreaterThan(0);
});

describe.each(withDiagram.map((f) => [f.bundle.family.familyId, f] as const))("%s", (_id, family) => {
  const svg = buildDiagramSvg(family.diagram!, { mode: "isometric" });
  const anchors = new Set([...svg.matchAll(/id="(anchor-[^"]+)"/g)].map((m) => m[1]!));
  const items = new Set([...svg.matchAll(/id="item-([^"]+)"/g)].map((m) => m[1]!));

  it("renders an anchor group for every discriminator that names one", () => {
    for (const d of family.bundle.discriminators) {
      if (d.diagramAnchor) expect(anchors, `${d.id} → ${d.diagramAnchor}`).toContain(d.diagramAnchor);
    }
  });

  it("renders a callout for every BOM item the diagram carries", () => {
    for (const p of family.diagram!.parts) {
      if (p.itemNo) expect(items, `part ${p.id} → item ${p.itemNo}`).toContain(p.itemNo);
    }
  });

  it("keeps callout bubbles apart, so no tap target hides under another", () => {
    const at: { id: string; x: number; y: number }[] = [];
    for (const g of svg.matchAll(/<g id="item-([^"]+)"[^>]*>(.*?)<\/g>/gs)) {
      const c = /<circle cx="([-\d.]+)" cy="([-\d.]+)" r="28"/.exec(g[2]!);
      if (c) at.push({ id: g[1]!, x: Number(c[1]), y: Number(c[2]) });
    }
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const d = Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y);
        expect(d, `items ${at[i]!.id} and ${at[j]!.id} are ${d.toFixed(1)}px apart`).toBeGreaterThan(36);
      }
  });
});
