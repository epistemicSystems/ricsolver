import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { CodeInput } from "./CodeInput";

const meta = {
  title: "Resolver/CodeInput",
  component: CodeInput,
  args: { value: "", onChange: fn(), onSubmit: fn(), examples: ["FX 10 A/10R-N", "FX 20 C1/10L-VM", "FX 45 B/10R-NS"] },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof CodeInput>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled(props: React.ComponentProps<typeof CodeInput>) {
  const [value, setValue] = React.useState(props.value);
  return <CodeInput {...props} value={value} onChange={setValue} />;
}

export const Empty: Story = { render: (args) => <Controlled {...args} /> };

export const Filled: Story = { args: { value: "FX 20 C1/10L-VM" }, render: (args) => <Controlled {...args} /> };

export const NoExamples: Story = { args: { examples: [] }, render: (args) => <Controlled {...args} /> };
