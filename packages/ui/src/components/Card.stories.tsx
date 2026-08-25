import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./Card";

const meta = {
  title: "Primitives/Card",
  component: Card,
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Seal kit</CardTitle>
        <CardDescription>Everything the shaft seal replacement needs, as one orderable number.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="font-mono text-2xl font-semibold">FX-SK-V</div>
        <p className="text-sm text-muted-foreground">covers item 7</p>
      </CardContent>
      <CardFooter className="gap-2">
        <Button size="sm">Add to parts list</Button>
        <Button size="sm" variant="ghost">
          Provenance
        </Button>
      </CardFooter>
    </Card>
  ),
};

export const HeaderOnly: Story = {
  render: () => (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Procedure references</CardTitle>
        <CardDescription>No procedure references for this variant.</CardDescription>
      </CardHeader>
    </Card>
  ),
};
