import type { Grammar, Position, Token } from "@resolver/schemas";
import { type Ast, isDetermined } from "./ast.js";

export type Diagnostic = {
  position: string;
  offset: number;
  message: string;
  legal: string[];
};

export type ParseOptions = {
  /**
   * Is `code` the *whole* code? A datasheet example is, and so is a technician reading a
   * plate they are holding: where the text stops, the code stops, so an optional position
   * with nothing printed at it is genuinely absent and its "(without code)" token settles it.
   *
   * A photograph clipped at the frame edge, a tail under paint or a half-remembered code is
   * not. There the text stopping says nothing about the unit, so every position past the end
   * stays a hole — which the resolver already knows how to turn into a question.
   *
   * Defaults to `true`: a caller that cannot vouch for the tail has to say so.
   */
  complete?: boolean;
};

export type ParseResult = {
  ast: Ast;
  diagnostics: Diagnostic[];
  normalized: string;
  /**
   * The tail of the input no position accounted for, or `""`. A code carrying something the
   * grammar has no box for — an A10VSO special-version suffix, `-SO405` — is not a catalogue
   * unit, and a packet built from the boxes alone would describe a different pump.
   */
  unaccounted: string;
};

export function normalize(grammar: Grammar, code: string): string {
  // Datasheets print typographic dashes ("–") where nameplates and typists use "-".
  let s = code.trim().replace(/[\u2010-\u2015\u2212]/g, "-");
  if (grammar.normalize.uppercase) s = s.toUpperCase();
  if (grammar.normalize.collapseWhitespace) s = s.replace(/\s+/g, " ");
  return s;
}

const isAlnum = (ch: string): boolean => ch >= "0" && ch <= "9" ? true : ch >= "A" && ch <= "Z" ? true : ch >= "a" && ch <= "z";

/**
 * How much of `s` at `i` the token value spans, or -1 for no match.
 *
 * Strictly, that is `startsWith`. Under `normalize.punctuationOptional` it is the same
 * comparison with the plate's typography discounted: whitespace in the input may be skipped
 * anywhere inside the token, and one of the token's own non-alphanumeric characters may go
 * unstamped. `104-1044` then matches the `104 1044` a Char-Lynn plate stamps, and `N00` the
 * `N 00` a Brueninghaus one does. The alphanumerics still have to match exactly and in order,
 * so this widens how a code may be *written*, never what the grammar accepts as content.
 */
function spanOf(s: string, i: number, value: string, loose: boolean): number {
  if (!loose) return s.startsWith(value, i) ? value.length : -1;
  let k = i;
  for (const ch of value) {
    while (s[k] === " ") k++;
    if (s[k] === ch) {
      k++;
      continue;
    }
    // A separator the catalogue prints and the plate did not stamp — usually because a space
    // stood in for it, which the skip above has already consumed.
    if (!isAlnum(ch)) continue;
    return -1;
  }
  return k - i;
}

/**
 * Longest match by default. An optional position may carry one empty-valued token — the
 * "(without code)" row of a type-code table — which matches anywhere and therefore wins only
 * when no printed token does: absence is then a determined value, not a hole.
 *
 * Longest is by the token's own value, not by how much input it spanned: the spelling on the
 * plate decides where the parser resumes, never which token it decided this position holds.
 */
function matchToken(p: Position, s: string, i: number, loose: boolean): { token: Token; span: number } | null {
  const cands = p.tokens.map((t) => ({ token: t, span: spanOf(s, i, t.value, loose) })).filter((c) => c.span >= 0);
  if (cands.length === 0) return null;
  const printed = cands.filter((c) => c.token.value !== "");
  if (printed.length === 0) return cands[0]!;
  if (p.matching === "exact") return printed[0]!;
  return printed.reduce((a, b) => (b.token.value.length > a.token.value.length ? b : a));
}

/**
 * Parse position by position. On failure at a required position, emit a hole
 * with the full domain, record a diagnostic, and resync at the next separator
 * so later positions can still be recovered. Partial input yields holes, not errors.
 */
export function parse(grammar: Grammar, code: string, opts: ParseOptions = {}): ParseResult {
  const complete = opts.complete !== false;
  const s = normalize(grammar, code);
  const ast: Ast = {};
  const diagnostics: Diagnostic[] = [];
  let i = 0;
  // Set once the input ran out: from there on an empty "absent" token and a code that
  // simply stopped are the same string, so absence can no longer settle a position.
  // On a complete code that only happens after a *required* position went missing —
  // the code cannot have ended before its mandatory boxes. On an incomplete one the end
  // of the text is itself the truncation, whatever kind of position it lands on.
  let truncated = false;
  let toldTruncated = false;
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

    if (!complete && j >= s.length) truncated = true;

    const m = matchToken(p, s, j, grammar.normalize.punctuationOptional);
    if (m && !(m.token.value === "" && truncated)) {
      ast[p.id] = { token: m.token };
      i = j + m.span;
      continue;
    }
    ast[p.id] = { hole: true, domain: [...p.tokens] };
    if (p.optional) {
      // Say once why the tail is open, so the strip can distinguish "the plate prints
      // nothing here" from "nobody has read this far yet".
      if (truncated && !toldTruncated) {
        toldTruncated = true;
        diagnostics.push({
          position: p.id,
          offset: j,
          message: `the code was not read to its end — ${p.label} and every position after it stay open`,
          legal: p.tokens.map((t) => t.value),
        });
      }
      continue;
    }
    if (j >= s.length) {
      truncated = true;
      toldTruncated = true;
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
      const chunk = /^[A-Z0-9]+/.exec(s.slice(j));
      i = j + (chunk ? chunk[0].length : 1);
    }
  }
  const unaccounted = i < s.length ? s.slice(i).trim() : "";
  if (unaccounted) {
    diagnostics.push({ position: "$end", offset: i, message: `trailing text "${s.slice(i)}"`, legal: [] });
  }
  return { ast, diagnostics, normalized: s, unaccounted };
}

/**
 * Inverse of parse. Fails on a hole at any required position, and at any optional position
 * that carries an absence-as-value token.
 *
 * The second clause is the print-side of `complete`. Where "(without code)" is a token,
 * absence is a *value*, so a hole means "we do not know which value" — and printing nothing
 * silently picks the absent one, yielding a determined code for a unit we have not read.
 * Where there is no such token, an omitted optional box is exactly what a hole means, so
 * printing nothing reproduces it and `parse ∘ print` still round-trips.
 */
export function print(grammar: Grammar, ast: Ast): { code: string } | { error: "holes"; holes: string[] } {
  const needed = (p: Position): boolean => !p.optional || p.tokens.some((t) => t.value === "");
  const missing = grammar.positions.filter((p) => needed(p) && !isDetermined(ast[p.id])).map((p) => p.id);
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
