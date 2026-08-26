import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { NameplateCapture } from "./NameplateCapture";

const meta = {
  title: "Resolver/NameplateCapture",
  component: NameplateCapture,
  args: { phase: "idle", onCapture: fn(), onTextChange: fn(), onUse: fn(), onRetake: fn() },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
} satisfies Meta<typeof NameplateCapture>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Before the shutter: the viewfinder and one 56px control. */
export const Idle: Story = {};

/** After the shutter: the OCR read, editable, with its confidence. Unreadable characters stay as `?`. */
export const Confirm: Story = { args: { phase: "confirm", text: "FX 45 ?/10-N", confidence: 0.82 } };

/** The photo is with the model. One control: cancel back to the viewfinder. */
export const Reading: Story = { args: { phase: "reading" } };

/** The read came back with the plate's other lines; they are context, never evidence. */
export const ConfirmWithPlateLines: Story = {
  args: { phase: "confirm", text: "FX 45 C1/10-N", confidence: 0.91, otherLines: ["S/N 4471-2", "MFD 2019-04"] },
};

/** The proxy is unreachable or refused. The bench never depended on it. */
export const FailedRead: Story = { args: { error: "The nameplate could not be read." } };

/** The app replaces the placeholder with a live `<video>` or the captured frame. */
export const LiveViewfinder: Story = {
  args: {
    viewfinder: <div className="flex h-[300px] w-full items-center justify-center bg-muted font-mono text-xs text-muted-foreground">camera stream mounts here</div>,
  },
};

/**
 * The photograph clipped the code — the plate ran off the frame, or paint covers the tail. The box
 * comes up unchecked, and everything after the last character read stays a hole for the resolver
 * to ask about rather than settling on "(without code)".
 */
export const ClippedCode: Story = {
  args: { phase: "confirm", text: "4WE 6 E6X/EG24N9K4", confidence: 0.64, complete: false, onCompleteChange: fn() },
};
