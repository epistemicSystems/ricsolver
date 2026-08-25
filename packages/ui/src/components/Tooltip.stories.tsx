import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./Tooltip";

const meta = {
  title: "Primitives/Tooltip",
  component: Tooltip,
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="p-12">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="outline">Hover for provenance</Button>
        </TooltipTrigger>
        <TooltipContent>source fixture · synthetic · validated by fixture</TooltipContent>
      </Tooltip>
    </div>
  ),
};

export const Open: Story = {
  render: () => (
    <div className="p-12">
      <Tooltip open>
        <TooltipTrigger asChild>
          <Button variant="outline">FX-VP-L</Button>
        </TooltipTrigger>
        <TooltipContent>Valve plate, CCW · validated</TooltipContent>
      </Tooltip>
    </div>
  ),
};
