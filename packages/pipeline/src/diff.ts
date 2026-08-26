/**
 * pipeline:diff — the pipeline's acceptance instrument (execution plan Sprint 2.1).
 *
 * Compares drafts/*.draft.json against the committed family files and reports every
 * discrepancy: BLOCKING for anything machine-meaningful (token values, attrs, position
 * flags, quantities, part numbers, predicates), PROSE for wording-only differences
 * (meanings, descriptions, notes), which the reviewer judges. Provenance is never
 * compared — a model draft and a validated transcription differ there by construction.
 *
 *   pnpm pipeline:diff <familyId>     # exit 1 when blocking differences remain
 *
 * The acceptance bar: the diff is empty, or every difference is explained and resolved —
 * each one is either a pipeline bug or a transcription bug, and both get fixed.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { evaluate, print, type Ast } from "@resolver/core";
import { BomLine, Grammar, Kit, type Expr } from "@resolver/schemas";
import { stableStringify } from "@resolver/schemas/review";

export interface DiffReport {
  blocking: string[];
  prose: string[];
}

/**
 * One fully-determined legal unit of the family. Predicates are compared by extension —
 * which units they select — never by syntax: `neq bearingless` and `or(flange, wheel)`
 * select the same motors, and one table cell can honestly be transcribed as two lines or
 * as one line with an `or`. (Fully-determined units are the right domain for this: BOM
 * predicates select variants; `defined` holds on every unit either way.)
 */
export interface Unit {
  label: string;
  ast: Ast;
}

/** Every legal unit, or null when the code space is too large to enumerate. */
export function enumerateUnits(g: Grammar, cap = 100_000): Unit[] | null {
  const total = g.positions.reduce((n, p) => n * p.tokens.length, 1);
  if (total > cap) return null;
  let asts: Ast[] = [{}];
  for (const p of g.positions) {
    const next: Ast[] = [];
    for (const ast of asts) for (const t of p.tokens) next.push({ ...ast, [p.id]: { token: t } });
    asts = next;
  }
  return asts.map((ast) => {
    const printed = print(g, ast);
    return { label: "code" in printed ? printed.code : Object.values(ast).map((s) => ("token" in s ? s.token.value : "?")).join(" "), ast };
  });
}

const selects = (e: Expr, u: Unit): boolean => evaluate(e, u.ast) === true;

const canon = (x: unknown): string => stableStringify(x);
const CAP = 25;
const capped = (items: string[], label: string): string[] =>
  items.length <= CAP ? items : [...items.slice(0, CAP), `…and ${items.length - CAP} more ${label}`];

export function diffGrammar(committed: Grammar, draft: Grammar): DiffReport {
  const blocking: string[] = [];
  const prose: string[] = [];
  if (canon(committed.normalize) !== canon(draft.normalize)) blocking.push(`normalize differs: committed ${canon(committed.normalize)} vs draft ${canon(draft.normalize)}`);
  const cIds = committed.positions.map((p) => p.id);
  const dIds = draft.positions.map((p) => p.id);
  if (cIds.join(" ") !== dIds.join(" ")) blocking.push(`position ids differ: committed [${cIds.join(", ")}] vs draft [${dIds.join(", ")}]`);
  for (const cp of committed.positions) {
    const dp = draft.positions.find((p) => p.id === cp.id);
    if (!dp) continue; // already reported above
    for (const flag of ["separatorBefore", "optional", "safetyCritical", "matching"] as const) {
      if (canon(cp[flag]) !== canon(dp[flag])) blocking.push(`position ${cp.id}.${flag}: committed ${canon(cp[flag])} vs draft ${canon(dp[flag])}`);
    }
    const dTokens = new Map(dp.tokens.map((t) => [t.value, t]));
    const cTokens = new Map(cp.tokens.map((t) => [t.value, t]));
    const missing = cp.tokens.filter((t) => !dTokens.has(t.value)).map((t) => `token ${cp.id}/${t.value} missing from draft (${t.meaning})`);
    const extra = dp.tokens.filter((t) => !cTokens.has(t.value)).map((t) => `token ${cp.id}/${t.value} extra in draft (${t.meaning})`);
    blocking.push(...capped(missing, `missing tokens in ${cp.id}`), ...capped(extra, `extra tokens in ${cp.id}`));
    for (const ct of cp.tokens) {
      const dt = dTokens.get(ct.value);
      if (!dt) continue;
      if (canon(ct.attrs) !== canon(dt.attrs)) blocking.push(`token ${cp.id}/${ct.value} attrs differ: committed ${canon(ct.attrs)} vs draft ${canon(dt.attrs)}`);
      if (ct.meaning !== dt.meaning) prose.push(`token ${cp.id}/${ct.value} meaning: "${ct.meaning}" vs "${dt.meaning}"`);
    }
  }
  const dConstraints = new Map(draft.constraints.map((c) => [c.id, c]));
  for (const cc of committed.constraints) {
    const dc = dConstraints.get(cc.id);
    if (!dc) blocking.push(`constraint ${cc.id} missing from draft`);
    else {
      if (canon(cc.when) !== canon(dc.when) || canon(cc.require) !== canon(dc.require)) blocking.push(`constraint ${cc.id} differs: committed when/require ${canon(cc.when)}→${canon(cc.require)} vs draft ${canon(dc.when)}→${canon(dc.require)}`);
      if (cc.description !== dc.description) prose.push(`constraint ${cc.id} description differs`);
    }
  }
  for (const dc of draft.constraints) if (!committed.constraints.some((c) => c.id === dc.id)) blocking.push(`constraint ${dc.id} extra in draft`);
  const cEx = new Set(committed.examples.map((e) => e.code));
  const dEx = new Set(draft.examples.map((e) => e.code));
  for (const e of committed.examples) if (!dEx.has(e.code)) prose.push(`example ${e.code} in committed only`);
  for (const e of draft.examples) if (!cEx.has(e.code)) prose.push(`example ${e.code} in draft only`);
  if (canon(committed.canonical) !== canon(draft.canonical)) blocking.push(`canonical map differs`);
  return { blocking, prose };
}

