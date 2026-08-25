import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FamilyBundle, checkBundle } from "@resolver/schemas";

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

export function loadAllFamilies(root: string): FamilyBundle[] {
  return readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => loadFamily(join(root, d.name)));
}
