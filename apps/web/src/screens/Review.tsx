import * as React from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  AppShell,
  Badge,
  Button,
  Input,
  ProvenanceBadge,
  SectionHeading,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@resolver/ui";
import { listReviewRows, type ReviewDecision, type ReviewRow } from "@resolver/schemas/review";
import { families, findFamily, type LoadedFamily } from "../data/families";

/**
 * /review/<family> — the curation tool (TDD §7.2 step 4, plan Sprint 2.3). Every
 * provenance-carrying row of the family is listed; a human checks rows against the
 * on-domain source and accepts (→ validated, with validatedBy/At) or rejects them
 * (→ a finding for the curator; generated families are fixed in their generator).
 * Writing goes through the dev server's /__review endpoint; a static build browses
 * provenance read-only.
 */

interface WriteResult {
  ok: boolean;
  familyId?: string;
  accepted: number;
  findings: { ref: string; expect: string; note: string }[];
  errors: string[];
  wrote: string[];
}

type Mark = ReviewDecision["action"];

const RESULT_KEY = "resolver:review-result";

/** The dev server rewrites data files on success, which reloads the page — park the
 * confirmation in sessionStorage so it survives that reload. Best-effort only. */
const stashResult = (r: WriteResult) => {
  try {
    sessionStorage.setItem(RESULT_KEY, JSON.stringify(r));
  } catch {
    /* storage may be unavailable; the updated badges still tell the story */
  }
};
const unstashResult = (): WriteResult | null => {
  try {
    const raw = sessionStorage.getItem(RESULT_KEY);
    sessionStorage.removeItem(RESULT_KEY);
    return raw ? (JSON.parse(raw) as WriteResult) : null;
  } catch {
    return null;
  }
};

