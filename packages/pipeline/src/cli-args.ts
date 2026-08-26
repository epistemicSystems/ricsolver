/**
 * Shared argument parsing for the extraction CLIs. `--doc <sourceId>=<path>[#pages][|role]`
 * repeats once per source document; sourceId becomes the provenance sourceId verbatim.
 */
import { copyFileSync, existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { ModelTransport, SourceDocument } from "./model";
import { anthropicTransport, claudeCliTransport } from "./transports";

export interface CommonArgs {
  familyId: string;
  documents: SourceDocument[];
  hints?: string;
  transport: "api" | "cli";
  model?: string;
  maxAttempts: number;
  /** The documents print no complete code: an empty examples[] is not a cross-check failure. */
  allowNoExamples: boolean;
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
  let allowNoExamples = false;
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
    } else if (arg === "--allow-no-examples") {
      allowNoExamples = true;
    } else if (arg === "--max-attempts") {
      maxAttempts = Number(next());
      if (!Number.isInteger(maxAttempts) || maxAttempts < 1) return fail("--max-attempts must be a positive integer");
    } else {
      return fail(`unknown argument "${arg}"`);
    }
  }
  if (documents.length === 0) return fail("at least one --doc is required");
  return { familyId, documents, transport, maxAttempts, allowNoExamples, ...(hints !== undefined ? { hints } : {}), ...(model !== undefined ? { model } : {}) };
}

/**
 * Copy the source documents into an empty staging directory. The cli transport runs the
 * nested session there with reads path-scoped to it, so it can see the documents and
 * nothing else — in particular not the committed data that pipeline:diff will compare
 * the draft against. Without this, an extraction run inside the repo can (and did)
 * simply read the answer.
 */
export function stageDocuments(documents: SourceDocument[]): { dir: string; documents: SourceDocument[] } {
  const dir = mkdtempSync(join(tmpdir(), "resolver-extract-"));
  const staged = documents.map((d, i) => {
    const name = `${String(i).padStart(2, "0")}-${basename(d.path)}`;
    copyFileSync(d.path, join(dir, name));
    return { ...d, path: join(dir, name) };
  });
  return { dir, documents: staged };
}

/** The transport plus the document paths the task must be built with (staged for cli). */
export function prepareRun(args: CommonArgs): { transport: ModelTransport; documents: SourceDocument[] } {
  if (args.transport === "cli") {
    const staged = stageDocuments(args.documents);
    return {
      transport: claudeCliTransport({ cwd: staged.dir, ...(args.model ? { model: args.model } : {}) }),
      documents: staged.documents,
    };
  }
  return { transport: args.model ? anthropicTransport(args.model) : anthropicTransport(), documents: args.documents };
}
