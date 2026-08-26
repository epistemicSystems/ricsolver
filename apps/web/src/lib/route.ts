import { isDetermined, parse } from "@resolver/core/browser";
import { families, type LoadedFamily } from "../data/families";

/** Families that no loaded family supersedes: one chip per lineage, the current revision. */
export const currentFamilies: LoadedFamily[] = families.filter((f) => !families.some((g) => g.bundle.family.supersedes === f.bundle.family.familyId));

/**
 * Route a typed or read code to the family it belongs to (F16): parse it against every loaded
 * grammar and keep the one that determines the largest share of its positions from printed
 * tokens — an absent "(without code)" token matches anything and so counts for nothing — then the
 * fewest diagnostics, then the current revision. A design code picks its own directory this way —
 * `104-1004-004` lands on design 004 — and an unreadable design suffix falls to the current one.
 */
export function familyForCode(code: string): LoadedFamily | undefined {
  let best: { family: LoadedFamily; determined: number; diagnostics: number } | undefined;
  for (const family of families) {
    const { ast, diagnostics } = parse(family.bundle.grammar, code);
    const positions = family.bundle.grammar.positions;
    const determined =
      positions.filter((p) => {
        const slot = ast[p.id];
        return isDetermined(slot) && slot.token.value !== "";
      }).length / positions.length;
    const current = currentFamilies.includes(family);
    const better =
      !best ||
      determined > best.determined ||
      (determined === best.determined && diagnostics.length < best.diagnostics) ||
      (determined === best.determined && diagnostics.length === best.diagnostics && current && !currentFamilies.includes(best.family));
    if (better) best = { family, determined, diagnostics: diagnostics.length };
  }
  return best?.family;
}
