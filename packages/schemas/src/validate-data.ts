import { loadAllFamilies, compileFacts, factsByStatus } from "@resolver/core";
const fams = loadAllFamilies("data/families");
for (const b of fams) {
  const fs = compileFacts(b);
  console.log(`✓ ${b.family.familyId}  positions=${b.grammar.positions.length} bom=${b.bom.length} kits=${b.kits.length} facts=${fs.facts.length} placeholders=${factsByStatus(fs, "placeholder").length} drafts=${factsByStatus(fs, "draft").length}`);
}
