import { readdirSync } from "node:fs";
import { join } from "node:path";
import { loadFamily, loadDiagram, compileFacts, factsByStatus } from "@resolver/core";

const root = "data/families";
for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(root, d.name))) {
  const b = loadFamily(dir);
  const fs = compileFacts(b);
  const diagram = loadDiagram(dir, b);
  console.log(
    `✓ ${b.family.familyId}  positions=${b.grammar.positions.length} bom=${b.bom.length} kits=${b.kits.length} facts=${fs.facts.length} placeholders=${factsByStatus(fs, "placeholder").length} drafts=${factsByStatus(fs, "draft").length} diagram=${diagram ? `${diagram.parts.length} parts` : "none"}`,
  );
}
