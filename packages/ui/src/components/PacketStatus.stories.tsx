import type { Meta, StoryObj } from "@storybook/react-vite";
import { PacketStatus } from "./PacketStatus";

const meta = {
  title: "Resolver/PacketStatus",
  component: PacketStatus,
  args: { status: "resolved", revision: "fixture-tiny v1" },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof PacketStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Resolved: Story = {};

export const Partial: Story = { args: { status: "partial", candidateCount: 6, requiredOpen: ["Rotation", "Seals"] } };

export const Violation: Story = { args: { status: "partial", violations: ["c1-needs-size"] } };

/** A code carrying a suffix the grammar has no box for: an A10VSO special-version number. */
export const Unaccounted: Story = { args: { status: "partial", unaccounted: ["-SO405"] } };
