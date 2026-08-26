import * as React from "react";
import { candidateCount, codeEvidence, isDetermined, narrow, parse, type Diagnostic } from "@resolver/core/browser";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  AppShell,
  Button,
  CodeInput,
  DecodeStrip,
  FamilyChip,
  SectionHeading,
  SpecList,
  type DecodeSegment,
  type SpecRow,
} from "@resolver/ui";
import { currentFamilies, families, type DecoderFamily } from "./data/families";

/**
 * The public decoder (execution plan Sprint 3.1): type or paste a nameplate code, see
 * labeled positions, holes with their legal tokens, and the human-readable spec. Preset
 * chips carry each family's own datasheet example. Static, offline-capable, no backend:
 * capture and concierge are build-time-configured links, and nothing is sent anywhere
 * without an explicit click (family and code only, no PII).
 */

const CONCIERGE_EMAIL = (import.meta.env.VITE_CONCIERGE_EMAIL as string | undefined) ?? "";
const CAPTURE_URL = (import.meta.env.VITE_CAPTURE_URL as string | undefined) ?? "";

/** Route a typed code to the family it belongs to — same rule as the bench (apps/web lib/route.ts):
 * the grammar that determines the largest share of its positions from printed tokens (an absent
 * "(without code)" token matches anything and so counts for nothing), then fewest diagnostics, then a
 * current (non-superseded) revision. */
