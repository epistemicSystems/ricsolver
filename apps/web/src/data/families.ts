import { FamilyBundle, checkBundle } from "@resolver/schemas";

/**
 * Every family directory under data/families, bundled at build time and validated
 * the same way the Node loader does (TDD §9: data ships with the app, offline).
 */
export interface LoadedFamily {
  bundle: FamilyBundle;
  /** Inline SVG of the exploded view, or null when the family has none yet. */
  diagramSvg: string | null;
}

const jsonFiles = import.meta.glob("../../../../data/families/*/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const svgFiles = import.meta.glob("../../../../data/families/*/diagram.svg", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;

function load(): LoadedFamily[] {
  const dirs = new Map<string, Record<string, unknown>>();
  for (const [path, mod] of Object.entries(jsonFiles)) {
    const m = /\/families\/([^/]+)\/([^/]+)\.json$/.exec(path);
    if (!m) continue;
    const dir = m[1]!;
    const file = m[2]!;
    const files = dirs.get(dir) ?? {};
    files[file] = mod;
    dirs.set(dir, files);
  }
  const out: LoadedFamily[] = [];
  for (const [dir, files] of dirs) {
    const raw = {
      family: files.family ?? null,
      grammar: files.grammar ?? null,
      bom: files.bom ?? [],
      kits: files.kits ?? [],
      procedures: files.procedures ?? [],
      discriminators: files.discriminators ?? [],
    };
    const parsed = FamilyBundle.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`${dir}: schema errors\n` + parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n"));
    }
    const errors = checkBundle(parsed.data);
    if (errors.length) throw new Error(`${dir}: bundle errors\n` + errors.map((e) => `  ${e}`).join("\n"));
    const svgPath = Object.keys(svgFiles).find((p) => p.includes(`/families/${dir}/`));
    out.push({ bundle: parsed.data, diagramSvg: svgPath ? svgFiles[svgPath]! : null });
  }
  return out.sort((a, b) => a.bundle.family.displayName.localeCompare(b.bundle.family.displayName));
}

export const families: LoadedFamily[] = load();

export const findFamily = (familyId: string): LoadedFamily | undefined =>
  families.find((f) => f.bundle.family.familyId === familyId);
