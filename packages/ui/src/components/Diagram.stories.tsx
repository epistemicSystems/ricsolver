import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Diagram } from "./Diagram";
import { buildDiagramSvg } from "../lib/diagram-svg";
import { diagramModel, diagramSvg } from "../stories/fixtures";

const meta = {
  title: "Resolver/Diagram",
  component: Diagram,
  args: { svg: diagramSvg, activeItems: ["1", "7", "12", "20"], onItemClick: fn(), height: 360 },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
} satisfies Meta<typeof Diagram>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Resolved: every callout applicable, item 12 selected. */
export const Resolved: Story = { args: { selectedItem: "12" } };

/** Resolving: rotation unknown, so the valve plate callout is undetermined; zoomed to the shaft for the observation. */
export const ZoomedToAnchor: Story = { args: { activeItems: ["1", "7", "20"], undeterminedItems: ["12"], anchor: "anchor-shaft" } };

export const MarkFailed: Story = { args: { failedItems: ["7", "20"] } };

export const NoDiagram: Story = { args: { svg: null } };

/** Treatment 1b: the same assembly rendered from diagram data by buildDiagramSvg, projected isometrically along the shaft axis. */
export const Isometric: Story = { args: { svg: buildDiagramSvg(diagramModel, { stamp: "FX" }), selectedItem: "12", height: 420 } };

/** Treatment 1a: the flat side elevation with halftone fills, like a printed spare-parts sheet. */
export const Flat: Story = { args: { svg: buildDiagramSvg(diagramModel, { mode: "flat", stamp: "FX" }), selectedItem: "12", height: 420 } };
