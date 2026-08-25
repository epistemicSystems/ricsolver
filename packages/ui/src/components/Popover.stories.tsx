import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";

const meta = {
  title: "Primitives/Popover",
  component: Popover,
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

const options = [
  ["A", "Pressure control"],
  ["B", "Flow control"],
  ["C1", "Load sensing, variant 1"],
] as const;

export const Default: Story = {
  render: () => (
    <div className="p-8">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline">Choose control</Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto min-w-[11rem] p-1">
          <p className="px-2 py-1 text-xs text-muted-foreground">Control</p>
          {options.map(([v, m]) => (
            <button key={v} type="button" className="flex w-full items-baseline gap-3 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent">
              <span className="min-w-[2rem] font-mono font-semibold">{v}</span>
              <span className="text-muted-foreground">{m}</span>
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  ),
};

export const Open: Story = {
  render: () => (
    <div className="h-56 p-8">
      <Popover open>
        <PopoverTrigger asChild>
          <Button variant="outline">Choose control</Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto min-w-[11rem] p-1">
          <p className="px-2 py-1 text-xs text-muted-foreground">Control</p>
          {options.map(([v, m]) => (
            <button key={v} type="button" className="flex w-full items-baseline gap-3 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent">
              <span className="min-w-[2rem] font-mono font-semibold">{v}</span>
              <span className="text-muted-foreground">{m}</span>
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  ),
};
