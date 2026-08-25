import type { Meta, StoryObj } from "@storybook/react-vite";
import { Crosshair, Download, Search } from "lucide-react";
import { Button } from "./Button";

const meta = {
  title: "Primitives/Button",
  component: Button,
  args: { children: "Decode" },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button>Decode</Button>
      <Button variant="secondary">Accept partial</Button>
      <Button variant="outline">Clockwise</Button>
      <Button variant="ghost">Show me where to look</Button>
      <Button variant="destructive">Retract</Button>
      <Button variant="link">Service literature</Button>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm">Small</Button>
      <Button>Default</Button>
      <Button size="lg">Large</Button>
      <Button size="icon" aria-label="Locate">
        <Crosshair />
      </Button>
    </div>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button>
        <Search /> Decode
      </Button>
      <Button variant="outline">
        <Download /> Export packet
      </Button>
      <Button disabled>
        <Search /> Decode
      </Button>
    </div>
  ),
};
