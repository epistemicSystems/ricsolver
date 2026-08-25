import type { Expr, Token } from "@resolver/schemas";
import type { Ast, Slot } from "./ast.js";

/** Three-valued result: a predicate over a partial AST can be undecidable. */
export type Tri = true | false | "unknown";

export const tAnd = (xs: Tri[]): Tri =>
  xs.some((x) => x === false) ? false : xs.every((x) => x === true) ? true : "unknown";
export const tOr = (xs: Tri[]): Tri =>
  xs.some((x) => x === true) ? true : xs.every((x) => x === false) ? false : "unknown";
export const tNot = (x: Tri): Tri => (x === "unknown" ? "unknown" : !x);

/** Evaluate against a slot: a determined token, or a domain of still-possible tokens. */
function tokenTest(slot: Slot | undefined, test: (t: Token) => boolean): Tri {
  if (!slot) return "unknown";
  if ("token" in slot) return test(slot.token);
  // A hole: decidable only if every remaining candidate agrees.
  const results = slot.domain.map(test);
  if (results.length === 0) return "unknown";
  if (results.every((r) => r)) return true;
  if (results.every((r) => !r)) return false;
  return "unknown";
}

function cmp(a: unknown, op: string, b: unknown): boolean {
  switch (op) {
    case "eq": return a === b;
    case "neq": return a !== b;
    case "gt": return typeof a === "number" && typeof b === "number" && a > b;
    case "gte": return typeof a === "number" && typeof b === "number" && a >= b;
    case "lt": return typeof a === "number" && typeof b === "number" && a < b;
    case "lte": return typeof a === "number" && typeof b === "number" && a <= b;
    default: return false;
  }
}

export function evaluate(e: Expr, ast: Ast): Tri {
  if ("always" in e) return true;
  if ("eq" in e) return tokenTest(ast[e.eq[0]], (t) => t.value === e.eq[1]);
  if ("in" in e) return tokenTest(ast[e.in[0]], (t) => e.in[1].includes(t.value));
  if ("attr" in e) {
    const [pid, name, op, v] = e.attr;
    return tokenTest(ast[pid], (t) => cmp(t.attrs[name], op, v));
  }
  if ("defined" in e) {
    const slot = ast[e.defined];
    return slot && "token" in slot ? true : "unknown";
  }
  if ("and" in e) return tAnd(e.and.map((x) => evaluate(x, ast)));
  if ("or" in e) return tOr(e.or.map((x) => evaluate(x, ast)));
  if ("not" in e) return tNot(evaluate(e.not, ast));
  return "unknown";
}

/** Positions an expression depends on. Used to compute the required set. */
export function referencedPositions(e: Expr, acc = new Set<string>()): Set<string> {
  if ("eq" in e) acc.add(e.eq[0]);
  else if ("in" in e) acc.add(e.in[0]);
  else if ("attr" in e) acc.add(e.attr[0]);
  else if ("defined" in e) acc.add(e.defined);
  else if ("and" in e) e.and.forEach((x) => referencedPositions(x, acc));
  else if ("or" in e) e.or.forEach((x) => referencedPositions(x, acc));
  else if ("not" in e) referencedPositions(e.not, acc);
  return acc;
}
