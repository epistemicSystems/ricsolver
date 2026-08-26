import * as React from "react";
import { Button, CodeInput, DecodeStrip, FamilyChip, NameplateCapture, SectionHeading, SessionLog, type NameplateCapturePhase, type SessionRow } from "@resolver/ui";
import type { LoadedFamily } from "../../data/families";
import type { BenchFamily } from "../../data/library";
import { familyForCode } from "../../lib/route";
import { countLabel, liveDecode, sessionCountLabel, toSegments } from "../../lib/view";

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

/** What the service worker reports (store/pwa.ts): shown, never acted on, until the technician reloads. */
export interface OfflineStatus {
  cached: boolean;
  updateReady: boolean;
  onApplyUpdate: () => void;
}

export interface EntryRightProps {
  /** Examples and the empty-field decode target; a typed code re-routes to whichever family parses it. */
  defaultFamily: LoadedFamily;
  onSubmit: (code: string) => void;
  /** The bench log, newest first; empty on a fresh bench, and then the card is not shown. */
  sessions: SessionRow[];
  onOpenSession: (id: string) => void;
  onExportTiming: () => void;
  /** Confirmation after a CSV export, e.g. `bench-timing_2026-08-25.csv → bench export folder`. */
  timingLine: string | null;
  offline: OfflineStatus;
}

/**
 * Entry, right pane: type or paste a code — the strip decodes what is typed before it is submitted —
 * then the bench log (TDD §6 Timing) with its CSV export, and the offline status.
 */
export function EntryRight({ defaultFamily, onSubmit, sessions, onOpenSession, onExportTiming, timingLine, offline }: EntryRightProps) {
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
      {sessions.length > 0 && (
        <section className="space-y-2 rounded-lg border border-border bg-card p-4">
          <SectionHeading trailing={<span className="font-mono text-xs tabular-nums text-muted-foreground">{sessionCountLabel(sessions)}</span>}>
            Bench log
          </SectionHeading>
          <SessionLog rows={sessions} onOpen={onOpenSession} />
          <Button variant="outline" className="w-full" onClick={onExportTiming}>
            Export timing CSV ({sessions.length})
          </Button>
          {timingLine && <p className="font-mono text-xs text-muted-foreground">{timingLine}</p>}
          <p className="text-xs text-muted-foreground">
            One row per session: start, family, method, and seconds to repair-resolved. The north-star number comes from this log and nowhere else.
          </p>
        </section>
      )}
      {offline.updateReady ? (
        <section className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">A newer bench build is ready. It waits until you reload between sessions.</p>
          <Button variant="outline" onClick={offline.onApplyUpdate}>
            Reload for the update
          </Button>
        </section>
      ) : (
        offline.cached && <p className="text-xs text-muted-foreground">Cached for offline use — resolution, viewing, and export work in airplane mode.</p>
      )}
    </>
  );
}
