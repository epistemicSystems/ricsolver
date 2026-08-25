import type { Meta, StoryObj } from "@storybook/react-vite";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "./Table";

const meta = {
  title: "Primitives/Table",
  component: Table,
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

const rows = [
  ["1", "FX-HSG-20", "Housing, size 20", "1"],
  ["7", "FX-SEAL-V", "Shaft seal, FKM", "1"],
  ["12", "FX-VP-L", "Valve plate, CCW", "1"],
  ["20", "FX-BRG", "Bearing", "2"],
];

export const Default: Story = {
  render: () => (
    <Table className="max-w-xl">
      <TableCaption>Applicable lines for FX 20 C1/10L-VM.</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="w-14">Item</TableHead>
          <TableHead>Part no.</TableHead>
          <TableHead>Description</TableHead>
          <TableHead className="text-right">Qty</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(([item, part, desc, qty], i) => (
          <TableRow key={part} data-state={i === 2 ? "selected" : undefined}>
            <TableCell className="font-mono text-muted-foreground">{item}</TableCell>
            <TableCell className="font-mono font-semibold">{part}</TableCell>
            <TableCell>{desc}</TableCell>
            <TableCell className="text-right font-mono">{qty}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};
