import type { Grammar, Token } from "@resolver/schemas";

/** A slot is either determined or a hole with its remaining domain. */
export type Slot = { token: Token } | { hole: true; domain: Token[] };
export type Ast = Record<string, Slot>;

/** The fully-holed AST: every position open to all its tokens. */
export function openAst(grammar: Grammar): Ast {
  const ast: Ast = {};
  for (const p of grammar.positions) ast[p.id] = { hole: true, domain: [...p.tokens] };
  return ast;
}

export const isDetermined = (s: Slot | undefined): s is { token: Token } => !!s && "token" in s;

export function holes(ast: Ast): string[] {
  return Object.entries(ast).filter(([, s]) => !isDetermined(s)).map(([id]) => id);
}

/** Collapse singleton domains into determined tokens. */
export function settle(ast: Ast): Ast {
  const out: Ast = {};
  for (const [id, s] of Object.entries(ast)) {
    out[id] = !isDetermined(s) && s.domain.length === 1 ? { token: s.domain[0]! } : s;
  }
  return out;
}

export function candidateCount(ast: Ast, positions?: Set<string>): number {
  let n = 1;
  for (const [id, s] of Object.entries(ast)) {
    if (positions && !positions.has(id)) continue;
    if (!isDetermined(s)) n *= s.domain.length;
  }
  return n;
}

/** Human-readable spec derived from the AST. */
export function describe(grammar: Grammar, ast: Ast): { id: string; label: string; value: string | null; meaning: string | null }[] {
  return grammar.positions.map((p) => {
    const s = ast[p.id];
    return isDetermined(s)
      ? { id: p.id, label: p.label, value: s.token.value, meaning: s.token.meaning }
      : { id: p.id, label: p.label, value: null, meaning: null };
  });
}
