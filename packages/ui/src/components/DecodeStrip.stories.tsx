import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { DecodeStrip } from "./DecodeStrip";
import { segmentsFull, segmentsPartial } from "../stories/fixtures";

const meta = {
  title: "Resolver/DecodeStrip",
  component: DecodeStrip,
  args: { segments: segmentsFull, onPick: fn() },
} satisfies Meta<typeof DecodeStrip>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A fully parsed code: every position determined, meanings underneath. */
export const Full: Story = {};

/** Partial input: an unreadable control token and a missing rotation (safety-critical, required). Holes open a picker. */
export const Partial: Story = { args: { segments: segmentsPartial } };

export const ReadOnly: Story = { args: { segments: segmentsPartial, onPick: undefined } };

export const Large: Story = { args: { segments: segmentsFull, size: "lg", showLabels: false } };
