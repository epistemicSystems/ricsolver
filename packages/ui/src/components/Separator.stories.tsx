import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "./Separator";

const meta = {
  title: "Primitives/Separator",
  component: Separator,
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="max-w-sm">
      <p className="text-sm">Applicable lines</p>
      <Separator className="my-3" />
      <p className="text-sm text-muted-foreground">Undetermined lines</p>
    </div>
  ),
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-6 items-center gap-3 text-sm">
      <span>FX-HSG-20</span>
      <Separator orientation="vertical" />
      <span>qty 1</span>
      <Separator orientation="vertical" />
      <span className="text-muted-foreground">validated</span>
    </div>
  ),
};
