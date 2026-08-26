import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { FreeformEvidence } from "./FreeformEvidence";

const meta = {
  title: "Resolver/FreeformEvidence",
  component: FreeformEvidence,
  args: { phase: "idle", onTextChange: fn(), onAsk: fn(), onClear: fn(), onApply: fn(), onDismiss: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof FreeformEvidence>;

export default meta;
type Story = StoryObj<typeof meta>;

const SUGGESTIONS = [
  { id: "shaft", positionLabel: "Shaft", value: "S", meaning: "Splined, SAE B", quote: "splined shaft", why: "the shaft is named outright", confidence: 0.93 },
  { id: "ports", positionLabel: "Ports", value: "R", meaning: "Rear ports", quote: "rear ports", why: "port face named", confidence: 0.81 },
];

/** Before anything is said: one field, one control. */
export const Idle: Story = {};

/** The description is with the model; the field is held while it reads. */
export const Asking: Story = { args: { phase: "asking", text: "Splined shaft, SAE B flange, rear ports" } };

/** Each phrase mapped to one box, quoted from the technician's own words, waiting for a tap. */
export const Suggested: Story = {
  args: { phase: "suggested", text: "Splined shaft, SAE B flange, rear ports. Came off a press brake.", suggestions: SUGGESTIONS, unmatched: ["Came off a press brake"] },
};

/** A weak mapping says so. Nothing is applied at any confidence: the technician still taps. */
export const Uncertain: Story = {
  args: {
    phase: "suggested",
    text: "It came off a press brake, big ports at the back",
    suggestions: [{ id: "ports", positionLabel: "Ports", value: "R", meaning: "Rear ports", quote: "big ports at the back", why: "\"at the back\" reads as the rear face, but the size is not a port option", confidence: 0.36 }],
  },
};

/** One already tapped: the chip is spent, and the evidence trail is where it lives now. */
export const Applied: Story = {
  args: { phase: "suggested", text: "Splined shaft, rear ports", suggestions: [{ ...SUGGESTIONS[0]!, applied: true }, SUGGESTIONS[1]!] },
};

/** Nothing in the description touched a box that is still open. The next question is the way in. */
export const NothingMatched: Story = { args: { phase: "suggested", text: "It whines at pressure and leaks from the front", suggestions: [], unmatched: ["whines at pressure", "leaks from the front"] } };

/** The proxy is unreachable or refused. The discriminator below never needed it. */
export const Failed: Story = { args: { phase: "idle", text: "Splined shaft", error: "The description could not be read." } };
