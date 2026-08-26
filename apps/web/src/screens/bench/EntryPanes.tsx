import * as React from "react";
import { Button, CodeInput, DecodeStrip, FamilyChip, NameplateCapture, SectionHeading, SessionLog, type NameplateCapturePhase, type SessionRow } from "@resolver/ui";
import type { OcrRead } from "@resolver/schemas/ocr";
import type { LoadedFamily } from "../../data/families";
import type { BenchFamily } from "../../data/library";
import { OcrError, ocrConfigured, prepareImage, readNameplate, subscribeOnline } from "../../lib/ocr";
import { familyForCode } from "../../lib/route";
import { countLabel, liveDecode, sessionCountLabel, toSegments } from "../../lib/view";

export interface EntryLeftProps {
  families: BenchFamily[];
  /** Shown under the family grid, e.g. when an unloaded family was picked. */
  note: string | null;
  /** The confirmed read; `confidence` is the model's, or 1 where the technician corrected it. `complete` is whether the end of the code was visible. */
  onUseCode: (text: string, confidence: number, complete: boolean) => void;
  onPickFamily: (family: BenchFamily) => void;
}

/**
 * Nameplate capture (execution plan Sprint 6.1). The photograph is taken by the platform's
 * own camera — `capture="environment"` on a file input, which is a native camera on an iPad
 * and a file picker on a laptop — then read by the proxy, then confirmed character by
 * character. The card renders only when a proxy is configured *and* the bench is online;
 * every other path into a session (typing, a family chip, a discriminator) is untouched, so
 * an airplane-mode bench simply has one fewer card.
 */
/** The captured frame, when the browser can give us one. A missing preview is never a failure. */
const previewUrl = (file: File): string | null => {
  try {
    return typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null;
  } catch {
    return null;
  }
};

function NameplateReader({ onUseCode }: { onUseCode: EntryLeftProps["onUseCode"] }) {
  const [phase, setPhase] = React.useState<NameplateCapturePhase>("idle");
  const [read, setRead] = React.useState<OcrRead | null>(null);
  const [text, setText] = React.useState("");
  // Starts as what the read reported and is the technician's to correct — they can tilt the
  // plate to the light and the photograph cannot.
  const [complete, setComplete] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const reset = React.useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPreview((url) => {
      if (url && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
      return null;
    });
    setRead(null);
    setText("");
    setComplete(true);
    setPhase("idle");
  }, []);
  React.useEffect(() => () => abortRef.current?.abort(), []);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setPreview(previewUrl(file));
    setPhase("reading");
    try {
      const result = await readNameplate(await prepareImage(file), controller.signal);
      if (controller.signal.aborted) return;
      setRead(result);
      setText(result.text);
      setComplete(result.complete);
      setPhase("confirm");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof OcrError ? e.message : "The nameplate could not be read.");
      reset();
    }
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label="Nameplate photograph"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void onFile(file);
        }}
      />
      <NameplateCapture
        phase={phase}
        text={text}
        confidence={read?.confidence ?? null}
        complete={complete}
        onCompleteChange={setComplete}
        otherLines={read?.otherLines ?? []}
        error={error}
        viewfinder={preview ? <img src={preview} alt="The photographed nameplate" className="w-full" /> : undefined}
        onCapture={() => fileRef.current?.click()}
        onRetake={reset}
        onTextChange={setText}
        onUse={(confirmed, confirmedComplete) => {
          // A corrected read is the technician's own reading of the plate, so it carries
          // their certainty, not the model's.
          onUseCode(confirmed, read && confirmed === read.text.trim() ? read.confidence : 1, confirmedComplete);
          reset();
        }}
      />
    </>
  );
}

/** Entry, left pane: photograph the nameplate, or start from the family when there is no readable code. */
export function EntryLeft({ families, note, onUseCode, onPickFamily }: EntryLeftProps) {
  const online = React.useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  return (
    <>
      {ocrConfigured() && online && <NameplateReader onUseCode={onUseCode} />}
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
