import type { Grammar, Position, Token } from "@resolver/schemas";
import { type Ast, isDetermined } from "./ast.js";

export type Diagnostic = {
  position: string;
  offset: number;
  message: string;
  legal: string[];
};

export function normalize(grammar: Grammar, code: string): string {
  let s = code.trim();
  if (grammar.normalize.uppercase) s = s.toUpperCase();
  if (grammar.normalize.collapseWhitespace) s = s.replace(/\s+/g, " ");
  return s;
}

function matchToken(p: Position, s: string, i: number): Token | null {
  const cands = p.tokens.filter((t) => s.startsWith(t.value, i));
  if (cands.length === 0) return null;
  if (p.matching === "exact") return cands[0]!;
  return cands.reduce((a, b) => (b.value.length > a.value.length ? b : a));
}

/**
 * Parse position by position. On failure at a required position, emit a hole
 * with the full domain, record a diagnostic, and resync at the next separator
 * so later positions can still be recovered. Partial input yields holes, not errors.
 */
export function parse(grammar: Grammar, code: string): { ast: Ast; diagnostics: Diagnostic[]; normalized: string } {
  const s = normalize(grammar, code);
  const ast: Ast = {};
  const diagnostics: Diagnostic[] = [];
  let i = 0;
  const positions = grammar.positions;

  for (let k = 0; k < positions.length; k++) {
    const p = positions[k]!;
    let j = i;
    // Separators are tolerant: whitespace around them is ignored, and a declared
    // non-space separator is consumed if present. Nameplates and typists both vary.
    while (s[j] === " ") j++;
    if (p.separatorBefore && p.separatorBefore !== " " && s.startsWith(p.separatorBefore, j)) {
      j += p.separatorBefore.length;
      while (s[j] === " ") j++;
    }

    const tok = matchToken(p, s, j);
    if (tok) {
      ast[p.id] = { token: tok };
      i = j + tok.value.length;
      continue;
    }
    ast[p.id] = { hole: true, domain: [...p.tokens] };
    if (p.optional) continue;
    if (j >= s.length) {
      diagnostics.push({ position: p.id, offset: j, message: `missing ${p.label}`, legal: p.tokens.map((t) => t.value) });
      continue;
    }
    diagnostics.push({ position: p.id, offset: j, message: `unrecognized ${p.label} at "${s.slice(j, j + 4)}"`, legal: p.tokens.map((t) => t.value) });
    // Resync: advance to the next position's separator if one exists ahead.
    const next = positions.slice(k + 1).find((q) => q.separatorBefore && q.separatorBefore !== " ");
    if (next) {
      const idx = s.indexOf(next.separatorBefore, j);
      i = idx >= 0 ? idx : s.length;
    } else {
      // No separator to sync on; skip one token-ish chunk.
      const m = /^[A-Z0-9]+/.exec(s.slice(j));
      i = j + (m ? m[0].length : 1);
    }
  }
  if (i < s.length && s.slice(i).trim().length > 0) {
    diagnostics.push({ position: "$end", offset: i, message: `trailing text "${s.slice(i)}"`, legal: [] });
  }
  return { ast, diagnostics, normalized: s };
}

/** Inverse of parse. Fails if any non-optional position is a hole. */
export function print(grammar: Grammar, ast: Ast): { code: string } | { error: "holes"; holes: string[] } {
  const missing = grammar.positions.filter((p) => !p.optional && !isDetermined(ast[p.id])).map((p) => p.id);
  if (missing.length) return { error: "holes", holes: missing };
  let out = "";
  for (const p of grammar.positions) {
    const s = ast[p.id];
    if (!isDetermined(s)) continue;
    out += p.separatorBefore + s.token.value;
  }
  return { code: out };
}
