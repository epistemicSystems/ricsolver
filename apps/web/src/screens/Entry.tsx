import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Compass } from "lucide-react";
import type { Evidence } from "@resolver/schemas";
import { codeEvidence } from "@resolver/core/browser";
import { AppShell, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, CodeInput, FamilyChip } from "@resolver/ui";
import { families, findFamily } from "../data/families";
import { useSessionStore } from "../store/session";
import { newId } from "../lib/ids";
import { formatDuration } from "../lib/view";

/** Entry (PRD §5.1): type or paste a code, or start from a family chip. Every input becomes evidence. */
export function EntryScreen() {
  const navigate = useNavigate();
  const start = useSessionStore((s) => s.start);
  const sessions = useSessionStore((s) => s.sessions);
  const [familyId, setFamilyId] = React.useState(families[0]?.bundle.family.familyId ?? "");
  const [code, setCode] = React.useState("");
  const family = findFamily(familyId);
  const recent = Object.values(sessions)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 6);

  const begin = (evidence: Evidence[]) => {
    if (!family) return;
    const id = start(family.bundle.family.familyId, evidence);
    navigate(`/session/${id}`);
  };

  // Deep link: /?code=<model code>[&family=<familyId>] starts a session straight away.
  const [searchParams] = useSearchParams();
  const deepLinked = React.useRef(false);
  React.useEffect(() => {
    const code = searchParams.get("code");
    if (!code || deepLinked.current) return;
    const fam = (searchParams.get("family") && findFamily(searchParams.get("family")!)) || families[0];
    if (!fam) return;
    deepLinked.current = true;
    const id = start(fam.bundle.family.familyId, [codeEvidence(newId(), code)]);
    navigate(`/session/${id}`, { replace: true });
  }, [searchParams, start, navigate]);

  return (
    <AppShell title="Resolver" subtitle="model code in, verified repair packet out">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Family</h2>
            <div className="flex flex-wrap gap-2">
              {families.map((f) => (
                <FamilyChip
                  key={f.bundle.family.familyId}
                  displayName={f.bundle.family.displayName}
                  manufacturer={f.bundle.family.manufacturer}
                  series={f.bundle.family.series}
                  revision={f.bundle.family.revision}
                  paradigm={f.bundle.family.repairParadigm}
                  selected={f.bundle.family.familyId === familyId}
                  onClick={() => setFamilyId(f.bundle.family.familyId)}
                />
              ))}
            </div>
          </section>

          <section>
            <CodeInput
              value={code}
              onChange={setCode}
              onSubmit={(c) => begin([codeEvidence(newId(), c)])}
              examples={family?.bundle.grammar.examples.map((e) => e.code) ?? []}
              autoFocus
            />
          </section>

          <section className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>No nameplate?</span>
            <Button variant="outline" onClick={() => begin([])} disabled={!family}>
              <Compass /> Start from the family and observe
            </Button>
          </section>
        </div>

        <aside>
          <Card>
            <CardHeader>
              <CardTitle>Recent sessions</CardTitle>
              <CardDescription>Stored on this device. Timing feeds the north-star metric.</CardDescription>
            </CardHeader>
            <CardContent>
              {recent.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing yet.</p>
              ) : (
                <ul className="divide-y">
                  {recent.map((s) => {
                    const fam = findFamily(s.familyId);
                    const code = s.evidence.find((e) => e.kind === "codeText" && typeof e.raw === "string")?.raw as string | undefined;
                    return (
                      <li key={s.id} className="flex items-center gap-3 py-2">
                        <div className="min-w-0 flex-1">
                          <Link to={`/session/${s.id}`} className="block truncate font-mono text-sm font-medium hover:underline">
                            {code ?? "(no nameplate)"}
                          </Link>
                          <div className="truncate text-xs text-muted-foreground">
                            {fam?.bundle.family.displayName ?? s.familyId} · {formatDuration(s.startedAt, s.resolvedAt)}
                          </div>
                        </div>
                        <Badge variant={s.resolvedAt ? "validated" : "hole"}>{s.resolvedAt ? "resolved" : "open"}</Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
