import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReplacementCode } from "./ReplacementCode";

const meta = {
  title: "Resolver/ReplacementCode",
  component: ReplacementCode,
  args: { code: "FX 20 C1/10L-VM" },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof ReplacementCode>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Printable: Story = {};

/** A repair-resolved packet can still be unprintable when a position the code needs stays open. */
export const NotPrintable: Story = { args: { code: null, holes: ["Control"] } };
