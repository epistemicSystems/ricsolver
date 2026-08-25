import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProcedureList } from "./ProcedureList";
import { procedures } from "../stories/fixtures";

const meta = {
  title: "Resolver/ProcedureList",
  component: ProcedureList,
  args: { procedures },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof ProcedureList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { procedures: [] } };
