import type { BomLine, Discriminator, Evidence, Expr, FamilyBundle, Grammar, Kit, Procedure, Token } from "@resolver/schemas";
import { type Ast, candidateCount, describe, holes, isDetermined, openAst, settle } from "./ast.js";
import { evaluate, referencedPositions } from "./expr.js";
import { parse, print } from "./parse.js";

/** Apply the append-only log: an entry with `retracts` removes an earlier entry. */
export function effectiveEvidence(log: Evidence[]): Evidence[] {
  const retracted = new Set(log.filter((e) => e.retracts).map((e) => e.retracts!));
  return log.filter((e) => !e.retracts && !retracted.has(e.id));
}

/** Filter a hole's domain to the tokens under which `expr` could still hold. */
function constrainByExpr(ast: Ast, expr: Expr): Ast {
  const out: Ast = { ...ast };
  for (const pid of referencedPositions(expr)) {
    const slot = out[pid];
    if (!slot || isDetermined(slot)) continue;
    const keep = slot.domain.filter((t: Token) => evaluate(expr, { ...out, [pid]: { token: t } }) !== false);
    out[pid] = { hole: true, domain: keep };
  }
  return out;
}

/**
 * Narrow from the fully-open AST using evidence, then propagate grammar
 * constraints to a fixed point. Finite domains, few variables: exhaustive is fine.
 */
export function narrow(grammar: Grammar, evidence: Evidence[]): { ast: Ast; violations: string[]; unaccounted: string[] } {
  let ast = openAst(grammar);
  const violations: string[] = [];
  const unaccounted: string[] = [];

  for (const ev of evidence) {
    if (ev.kind === "codeText" && typeof ev.raw === "string") {
      // `complete` travels with the text (see `Evidence.complete`): a code nobody can vouch
      // for the end of settles nothing past where the reading stopped.
      const parsed = parse(grammar, ev.raw, ev.complete === false ? { complete: false } : {});
      for (const [pid, slot] of Object.entries(parsed.ast)) {
        const cur = ast[pid];
        if (isDetermined(slot) && cur && !isDetermined(cur) && cur.domain.some((t) => t.value === slot.token.value)) ast[pid] = slot;
      }
      if (parsed.unaccounted && !unaccounted.includes(parsed.unaccounted)) unaccounted.push(parsed.unaccounted);
    }
    ast = constrainByExpr(ast, ev.implies);
  }
  ast = settle(ast);

  // Constraint propagation to fixed point.
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 50) {
    changed = false;
    for (const c of grammar.constraints) {
      const whenV = evaluate(c.when, ast);
      if (whenV === true) {
        const before = candidateCount(ast);
        ast = settle(constrainByExpr(ast, c.require));
        if (candidateCount(ast) !== before) changed = true;
        if (evaluate(c.require, ast) === false && !violations.includes(c.id)) violations.push(c.id);
      } else if (whenV === "unknown") {
        // If `require` is already impossible, `when` must be false.
        if (evaluate(c.require, ast) === false) {
          const before = candidateCount(ast);
          ast = settle(constrainByExpr(ast, { not: c.when }));
          if (candidateCount(ast) !== before) changed = true;
        }
      }
    }
  }
  for (const [pid, slot] of Object.entries(ast)) {
    if (!isDetermined(slot) && slot.domain.length === 0) violations.push(`empty-domain:${pid}`);
  }
  return { ast, violations, unaccounted };
}

export type Selection = {
  bom: BomLine[]; kits: Kit[]; procedures: Procedure[];
  undetermined: { bom: BomLine[]; kits: Kit[]; procedures: Procedure[] };
};

export function select(b: FamilyBundle, ast: Ast): Selection {
  const pick = <T extends { appliesWhen: Expr }>(xs: T[]) => {
    const yes: T[] = [], maybe: T[] = [];
    for (const x of xs) {
      const v = evaluate(x.appliesWhen, ast);
      if (v === true) yes.push(x); else if (v === "unknown") maybe.push(x);
    }
    return { yes, maybe };
  };
  const bom = pick(b.bom), kits = pick(b.kits), procedures = pick(b.procedures);
  return { bom: bom.yes, kits: kits.yes, procedures: procedures.yes, undetermined: { bom: bom.maybe, kits: kits.maybe, procedures: procedures.maybe } };
}

/**
 * The positions that must be determined for this family to be repair-resolved:
 * every safetyCritical position, plus every position referenced by a predicate
 * whose value is still unknown. (TDD §4.3)
 *
 * `replaceUnit` adds a third clause: the packet's whole deliverable is the replacement
 * code, so every position the printer needs must be determined. Without it a family with
 * no parts list — nothing is rebuilt, so there are no predicates to be unknown — would
 * report `resolved` over hundreds of candidates with `replacementCode: null`.
 */
