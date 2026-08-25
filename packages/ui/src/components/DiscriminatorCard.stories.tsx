import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { DiscriminatorCard } from "./DiscriminatorCard";

const meta = {
  title: "Resolver/DiscriminatorCard",
  component: DiscriminatorCard,
  args: {
    question: "Which way does the shaft turn viewed from the shaft end?",
    howTo: "Look at the rotation arrow cast into the housing near the shaft, or turn by hand while watching the port block.",
    answers: ["Clockwise", "Counter-clockwise"],
    targets: ["Rotation"],
    safetyCritical: true,
    onAnswer: fn(),
    onLocate: fn(),
  },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof DiscriminatorCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SafetyCritical: Story = {};

export const Ordinary: Story = {
  args: {
    question: "What size is stamped on the cylinder block?",
    howTo: "Read the number stamped on the rotating group.",
    answers: ["10", "20", "45"],
    targets: ["Size (cc)"],
    safetyCritical: false,
    onLocate: undefined,
  },
};
