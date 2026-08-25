import type { Meta, StoryObj } from "@storybook/react-vite";
import { SpecList } from "./SpecList";
import { spec } from "../stories/fixtures";

const meta = {
  title: "Resolver/SpecList",
  component: SpecList,
  args: { rows: spec },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof SpecList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoColumns: Story = {};

export const OneColumn: Story = { args: { columns: 1 } };
