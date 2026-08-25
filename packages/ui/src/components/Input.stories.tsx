import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "./Input";
import { Label } from "./Label";

const meta = {
  title: "Primitives/Input",
  component: Input,
  args: { placeholder: "Search parts" },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: (args) => <Input {...args} className="max-w-sm" /> };

export const Mono: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="code">Model code</Label>
      <Input id="code" mono defaultValue="FX 20 C1/10L-VM" />
    </div>
  ),
};

export const Disabled: Story = { render: () => <Input disabled defaultValue="FX-HSG-20" className="max-w-sm" /> };