export function ReviewIndex() {
  return (
    <AppShell title="Review" subtitle="human validation, per family" nav={<Link to="/">← bench</Link>}>
      <div className="flex flex-col gap-3">
        {families.map((f) => {
          const rows = listReviewRows(f.bundle, f.diagram);
          const drafts = rows.filter((r) => r.provenance.status === "draft").length;
          return (
            <div key={f.bundle.family.familyId} className="rounded-lg border border-border bg-card p-4 flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-col flex gap-1">
                <span className="font-medium">{f.bundle.family.displayName}</span>
                <span className="font-mono text-xs text-muted-foreground">{f.bundle.family.familyId}</span>
              </div>
              <span className="text-sm text-muted-foreground">
                {drafts} of {rows.length} rows draft
              </span>
              <Button asChild variant="outline" size="sm">
                <Link to={`/review/${f.bundle.family.familyId}`}>Review</Link>
              </Button>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}

export function ReviewRoute() {
  const { familyId } = useParams();
  const family = familyId ? findFamily(familyId) : undefined;
  if (!family) return <Navigate to="/review" replace />;
  return <ReviewScreen key={family.bundle.family.familyId} family={family} />;
}

interface SectionGroup {
  key: string;
  title: string;
  rows: { row: ReviewRow; index: number }[];
}

function groupRows(rows: ReviewRow[]): SectionGroup[] {
  const titles: Record<string, string> = {
    family: "family.json",
    grammar: "grammar.json — document",
    constraints: "grammar.json — constraints",
    bom: "bom.json",
    kits: "kits.json",
    procedures: "procedures.json",
    discriminators: "discriminators.json",
    diagram: "diagram.json",
  };
  const groups = new Map<string, SectionGroup>();
  rows.forEach((row, index) => {
    const key = row.section === "tokens" ? `tokens/${row.group}` : row.section;
    const title = row.section === "tokens" ? `grammar.json — tokens · ${row.group}` : (titles[row.section] ?? row.section);
    const g = groups.get(key) ?? { key, title, rows: [] };
    g.rows.push({ row, index });
    groups.set(key, g);
  });
  return [...groups.values()];
}

export function ReviewScreen({ family }: { family: LoadedFamily }) {
  const bundle = family.bundle;
  const rows = React.useMemo(() => listReviewRows(bundle, family.diagram), [bundle, family.diagram]);
  const groups = React.useMemo(() => groupRows(rows), [rows]);

  const [reviewer, setReviewer] = React.useState("");
  const [marks, setMarks] = React.useState<Record<string, Mark>>({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<WriteResult | null>(() => unstashResult());

  const drafts = rows.filter((r) => r.provenance.status === "draft");
  const accepts = Object.values(marks).filter((m) => m === "accept").length;
  const rejects = Object.values(marks).filter((m) => m === "reject").length;
  const total = accepts + rejects;

  const toggle = (ref: string, mark: Mark) =>
    setMarks((m) => {
      const next = { ...m };
      if (next[ref] === mark) delete next[ref];
      else next[ref] = mark;
      return next;
    });

  const acceptAll = (group: SectionGroup) =>
    setMarks((m) => {
      const next = { ...m };
      for (const { row } of group.rows) if (row.provenance.status === "draft" && next[row.ref] !== "reject") next[row.ref] = "accept";
      return next;
    });

  const submit = async () => {
    setBusy(true);
    setResult(null);
    const byRef = new Map(rows.map((r) => [r.ref, r]));
    const decisions: ReviewDecision[] = Object.entries(marks).map(([ref, action]) => {
      const d: ReviewDecision = { ref, expect: byRef.get(ref)?.expect ?? "", action };
      const note = notes[ref]?.trim();
      if (action === "reject" && note) d.note = note;
      return d;
    });
    try {
      const res = await fetch(`/__review/${bundle.family.familyId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reviewer: reviewer.trim(), decisions }),
      });
      const body = (await res.json()) as WriteResult;
      if (body.ok) {
        stashResult(body);
        setMarks({});
        setNotes({});
      }
      setResult(body);
    } catch {
      setResult({
        ok: false,
        accepted: 0,
        findings: [],
        errors: ["No review endpoint answered — validations are written by the dev server (pnpm dev). A static build browses provenance read-only."],
        wrote: [],
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="Review"
      subtitle={bundle.family.displayName}
      nav={<Link to="/review">← families</Link>}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Reviewer — validatedBy on every accepted row"
            placeholder="reviewer (validatedBy)"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            className="max-w-xs"
          />
          <Button onClick={submit} disabled={busy || total === 0 || (accepts > 0 && reviewer.trim() === "")}>
            Apply {total} decisions
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="text-sm text-muted-foreground">
          <span className="font-mono">{bundle.family.familyId}</span> · {drafts.length} of {rows.length} rows draft · accepting sets{" "}
          <span className="font-mono">validated</span> with your name and today's date; rejecting records a finding and leaves the row draft —
          generated families are then fixed in their generator, not in the JSON.
        </div>

        {result && (
          <Alert variant={result.ok ? "success" : "destructive"}>
            <AlertTitle>{result.ok ? `Wrote ${result.accepted} validations` : "Nothing was written"}</AlertTitle>
            <AlertDescription>
              <div className="flex flex-col gap-1">
                {result.ok && result.wrote.length > 0 && <span className="font-mono text-xs">{result.wrote.join(" · ")}</span>}
                {result.findings.map((f) => (
                  <span key={f.ref} className="text-sm">
                    rejected <span className="font-mono">{f.ref}</span> ({f.expect}){f.note ? ` — ${f.note}` : ""}
                  </span>
                ))}
                {result.errors.map((e) => (
                  <span key={e} className="text-sm">
                    {e}
                  </span>
                ))}
              </div>
            </AlertDescription>
          </Alert>
        )}

        {groups.map((group) => {
          const groupDrafts = group.rows.filter(({ row }) => row.provenance.status === "draft").length;
          return (
            <section key={group.key} className="flex flex-col gap-2">
              <SectionHeading
                trailing={
                  groupDrafts > 0 ? (
                    <Button variant="secondary" size="sm" onClick={() => acceptAll(group)} aria-label={`Accept all drafts in ${group.title}`}>
                      Accept all ({groupDrafts})
                    </Button>
                  ) : (
                    <Badge variant="validated">validated</Badge>
                  )
                }
              >
                {group.title} · {group.rows.length}
              </SectionHeading>
              <div className="rounded-lg border border-border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Row</TableHead>
                      <TableHead>Meaning</TableHead>
                      <TableHead>Locator</TableHead>
                      <TableHead>Provenance</TableHead>
                      <TableHead>Decision</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.rows.map(({ row }) => (
                      <React.Fragment key={row.ref}>
                        <TableRow>
                          <TableCell>
                            <span className="font-mono font-semibold text-sm">{row.label}</span>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm">{row.detail}</span>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-xs truncate text-xs text-muted-foreground">
                              {row.provenance.sourceId} · {row.provenance.locator}
                            </div>
                          </TableCell>
                          <TableCell>
                            <ProvenanceBadge {...row.provenance} />
                          </TableCell>
                          <TableCell>
                            {row.provenance.status === "draft" ? (
                              <div className="flex items-center gap-2">
                                <Button
                                  variant={marks[row.ref] === "accept" ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => toggle(row.ref, "accept")}
                                  aria-label={`Accept ${row.ref}`}
                                >
                                  Accept
                                </Button>
                                <Button
                                  variant={marks[row.ref] === "reject" ? "destructive" : "ghost"}
                                  size="sm"
                                  onClick={() => toggle(row.ref, "reject")}
                                  aria-label={`Reject ${row.ref}`}
                                >
                                  Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">nothing to decide</span>
                            )}
                          </TableCell>
                        </TableRow>
                        {marks[row.ref] === "reject" && (
                          <TableRow>
                            <TableCell colSpan={5}>
                              <Input
                                aria-label={`Why is ${row.label} wrong?`}
                                placeholder="what the source actually says (recorded as a finding)"
                                value={notes[row.ref] ?? ""}
                                onChange={(e) => setNotes((n) => ({ ...n, [row.ref]: e.target.value }))}
                              />
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
