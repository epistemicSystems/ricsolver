import type { Meta, StoryObj } from "@storybook/react-vite";
import { SectionHeading } from "./SectionHeading";

const meta = {
  title: "Primitives/SectionHeading",
  component: SectionHeading,
  args: { children: "Bill of materials" },
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
} satisfies Meta<typeof SectionHeading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A count, a status, or an action sits on the same row. */
export const WithTrailing: Story = {
  args: { children: "Decode", trailing: <span className="font-mono text-xs tabular-nums text-muted-foreground">12 variants match</span> },
};
