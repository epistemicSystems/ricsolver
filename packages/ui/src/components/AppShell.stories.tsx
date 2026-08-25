import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppShell } from "./AppShell";
import { Button } from "./Button";
import { CandidateCounter } from "./CandidateCounter";
import { DecodeStrip } from "./DecodeStrip";
import { segmentsPartial } from "../stories/fixtures";

const meta = {
  title: "Resolver/AppShell",
  component: AppShell,
  args: {
    title: "Fixture FX /10",
    subtitle: "Resolving",
    nav: "← New session",
    fullHeight: false,
    actions: <Button variant="outline">Accept partial packet</Button>,
    children: (
      <div className="grid gap-4">
        <DecodeStrip segments={segmentsPartial} />
        <CandidateCounter count={6} status="partial" requiredOpen={["Rotation"]} />
      </div>
    ),
  },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Resolving: Story = {};

export const Entry: Story = {
  args: {
    title: "Resolver",
    subtitle: "model code in, verified repair packet out",
    nav: undefined,
    actions: undefined,
    children: <p className="text-sm text-muted-foreground">Type a code, paste one, or start from a family chip.</p>,
  },
};
