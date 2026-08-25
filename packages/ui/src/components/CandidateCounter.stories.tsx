import type { Meta, StoryObj } from "@storybook/react-vite";
import { CandidateCounter } from "./CandidateCounter";

const meta = {
  title: "Resolver/CandidateCounter",
  component: CandidateCounter,
  args: { count: 6, status: "partial", requiredOpen: ["Rotation", "Seals"] },
} satisfies Meta<typeof CandidateCounter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Partial: Story = {};

export const Resolved: Story = { args: { count: 1, status: "resolved", requiredOpen: [] } };

/** Repair-resolved with holes left: control and ports don't matter to this repair (TDD §4.3). */
export const ResolvedWithOpenPositions: Story = { args: { count: 6, status: "resolved", requiredOpen: [] } };

export const Open: Story = { args: { count: 72, status: "partial", requiredOpen: ["Rotation", "Size (cc)", "Seals"] } };
