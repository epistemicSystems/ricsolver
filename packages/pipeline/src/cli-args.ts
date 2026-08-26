/**
 * Shared argument parsing for the extraction CLIs. `--doc <sourceId>=<path>[#pages][|role]`
 * repeats once per source document; sourceId becomes the provenance sourceId verbatim.
 */
import { existsSync, readFileSync } from "node:fs";
import type { ModelTransport, SourceDocument } from "./model";
import { anthropicTransport, claudeCliTransport } from "./transports";

export interface CommonArgs {
  familyId: string;
  documents: SourceDocument[];
  hints?: string;
  transport: "api" | "cli";
  model?: string;
  maxAttempts: number;
}

export function parseCommonArgs(argv: string[], usage: string): CommonArgs {
  const fail = (msg: string): never => {
    throw new Error(`${msg}\nusage: pnpm ${usage} [--hints <file>] [--transport api|cli] [--model <id>] [--max-attempts N]`);
  };
  const familyId = argv[0];
  if (!familyId || familyId.startsWith("--")) return fail("missing <familyId>");
  const documents: SourceDocument[] = [];
  let hints: string | undefined;
  let transport: "api" | "cli" = "api";
  let model: string | undefined;
  let maxAttempts = 3;
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = (): string => argv[++i] ?? fail(`${arg} needs a value`);
    if (arg === "--doc") {
      const spec = next();
      const eq = spec.indexOf("=");
      if (eq < 1) return fail(`--doc expects <sourceId>=<path>[#pages][|role], got "${spec}"`);
      const sourceId = spec.slice(0, eq);
      let rest = spec.slice(eq + 1);
      let role = "source document";
      const pipe = rest.indexOf("|");
      if (pipe >= 0) {
        role = rest.slice(pipe + 1);
        rest = rest.slice(0, pipe);
      }
      let pages: string | undefined;
      const hash = rest.indexOf("#");
      if (hash >= 0) {
        pages = rest.slice(hash + 1);
        rest = rest.slice(0, hash);
      }
      if (!existsSync(rest)) return fail(`--doc ${sourceId}: file not found: ${rest}`);
      documents.push({ sourceId, path: rest, role, ...(pages ? { pages } : {}) });
    } else if (arg === "--hints") {
      hints = readFileSync(next(), "utf8");
    } else if (arg === "--transport") {
      const t = next();
      if (t !== "api" && t !== "cli") return fail(`--transport must be api or cli, got "${t}"`);
      transport = t;
    } else if (arg === "--model") {
      model = next();
    } else if (arg === "--max-attempts") {
      maxAttempts = Number(next());
      if (!Number.isInteger(maxAttempts) || maxAttempts < 1) return fail("--max-attempts must be a positive integer");
    } else {
      return fail(`unknown argument "${arg}"`);
    }
  }
  if (documents.length === 0) return fail("at least one --doc is required");
  return { familyId, documents, transport, maxAttempts, ...(hints !== undefined ? { hints } : {}), ...(model !== undefined ? { model } : {}) };
}

export function pickTransport(args: CommonArgs): ModelTransport {
  if (args.transport === "cli") return claudeCliTransport(args.model ? { model: args.model } : {});
  return args.model ? anthropicTransport(args.model) : anthropicTransport();
}