export function requiredSet(b: FamilyBundle, ast: Ast, sel: Selection): Set<string> {
  const req = new Set<string>();
  for (const p of b.grammar.positions) if (p.safetyCritical) req.add(p.id);
  if (b.family.repairParadigm === "replaceUnit") for (const p of b.grammar.positions) if (!p.optional) req.add(p.id);
  const paradigmUnknowns: { appliesWhen: Expr }[] =
    b.family.repairParadigm === "cartridgeKit" ? sel.undetermined.kits
    : [...sel.undetermined.bom, ...sel.undetermined.kits, ...sel.undetermined.procedures];
  for (const x of paradigmUnknowns) for (const pid of referencedPositions(x.appliesWhen)) if (!isDetermined(ast[pid])) req.add(pid);
  return req;
}

/**
 * Two-tier ranking (TDD §4.3): any discriminator that targets an undetermined safety-critical
 * position first; then the one whose worst answer leaves the fewest candidates over the required
 * set. A discriminator with fewer than two answers still consistent with the domains can no
 * longer split anything — an attribute-level question already answered, for instance — and is
 * skipped, so the same question is never asked twice.
 */
export function nextDiscriminator(b: FamilyBundle, ast: Ast, required: Set<string>): Discriminator | null {
  const open = new Set(holes(ast).filter((h) => required.has(h)));
  if (open.size === 0) return null;
  const safety = new Set(b.grammar.positions.filter((p) => p.safetyCritical).map((p) => p.id));
  const score = (d: Discriminator): [number, number] | null => {
    const hits = d.targets.filter((t) => open.has(t));
    if (hits.length === 0) return null;
    const remaining = d.answers.map((a) => candidateCount(settle(constrainByExpr(ast, a.implies)), required)).filter((n) => n > 0);
    if (remaining.length < 2) return null;
    const safe = hits.some((t) => safety.has(t)) ? 1 : 0;
    return [safe, -Math.max(...remaining)];
  };
  let best: Discriminator | null = null;
  let bestScore: [number, number] = [-1, -Infinity];
  for (const d of b.discriminators) {
    const sc = score(d);
    if (!sc) continue;
    if (sc[0] > bestScore[0] || (sc[0] === bestScore[0] && sc[1] > bestScore[1])) {
      best = d;
      bestScore = sc;
    }
  }
  return best;
}

export type RepairPacket = {
  familyId: string;
  status: "resolved" | "partial";
  ast: Ast;
  spec: ReturnType<typeof describe>;
  candidateCount: number;
  requiredOpen: string[];
  violations: string[];
  /**
   * Parts of the code text no position accounted for. A grammar that has no box for what the
   * plate prints — an A10VSO `-SO405` — describes a catalogue unit, and this one departs from
   * the catalogue in a way nothing here can see. Like a violation, it withholds the packet.
   */
  unaccounted: string[];
  selection: Selection;
  replacementCode: string | null;
  next: Discriminator | null;
  evidenceTrail: Evidence[];
};

export function resolve(b: FamilyBundle, log: Evidence[]): RepairPacket {
  const evidence = effectiveEvidence(log);
  const { ast, violations, unaccounted } = narrow(b.grammar, evidence);
  const selection = select(b, ast);
  const required = requiredSet(b, ast, selection);
  const requiredOpen = [...required].filter((pid) => !isDetermined(ast[pid]));
  const status = requiredOpen.length === 0 && violations.length === 0 && unaccounted.length === 0 ? "resolved" : "partial";
  const printed = print(b.grammar, ast);
  return {
    familyId: b.family.familyId,
    status,
    ast,
    spec: describe(b.grammar, ast),
    candidateCount: candidateCount(ast),
    requiredOpen,
    violations,
    unaccounted,
    selection,
    // A code the grammar could not account for in full cannot be reprinted: dropping the part
    // it has no box for turns "this unit, again" into "the catalogue unit nearest to it".
    replacementCode: unaccounted.length === 0 && "code" in printed ? printed.code : null,
    next: status === "resolved" ? null : nextDiscriminator(b, ast, required),
    evidenceTrail: evidence,
  };
}

/**
 * Convenience: evidence from a code string. `complete` says whether the reader could see the
 * end of the code — true for anything typed, false for a photograph that may have clipped it
 * (see `Evidence.complete`).
 */
export function codeEvidence(id: string, code: string, source: Evidence["source"] = "manual", complete = true): Evidence {
  return { id, kind: "codeText", source, confidence: 1, implies: { always: true }, raw: code, complete };
}
export function answerEvidence(id: string, d: Discriminator, label: string): Evidence {
  const a = d.answers.find((x) => x.label === label);
  if (!a) throw new Error(`no answer "${label}" for ${d.id}`);
  return { id, kind: "discriminatorAnswer", source: "manual", confidence: 1, implies: a.implies, raw: { discriminator: d.id, label } };
}
