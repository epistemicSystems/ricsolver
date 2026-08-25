import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { BomTable } from "./BomTable";
import { bomRows, bomUndetermined } from "../stories/fixtures";

const meta = {
  title: "Resolver/BomTable",
  component: BomTable,
  args: { rows: bomRows, onRowClick: fn(), onToggleFailed: fn() },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
} satisfies Meta<typeof BomTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Resolved: Story = { args: { selectedItem: "12" } };

/** Rotation still unknown: both valve plates are shown as undetermined and neither is emitted. */
export const WithUndetermined: Story = {
  args: { rows: bomRows.filter((r) => r.itemNo !== "12"), undetermined: bomUndetermined },
};

export const MarkFailed: Story = { args: { markFailedMode: true, failedItems: ["7", "20"] } };

export const Empty: Story = { args: { rows: [] } };
