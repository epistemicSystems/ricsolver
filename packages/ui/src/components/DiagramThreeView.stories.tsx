import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { DiagramThreeView } from "./DiagramThreeView";
import { diagramModel } from "../stories/fixtures";

const meta = {
  title: "Resolver/DiagramThreeView",
  component: DiagramThreeView,
  args: { diagram: diagramModel, height: 496, onExplodedChange: fn() },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
} satisfies Meta<typeof DiagramThreeView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Item 12 selected: the valve plate wears the accent, the label follows it, the turntable runs until you drag. */
export const Selected: Story = { args: { exploded: true, highlightItems: ["12"], label: "12 · valve plate — selected", autoRotate: true } };

/** A discriminator in flight: the camera eases to the shaft anchor and zooms in on the rotation arc. */
export const InQuestion: Story = { args: { exploded: true, highlightItems: ["12"], label: "Rotation — in question", anchor: "shaft" } };

/** Collapsed to the assembled positions. */
export const Assembled: Story = { args: { exploded: false } };
