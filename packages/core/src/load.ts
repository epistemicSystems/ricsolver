import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Diagram, FamilyBundle, checkBundle, checkDiagram } from "@resolver/schemas";

const read = (dir: string, f: string, fallback: unknown = []) =>
  existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), "utf8")) : fallback;

/** Load and validate one family directory. Throws with every error if invalid. */
export function loadFamily(dir: string): FamilyBundle {
  const raw = {
    family: read(dir, "family.json", null),
    grammar: read(dir, "grammar.json", null),
    bom: read(dir, "bom.json"),
    kits: read(dir, "kits.json"),
    procedures: read(dir, "procedures.json"),
    discriminators: read(dir, "discriminators.json"),
  };
  const parsed = FamilyBundle.safeParse(raw);
  if (!parsed.success) throw new Error(`${dir}: schema errors\n` + parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n"));
  const errors = checkBundle(parsed.data);
  if (errors.length) throw new Error(`${dir}: bundle errors\n` + errors.map((e) => `  ${e}`).join("\n"));
  return parsed.data;
}

/** Load and validate a family's diagram.json against its bundle; null when the family has none yet. */
export function loadDiagram(dir: string, bundle: FamilyBundle): Diagram | null {
  const raw = read(dir, "diagram.json", null);
  if (raw === null) return null;
  const parsed = Diagram.safeParse(raw);
  if (!parsed.success) throw new Error(`${dir}/diagram.json: schema errors\n` + parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n"));
  const errors = checkDiagram(bundle, parsed.data);
  if (errors.length) throw new Error(`${dir}/diagram.json: errors\n` + errors.map((e) => `  ${e}`).join("\n"));
  return parsed.data;
}

export function loadAllFamilies(root: string): FamilyBundle[] {
  return readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => loadFamily(join(root, d.name)));
}
