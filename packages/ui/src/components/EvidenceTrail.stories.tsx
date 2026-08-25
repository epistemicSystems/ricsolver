import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { EvidenceTrail } from "./EvidenceTrail";
import { evidence } from "../stories/fixtures";

const meta = {
  title: "Resolver/EvidenceTrail",
  component: EvidenceTrail,
  args: { items: evidence, onRetract: fn() },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof EvidenceTrail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ReadOnly: Story = { args: { onRetract: undefined } };

export const Empty: Story = { args: { items: [] } };
