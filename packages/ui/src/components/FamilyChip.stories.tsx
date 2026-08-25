import type { Meta, StoryObj } from "@storybook/react-vite";
import { FamilyChip } from "./FamilyChip";

const meta = {
  title: "Resolver/FamilyChip",
  component: FamilyChip,
  args: { displayName: "Fixture FX /10", manufacturer: "Fixture", series: "FX", revision: "10", paradigm: "piecePart" },
} satisfies Meta<typeof FamilyChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Selected: Story = { args: { selected: true } };

export const Paradigms: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <FamilyChip displayName="Fixture FX /10" manufacturer="Fixture" series="FX" revision="10" paradigm="piecePart" selected />
      <FamilyChip displayName="Fixture VX /1" manufacturer="Fixture" series="VX" revision="1" paradigm="cartridgeKit" />
      <FamilyChip displayName="Fixture GX /2" manufacturer="Fixture" series="GX" revision="2" paradigm="replaceUnit" />
      <FamilyChip displayName="Fixture DX 6X" manufacturer="Fixture" series="DX" revision="6X" paradigm="valveService" />
    </div>
  ),
};
