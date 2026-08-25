import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "./Alert";

const meta = {
  title: "Primitives/Alert",
  component: Alert,
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Alert className="max-w-lg">
      <Info />
      <AlertTitle>Offline</AlertTitle>
      <AlertDescription>Resolution, packet viewing, and export keep working. Nameplate OCR needs a connection.</AlertDescription>
    </Alert>
  ),
};

export const Variants: Story = {
  render: () => (
    <div className="grid max-w-lg gap-3">
      <Alert variant="success">
        <CircleCheck />
        <AlertTitle>Repair-resolved</AlertTitle>
        <AlertDescription>Every position this repair depends on is determined.</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <TriangleAlert />
        <AlertTitle>Partial packet · 6 candidates</AlertTitle>
        <AlertDescription>Still needed: Rotation, Seals. Undetermined lines are withheld, never guessed.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Illegal combination — packet withheld</AlertTitle>
        <AlertDescription>c1-needs-size: Load sensing C1 only available on size 20 and 45.</AlertDescription>
      </Alert>
    </div>
  ),
};
