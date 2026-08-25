import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShieldAlert } from "lucide-react";
import { Badge } from "./Badge";

const meta = {
  title: "Primitives/Badge",
  component: Badge,
  args: { children: "validated", variant: "validated" },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>default</Badge>
      <Badge variant="secondary">secondary</Badge>
      <Badge variant="outline">outline</Badge>
      <Badge variant="destructive">destructive</Badge>
      <Badge variant="validated">validated</Badge>
      <Badge variant="draft">draft</Badge>
      <Badge variant="placeholder">placeholder</Badge>
      <Badge variant="hole">partial</Badge>
      <Badge variant="safety">
        <ShieldAlert /> safety-critical
      </Badge>
    </div>
  ),
};