export function diffBom(committed: BomLine[], draft: BomLine[], units: Unit[] | null): DiffReport {
  const blocking: string[] = [];
  const prose: string[] = [];
  const pairKey = (l: BomLine): string => `${l.itemNo} · ${l.partNo}`;
  const group = (lines: BomLine[]): Map<string, BomLine[]> => {
    const m = new Map<string, BomLine[]>();
    for (const l of lines) {
      const list = m.get(pairKey(l)) ?? [];
      list.push(l);
      m.set(pairKey(l), list);
    }
    return m;
  };
  const c = group(committed);
  const d = group(draft);
  const missing = [...c.keys()].filter((k) => !d.has(k)).map((k) => `bom line ${k} missing from draft (${c.get(k)![0]!.desc})`);
  const extra = [...d.keys()].filter((k) => !c.has(k)).map((k) => `bom line ${k} extra in draft (${d.get(k)![0]!.desc})`);
  blocking.push(...capped(missing, "missing bom lines"), ...capped(extra, "extra bom lines"));
  for (const [key, cLines] of c) {
    const dLines = d.get(key);
    if (!dLines) continue;
    const sig = (l: BomLine): string => `qty=${l.qty} appliesWhen=${canon(l.appliesWhen)}`;
    const cSigs = cLines.map(sig).sort();
    const dSigs = dLines.map(sig).sort();
    if (canon(cSigs) !== canon(dSigs)) {
      // Not the same syntax — compare by extension: per unit, the quantities selected.
      const qtysAt = (lines: BomLine[], u: Unit): string => canon(lines.filter((l) => selects(l.appliesWhen, u)).map((l) => l.qty).sort((a, b) => a - b));
      const diverging = units ? units.filter((u) => qtysAt(cLines, u) !== qtysAt(dLines, u)) : null;
      if (diverging === null) {
        blocking.push(`bom line ${key}: committed [${cSigs.join(" ; ")}] vs draft [${dSigs.join(" ; ")}] (code space too large to compare by extension)`);
      } else if (diverging.length > 0) {
        const u = diverging[0]!;
        const show = (lines: BomLine[]): string => {
          const q = lines.filter((l) => selects(l.appliesWhen, u)).map((l) => l.qty);
          return q.length ? `qty [${q.join(", ")}]` : "nothing";
        };
        blocking.push(`bom line ${key}: at ${u.label} committed selects ${show(cLines)} vs draft ${show(dLines)} (${diverging.length} of ${units!.length} units diverge)`);
      } else {
        prose.push(`bom line ${key}: predicates factored differently but select identically on all ${units!.length} units`);
      }
    }
    if (cLines[0]!.desc !== dLines[0]!.desc) prose.push(`bom line ${key} desc: "${cLines[0]!.desc}" vs "${dLines[0]!.desc}"`);
    if ((cLines[0]!.notes ?? "") !== (dLines[0]!.notes ?? "")) prose.push(`bom line ${key} notes differ`);
  }
  return { blocking, prose };
}