function familyForCode(code: string): DecoderFamily | undefined {
  let best: { family: DecoderFamily; determined: number; diagnostics: number } | undefined;
  for (const family of families) {
    const { ast, diagnostics } = parse(family.grammar, code);
    const positions = family.grammar.positions;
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

interface Decoded {
  family: DecoderFamily;
  segments: DecodeSegment[];
  spec: SpecRow[];
  candidateCount: number;
  diagnostics: Diagnostic[];
  violations: string[];
  /** Tail of the input no position accounted for — a special-version suffix, say. */
  unaccounted: string[];
}

function decode(text: string): Decoded | null {
  const t = text.trim();
  if (!t) return null;
  const family = familyForCode(t);
  if (!family) return null;
  const { diagnostics } = parse(family.grammar, t);
  const narrowed = narrow(family.grammar, [codeEvidence("live", t)]);
  const segments: DecodeSegment[] = family.grammar.positions.map((p) => {
    const slot = narrowed.ast[p.id];
    const diag = diagnostics.find((d) => d.position === p.id);
    const base: DecodeSegment = {
      id: p.id,
      label: p.label,
      separatorBefore: p.separatorBefore,
      optional: p.optional,
      safetyCritical: p.safetyCritical,
      message: diag?.message,
    };
    if (slot && isDetermined(slot)) return { ...base, value: slot.token.value, meaning: slot.token.meaning };
    const domain = slot && !isDetermined(slot) ? slot.domain : p.tokens;
    return { ...base, value: null, domain: domain.map((tok) => ({ value: tok.value, meaning: tok.meaning })) };
  });
  const spec: SpecRow[] = family.grammar.positions.map((p) => {
    const slot = narrowed.ast[p.id];
    const determined = slot && isDetermined(slot);
    return {
      id: p.id,
      label: p.label,
      value: determined ? slot.token.value : null,
      meaning: determined ? slot.token.meaning : null,
      safetyCritical: p.safetyCritical,
    };
  });
  return { family, segments, spec, candidateCount: candidateCount(narrowed.ast), diagnostics, violations: narrowed.violations, unaccounted: narrowed.unaccounted };
}

const countLabel = (count: number): string => (count === 1 ? "1 variant — fully determined" : `${count.toLocaleString()} variants match`);

export function Decoder() {
  const [code, setCode] = React.useState("");
  const [shared, setShared] = React.useState<"idle" | "sent" | "failed">("idle");
  const decoded = React.useMemo(() => decode(code), [code]);
  React.useEffect(() => setShared("idle"), [code]);

  const share = async () => {
    if (!decoded || !CAPTURE_URL) return;
    try {
      const res = await fetch(CAPTURE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ familyId: decoded.family.family.familyId, code: code.trim() }),
      });
      setShared(res.ok ? "sent" : "failed");
    } catch {
      setShared("failed");
    }
  };

  const mailto = `mailto:${CONCIERGE_EMAIL}?subject=${encodeURIComponent("Nameplate to resolve")}&body=${encodeURIComponent(
    code.trim() ? `Model code: ${code.trim()}\n\n(attach a nameplate photo if you have one)` : "(paste the code or attach a nameplate photo)",
  )}`;

  return (
    <AppShell title="Resolver" subtitle="hydraulic model-code decoder">
      <div className="max-w-3xl flex flex-col gap-8">
        <p className="text-sm text-muted-foreground max-w-2xl">
          The code on a pump, motor, or valve nameplate is a sentence in the manufacturer's grammar — every token is a physical
          attribute. Type one below: parsed positions fill in, unreadable positions show every value that is still legal. All of it
          is transcribed from the manufacturer's own documents, row by row.
        </p>

        <CodeInput value={code} onChange={setCode} label="Model code — type or paste from the nameplate" placeholder="e.g. 104-1228-005" submitLabel="Decode" autoFocus />

        {decoded && code.trim() !== "" && (
          <div className="flex flex-col gap-6">
            <SectionHeading trailing={<span className="text-sm text-muted-foreground tabular-nums">{countLabel(decoded.candidateCount)}</span>}>
              {decoded.family.family.displayName}
            </SectionHeading>
            <DecodeStrip segments={decoded.segments} size="lg" />
            {decoded.unaccounted.length > 0 && (
              <Alert variant="warning">
                <AlertTitle>Part of this code is not in the grammar</AlertTitle>
                <AlertDescription>
                  <span className="text-sm">
                    Nothing here has a box for <span className="font-mono text-xs">{decoded.unaccounted.join(", ")}</span>. A suffix the catalogue does
                    not print usually marks a unit built to a special order, so the specification below may not be the whole story.
                  </span>
                </AlertDescription>
              </Alert>
            )}
            {decoded.violations.length > 0 && (
              <Alert variant="warning">
                <AlertTitle>This combination violates the datasheet</AlertTitle>
                <AlertDescription>
                  <div className="flex flex-col gap-1">
                    {decoded.violations.map((v) => (
                      <span key={v} className="text-sm">
                        {v}
                      </span>
                    ))}
                  </div>
                </AlertDescription>
              </Alert>
            )}
            <div className="rounded-lg border border-border bg-card p-4">
              <SpecList rows={decoded.spec} />
            </div>
            {CAPTURE_URL !== "" && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={share} disabled={shared === "sent"}>
                  {shared === "sent" ? "Shared — thanks" : "Share this code with the bench"}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {shared === "failed" ? "That did not go through — try again later." : "Sends the family and the code only. Nothing else."}
                </span>
              </div>
            )}
          </div>
        )}

        <section className="flex flex-col gap-3">
          <SectionHeading>Families this decoder speaks</SectionHeading>
          <div className="flex flex-wrap gap-2">
            {currentFamilies.map((f) => (
              <FamilyChip
                key={f.family.familyId}
                displayName={f.family.displayName}
                manufacturer={f.family.manufacturer}
                series={f.family.series}
                revision={f.family.revision}
                paradigm={f.family.repairParadigm}
                selected={decoded?.family.family.familyId === f.family.familyId && code.trim() !== ""}
                onClick={() => setCode(f.grammar.examples[0]?.code ?? "")}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Tap a family to load one of its own datasheet examples. Superseded revisions decode too — the design code routes to its revision.</p>
        </section>

        {CONCIERGE_EMAIL !== "" && (
          <section className="rounded-lg border border-border bg-card p-4 flex flex-col gap-2">
            <SectionHeading>Code not here, or nameplate unreadable?</SectionHeading>
            <p className="text-sm max-w-2xl">
              Send us a photo and we will resolve it by hand — that is how families earn their way into the decoder.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline">
                <a href={mailto}>Send a nameplate to the bench</a>
              </Button>
            </div>
          </section>
        )}

        <p className="text-xs text-muted-foreground max-w-2xl">
          Every token, constraint, and example here carries provenance into an official manufacturer document. No model ever
          produces a part number: the grammar is data, and this page only parses.
        </p>
      </div>
    </AppShell>
  );
}
