import type { Meta, StoryObj } from "@storybook/react-vite";
import { KitList } from "./KitList";
import { kits, kitsUndetermined } from "../stories/fixtures";

const meta = {
  title: "Resolver/KitList",
  component: KitList,
  args: { kits },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof KitList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Lead treatment for cartridge-kit families: the kit number is the answer. */
export const Lead: Story = { args: { lead: true } };

export const Undetermined: Story = { args: { kits: [], undetermined: kitsUndetermined } };