export function diffKits(committed: Kit[], draft: Kit[], units: Unit[] | null): DiffReport {
  const blocking: string[] = [];
  const prose: string[] = [];
  const d = new Map(draft.map((k) => [k.partNo, k]));
  const c = new Map(committed.map((k) => [k.partNo, k]));
  for (const kit of committed) {
    const dk = d.get(kit.partNo);
    if (!dk) {
      blocking.push(`kit ${kit.partNo} (${kit.kitId}) missing from draft`);
      continue;
    }
    if (canon(kit.appliesWhen) !== canon(dk.appliesWhen)) {
      const diverging = units ? units.filter((u) => selects(kit.appliesWhen, u) !== selects(dk.appliesWhen, u)) : null;
      if (diverging === null) {
        blocking.push(`kit ${kit.partNo} appliesWhen: committed ${canon(kit.appliesWhen)} vs draft ${canon(dk.appliesWhen)} (code space too large to compare by extension)`);
      } else if (diverging.length > 0) {
        const u = diverging[0]!;
        blocking.push(`kit ${kit.partNo} appliesWhen: at ${u.label} committed ${selects(kit.appliesWhen, u) ? "applies" : "does not apply"} but draft ${selects(dk.appliesWhen, u) ? "applies" : "does not apply"} (${diverging.length} of ${units!.length} units diverge)`);
      } else {
        prose.push(`kit ${kit.partNo}: predicates factored differently but select identically on all ${units!.length} units`);
      }
    }
    if (canon([...kit.includes].sort()) !== canon([...dk.includes].sort())) blocking.push(`kit ${kit.partNo} includes: committed [${kit.includes.join(",")}] vs draft [${dk.includes.join(",")}]`);
    if (kit.name !== dk.name) prose.push(`kit ${kit.partNo} name: "${kit.name}" vs "${dk.name}"`);
    if (kit.kitId !== dk.kitId) prose.push(`kit ${kit.partNo} kitId: ${kit.kitId} vs ${dk.kitId}`);
  }
  for (const kit of draft) if (!c.has(kit.partNo)) blocking.push(`kit ${kit.partNo} (${kit.kitId}) extra in draft`);
  return { blocking, prose };
}

const merge = (...reports: (DiffReport | null)[]): DiffReport => ({
  blocking: reports.flatMap((r) => r?.blocking ?? []),
  prose: reports.flatMap((r) => r?.prose ?? []),
});

function section(title: string, report: DiffReport | null): void {
  if (!report) {
    console.log(`\n${title}: no draft — skipped`);
    return;
  }
  console.log(`\n${title}: ${report.blocking.length} blocking, ${report.prose.length} prose`);
  for (const b of report.blocking) console.log(`  ✗ ${b}`);
  for (const p of report.prose) console.log(`  ~ ${p}`);
}

const argv1 = process.argv[1];
if (argv1 && import.meta.url === pathToFileURL(argv1).href) {
  const familyId = process.argv[2];
  if (!familyId) {
    console.error("usage: pnpm pipeline:diff <familyId>");
    process.exit(2);
  }
  const dir = join(process.cwd(), "data", "families", familyId);
  const read = <S extends z.ZodTypeAny>(name: string, schema: S): z.infer<S> | null =>
    existsSync(join(dir, name)) ? (schema.parse(JSON.parse(readFileSync(join(dir, name), "utf8"))) as z.infer<S>) : null;

  const committedGrammar = read("grammar.json", Grammar);
  const draftGrammar = read(join("drafts", "grammar.draft.json"), Grammar);
  const committedBom = read("bom.json", z.array(BomLine));
  const draftBom = read(join("drafts", "bom.draft.json"), z.array(BomLine));
  const committedKits = read("kits.json", z.array(Kit));
  const draftKits = read(join("drafts", "kits.draft.json"), z.array(Kit));

  if (!draftGrammar && !draftBom && !draftKits) {
    console.error(`${familyId}: nothing under drafts/ to diff — run an extract first`);
    process.exit(2);
  }
  const units = committedGrammar ? enumerateUnits(committedGrammar) : null;
  const g = committedGrammar && draftGrammar ? diffGrammar(committedGrammar, draftGrammar) : null;
  const b = committedBom && draftBom ? diffBom(committedBom, draftBom, units) : null;
  const k = committedKits && draftKits ? diffKits(committedKits, draftKits, units) : null;
  console.log(`pipeline:diff ${familyId} — draft (model) vs committed (transcription)`);
  section("grammar", g);
  section("bom", b);
  section("kits", k);
  const total = merge(g, b, k);
  console.log(`\n${total.blocking.length === 0 ? "✓ no blocking differences" : `✗ ${total.blocking.length} blocking difference${total.blocking.length === 1 ? "" : "s"}`} · ${total.prose.length} prose`);
  process.exit(total.blocking.length === 0 ? 0 : 1);
}
