import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { draft, placeholder, validated } from "../stories/fixtures";

const meta = {
  title: "Resolver/ProvenanceBadge",
  component: ProvenanceBadge,
  args: validated,
} satisfies Meta<typeof ProvenanceBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Validated: Story = {};

export const AllStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <ProvenanceBadge {...validated} />
      <ProvenanceBadge {...draft} />
      <ProvenanceBadge {...placeholder} />
    </div>
  ),
};

export const IconOnly: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <ProvenanceBadge {...validated} iconOnly />
      <ProvenanceBadge {...draft} iconOnly />
      <ProvenanceBadge {...placeholder} iconOnly />
    </div>
  ),
};
