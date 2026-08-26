import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { SessionLog } from "./SessionLog";
import { sessionRows } from "../stories/fixtures";

const meta = {
  title: "Resolver/SessionLog",
  component: SessionLog,
  args: { rows: sessionRows, onOpen: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof SessionLog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ReadOnly: Story = { args: { onOpen: undefined } };

export const Empty: Story = { args: { rows: [] } };
