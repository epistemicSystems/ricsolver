import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs";

const meta = {
  title: "Primitives/Tabs",
  component: Tabs,
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="bom" className="max-w-md">
      <TabsList>
        <TabsTrigger value="bom">BOM</TabsTrigger>
        <TabsTrigger value="kits">Kits</TabsTrigger>
        <TabsTrigger value="procedures">Procedures</TabsTrigger>
      </TabsList>
      <TabsContent value="bom" className="text-sm">
        4 applicable lines, 0 undetermined.
      </TabsContent>
      <TabsContent value="kits" className="text-sm">
        1 kit: FX-SK-V.
      </TabsContent>
      <TabsContent value="procedures" className="text-sm text-muted-foreground">
        No procedure references for this variant.
      </TabsContent>
    </Tabs>
  ),
};
