import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AskTheManual } from "./AskTheManual";

const meta = {
  title: "Resolver/AskTheManual",
  component: AskTheManual,
  args: { phase: "idle", sectionCount: 8, onQuestionChange: fn(), onAsk: fn(), onClear: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof AskTheManual>;

export default meta;
type Story = StoryObj<typeof meta>;

const CITATION = {
  sectionId: "vq-reverse-rotation",
  title: "Reversing a cartridge kit's rotation",
  sourceId: "AX438768117869en-000101",
  locator: "p. 2, note: remove the two 413834 screws, reverse the support plates, torque to 50 lb·in",
};

/** On a resolved packet only. One field, and the count of sections the question is put to. */
export const Idle: Story = {};

/** The question is with the model. */
export const Asking: Story = { args: { phase: "asking", question: "What torque do the support plate screws take?" } };

/** Answered, with the section named: the answer's authority is the locator, not the model. */
export const Answered: Story = {
  args: {
    phase: "answered",
    question: "What torque do the support plate screws take?",
    answer: "The rotation note gives 50 lb·in for the two support plate screws, tightened after the plates are aligned with the pump cover.",
    covered: true,
    citations: [{ ...CITATION, note: "the torque is printed in the note itself" }],
  },
};

/** The honest answer when the index does not reach: shown as its own state, not as a hedge. */
export const NotCovered: Story = {
  args: {
    phase: "answered",
    question: "What is the shaft seal running clearance?",
    answer: "The sections this bench indexes cover the cartridge stack and its rotation; none of them gives a shaft seal clearance. The service manual's seal section is the place to look.",
    covered: false,
    citations: [],
  },
};

/** The proxy is unreachable or refused. The procedures list above is still on the screen. */
export const Failed: Story = { args: { phase: "idle", question: "Torque for the cover screws?", error: "The question could not be answered." } };
