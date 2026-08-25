import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Evidence } from "@resolver/schemas";
import { newId } from "../lib/ids";

/**
 * A session is an append-only evidence log plus timing (TDD §6). Nothing derived is
 * stored: the AST, candidate set, and packet are recomputed from `evidence` every render.
 */
export interface SessionEvent {
  at: string;
  type: "started" | "evidence" | "retracted" | "resolved" | "accepted-partial";
  detail?: string;
}

export interface Session {
  id: string;
  familyId: string;
  startedAt: string;
  resolvedAt: string | null;
  evidence: Evidence[];
  events: SessionEvent[];
  /** Item numbers marked failed on the resolved screen. */
  failedItems: string[];
}

interface SessionState {
  sessions: Record<string, Session>;
  start: (familyId: string, initial?: Evidence[]) => string;
  addEvidence: (sessionId: string, evidence: Evidence) => void;
  /** Append a retraction entry; the retracted item stays in the log (undo is truncation, never deletion). */
  retract: (sessionId: string, evidenceId: string) => void;
  markResolved: (sessionId: string) => void;
  acceptPartial: (sessionId: string) => void;
  toggleFailed: (sessionId: string, itemNo: string) => void;
  remove: (sessionId: string) => void;
  reset: () => void;
}

const now = () => new Date().toISOString();

function update(s: SessionState, id: string, fn: (session: Session) => Session): Partial<SessionState> {
  const session = s.sessions[id];
  if (!session) return {};
  return { sessions: { ...s.sessions, [id]: fn(session) } };
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      sessions: {},
      start: (familyId, initial = []) => {
        const id = newId();
        const at = now();
        const session: Session = {
          id,
          familyId,
          startedAt: at,
          resolvedAt: null,
          evidence: [...initial],
          events: [{ at, type: "started" }, ...initial.map((e) => ({ at, type: "evidence" as const, detail: e.id }))],
          failedItems: [],
        };
        set((s) => ({ sessions: { ...s.sessions, [id]: session } }));
        return id;
      },
      addEvidence: (sessionId, evidence) =>
        set((s) =>
          update(s, sessionId, (session) => ({
            ...session,
            evidence: [...session.evidence, evidence],
            events: [...session.events, { at: now(), type: "evidence", detail: evidence.id }],
          })),
        ),
      retract: (sessionId, evidenceId) =>
        set((s) =>
          update(s, sessionId, (session) => {
            const target = session.evidence.find((e) => e.id === evidenceId);
            if (!target) return session;
            const retraction: Evidence = {
              id: newId(),
              kind: target.kind,
              source: "manual",
              confidence: 1,
              implies: { always: true },
              retracts: evidenceId,
            };
            return {
              ...session,
              evidence: [...session.evidence, retraction],
              events: [...session.events, { at: now(), type: "retracted", detail: evidenceId }],
            };
          }),
        ),
      markResolved: (sessionId) =>
        set((s) =>
          update(s, sessionId, (session) => {
            if (session.resolvedAt) return session;
            const at = now();
            return { ...session, resolvedAt: at, events: [...session.events, { at, type: "resolved" }] };
          }),
        ),
      acceptPartial: (sessionId) =>
        set((s) => update(s, sessionId, (session) => ({ ...session, events: [...session.events, { at: now(), type: "accepted-partial" }] }))),
      toggleFailed: (sessionId, itemNo) =>
        set((s) =>
          update(s, sessionId, (session) => ({
            ...session,
            failedItems: session.failedItems.includes(itemNo) ? session.failedItems.filter((i) => i !== itemNo) : [...session.failedItems, itemNo],
          })),
        ),
      remove: (sessionId) =>
        set((s) => {
          const { [sessionId]: _removed, ...rest } = s.sessions;
          return { sessions: rest };
        }),
      reset: () => set({ sessions: {} }),
    }),
    {
      name: "resolver.sessions",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ sessions: s.sessions }),
    },
  ),
);
