import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "./Input";
import { Label } from "./Label";

const meta = {
  title: "Primitives/Label",
  component: Label,
  args: { children: "Validated by" },
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithField: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="validated-by">Validated by</Label>
      <Input id="validated-by" placeholder="Initials" />
    </div>
  ),
};
