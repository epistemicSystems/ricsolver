import { loadFamily, resolve, codeEvidence } from "@resolver/core";
import { isDetermined } from "./ast.js";
import { parse } from "./parse.js";

const [familyId, ...rest] = process.argv.slice(2);
if (!familyId || rest.length === 0) { console.error("usage: pnpm decode <familyId> \"<code>\""); process.exit(1); }
const b = loadFamily(`data/families/${familyId}`);
const code = rest.join(" ");
const { diagnostics, normalized } = parse(b.grammar, code);
const pkt = resolve(b, [codeEvidence("e1", code)]);

console.log(`\n${b.family.displayName}\n  input:  ${code}\n  norm:   ${normalized}\n  status: ${pkt.status}  candidates=${pkt.candidateCount}\n`);
for (const s of pkt.spec) {
  const slot = pkt.ast[s.id];
  const dom = slot && !isDetermined(slot) ? `  ∈ {${slot.domain.map((t) => t.value).join(", ")}}` : "";
  console.log(`  ${s.label.padEnd(18)} ${(s.value === "" ? "—" : (s.value ?? "?")).padEnd(6)} ${s.meaning ?? "(hole)"}${dom}`);
}
for (const d of diagnostics) console.log(`  ! ${d.position}@${d.offset}: ${d.message}${d.legal.length ? ` (legal: ${d.legal.join(", ")})` : ""}`);
if (pkt.violations.length) console.log(`  ! constraint violations: ${pkt.violations.join(", ")}`);
if (pkt.selection.bom.length) { console.log("\n  BOM"); for (const l of pkt.selection.bom) console.log(`   ${l.itemNo.padEnd(4)} ${l.partNo.padEnd(14)} x${l.qty}  ${l.desc}  [${l.provenance.status}]`); }
if (pkt.selection.kits.length) { console.log("  Kits"); for (const k of pkt.selection.kits) console.log(`   ${k.partNo.padEnd(14)} ${k.name}`); }
if (pkt.selection.undetermined.bom.length) console.log(`  undetermined BOM lines: ${pkt.selection.undetermined.bom.map((l) => l.partNo).join(", ")}`);
if (pkt.next) console.log(`\n  next: ${pkt.next.question}\n        ${pkt.next.howTo}`);
if (pkt.replacementCode) console.log(`\n  replacement code: ${pkt.replacementCode}`);
console.log();
