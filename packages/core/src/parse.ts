import type { Grammar, Position, Token } from "@resolver/schemas";
import { type Ast, isDetermined } from "./ast.js";

export type Diagnostic = {
  position: string;
  offset: number;
  message: string;
  legal: string[];
};

export function normalize(grammar: Grammar, code: string): string {
  // Datasheets print typographic dashes ("–") where nameplates and typists use "-".
  let s = code.trim().replace(/[\u2010-\u2015\u2212]/g, "-");
  if (grammar.normalize.uppercase) s = s.toUpperCase();
  if (grammar.normalize.collapseWhitespace) s = s.replace(/\s+/g, " ");
  return s;
}

/**
 * Longest match by default. An optional position may carry one empty-valued token — the
 * "(without code)" row of a type-code table — which matches anywhere and therefore wins only
 * when no printed token does: absence is then a determined value, not a hole.
 */
function matchToken(p: Position, s: string, i: number): Token | null {
  const cands = p.tokens.filter((t) => s.startsWith(t.value, i));
  if (cands.length === 0) return null;
  const printed = cands.filter((t) => t.value !== "");
  if (printed.length === 0) return cands[0]!;
  if (p.matching === "exact") return printed[0]!;
  return printed.reduce((a, b) => (b.value.length > a.value.length ? b : a));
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
  // Set once a required position ran off the end of the input: from there on an empty
  // "absent" token is indistinguishable from truncation and must stay a hole.
  let truncated = false;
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
    if (tok && !(tok.value === "" && truncated)) {
      ast[p.id] = { token: tok };
      i = j + tok.value.length;
      continue;
    }
    ast[p.id] = { hole: true, domain: [...p.tokens] };
    if (p.optional) continue;
    if (j >= s.length) {
      truncated = true;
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
  // A separator printed before a run of optional boxes belongs to the first one that prints
  // (Rexroth WE: "…6X/EG24…" when spring return has no code, "…K4/V", "…K4/62"). An absent
  // token prints nothing, but its separator carries forward to the next printed token that
  // has no separator of its own; a token with its own separator, or the end, drops it.
  let pending = "";
  for (const p of grammar.positions) {
    const s = ast[p.id];
    if (!isDetermined(s)) continue;
    if (s.token.value === "") {
      pending = pending || p.separatorBefore;
      continue;
    }
    out += (p.separatorBefore || pending) + s.token.value;
    pending = "";
  }
  return { code: out };
}
