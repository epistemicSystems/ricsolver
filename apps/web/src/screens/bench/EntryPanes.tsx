import * as React from "react";
import { CodeInput, DecodeStrip, FamilyChip, NameplateCapture, SectionHeading, type NameplateCapturePhase } from "@resolver/ui";
import type { LoadedFamily } from "../../data/families";
import type { BenchFamily } from "../../data/library";
import { familyForCode } from "../../lib/route";
import { countLabel, liveDecode, toSegments } from "../../lib/view";

/**
 * Real OCR is a later sprint (execution plan 6.1). Until then the confirm phase opens on a stub read
 * so the confirmation contract — every character checked before it becomes evidence — is exercised.
 */
export const OCR_STUB_READ = "FX 45 ?/10-N";
export const OCR_STUB_CONFIDENCE = 0.82;

export interface EntryLeftProps {
  families: BenchFamily[];
  /** Shown under the family grid, e.g. when an unloaded family was picked. */
  note: string | null;
  onUseCode: (text: string) => void;
  onPickFamily: (family: BenchFamily) => void;
}

/** Entry, left pane: photograph the nameplate, or start from the family when there is no readable code. */
export function EntryLeft({ families, note, onUseCode, onPickFamily }: EntryLeftProps) {
  const [phase, setPhase] = React.useState<NameplateCapturePhase>("idle");
  const [text, setText] = React.useState(OCR_STUB_READ);
  return (
    <>
      <NameplateCapture
        phase={phase}
        text={text}
        confidence={OCR_STUB_CONFIDENCE}
        onCapture={() => setPhase("confirm")}
        onRetake={() => setPhase("idle")}
        onTextChange={setText}
        onUse={onUseCode}
      />
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <SectionHeading>No readable code — start from the family</SectionHeading>
        <div className="grid grid-cols-2 gap-2">
          {families.map((f) => (
            <FamilyChip
              key={f.key}
              className="w-full"
              displayName={f.displayName}
              manufacturer={f.manufacturer}
              series={f.series}
              revision={f.revision}
              paradigm={f.paradigm}
              onClick={() => onPickFamily(f)}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Picking a family is evidence: it opens the full variant set and the resolver asks it down. Nothing is identified from photos of the housing.
        </p>
        {note && <p className="font-mono text-xs text-destructive">{note}</p>}
      </section>
    </>
  );
}

export interface EntryRightProps {
  /** Examples and the empty-field decode target; a typed code re-routes to whichever family parses it. */
  defaultFamily: LoadedFamily;
  onSubmit: (code: string) => void;
}

/** Entry, right pane: type or paste a code. The strip decodes what is typed before it is submitted. */
export function EntryRight({ defaultFamily, onSubmit }: EntryRightProps) {
  const [code, setCode] = React.useState("");
  const routed = React.useMemo(() => (code.trim() ? (familyForCode(code) ?? defaultFamily) : defaultFamily), [code, defaultFamily]);
  const bundle = routed.bundle;
  const live = React.useMemo(() => liveDecode(bundle, code), [bundle, code]);
  return (
    <>
      {live && (
        <section className="space-y-2 rounded-lg border border-border bg-card p-4">
          <SectionHeading trailing={<span className="font-mono text-xs tabular-nums text-muted-foreground">{countLabel(live.packet.candidateCount)}</span>}>
            Decode
          </SectionHeading>
          <p className="font-mono text-xs text-muted-foreground">{bundle.family.displayName}</p>
          <DecodeStrip size="lg" segments={toSegments(bundle, live.packet, live.diagnostics)} />
        </section>
      )}
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <CodeInput
          value={code}
          onChange={setCode}
          onSubmit={onSubmit}
          label="Model code — type or paste from the nameplate"
          placeholder="FX 20 C1/10L-VM"
          submitLabel="Decode"
          examples={bundle.grammar.examples.map((e) => e.code)}
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          Use <span className="font-mono font-semibold">?</span> for characters you cannot read. The strip above decodes as you type; unknown positions
          become questions — never guesses.
        </p>
      </section>
    </>
  );
}
