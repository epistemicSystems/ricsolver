import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./Dialog";

const meta = {
  title: "Primitives/Dialog",
  component: Dialog,
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">Accept partial packet</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Accept a partial packet?</DialogTitle>
          <DialogDescription>
            Rotation is still undetermined. The packet will be marked partial and the valve plate line withheld until you answer the discriminator.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline">Keep resolving</Button>
          <Button>Accept partial</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const Open: Story = {
  render: () => (
    <div className="h-72">
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Accept a partial packet?</DialogTitle>
            <DialogDescription>
              Rotation is still undetermined. The packet will be marked partial and the valve plate line withheld until you answer the discriminator.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline">Keep resolving</Button>
            <Button>Accept partial</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  ),
};
