import { create } from "zustand";
import type { Evidence } from "@resolver/schemas";
import { newId } from "../lib/ids";
import { db } from "./db";
import type { Session } from "./types";

export type { Session } from "./types";

interface SessionState {
  sessions: Record<string, Session>;
  /** True once Dexie has been read on boot. */
  hydrated: boolean;
  hydrate: () => Promise<void>;
  start: (familyId: string, initial?: Evidence[]) => string;
  /** Append one evidence entry. The only way the log grows. */
  append: (sessionId: string, evidence: Evidence) => void;
  /** Append a retraction entry `{retracts: id}`; the retracted entry stays in the log. */
  retract: (sessionId: string, evidenceId: string) => void;
  accept: (sessionId: string) => void;
  markResolved: (sessionId: string) => void;
  toggleFailed: (sessionId: string, itemNo: string) => void;
  remove: (sessionId: string) => Promise<void>;
  reset: () => Promise<void>;
}

const now = () => new Date().toISOString();

/** Mirror one session into IndexedDB. The in-memory store is the source of truth; the write is fire-and-forget. */
function persist(session: Session): void {
  void db.sessions.put(session).catch((err: unknown) => console.error("session persist failed", err));
}

export const useSessionStore = create<SessionState>()((set, get) => {
  const mutate = (sessionId: string, fn: (session: Session) => Session) => {
    const current = get().sessions[sessionId];
    if (!current) return;
    const next = fn(current);
    if (next === current) return;
    set((s) => ({ sessions: { ...s.sessions, [sessionId]: next } }));
    persist(next);
  };
  return {
    sessions: {},
    hydrated: false,
    hydrate: async () => {
      const rows = await db.sessions.toArray();
      set({ sessions: Object.fromEntries(rows.map((r) => [r.id, r])), hydrated: true });
    },
    start: (familyId, initial = []) => {
      const session: Session = { id: newId(), familyId, startedAt: now(), resolvedAt: null, accepted: false, evidence: [...initial], failedItems: [] };
      set((s) => ({ sessions: { ...s.sessions, [session.id]: session } }));
      persist(session);
      return session.id;
    },
    append: (sessionId, evidence) => mutate(sessionId, (s) => ({ ...s, evidence: [...s.evidence, evidence] })),
    retract: (sessionId, evidenceId) =>
      mutate(sessionId, (s) => {
        const target = s.evidence.find((e) => e.id === evidenceId);
        if (!target || target.retracts) return s;
        const retraction: Evidence = { id: newId(), kind: target.kind, source: "manual", confidence: 1, implies: { always: true }, retracts: evidenceId };
        return { ...s, evidence: [...s.evidence, retraction] };
      }),
    accept: (sessionId) => mutate(sessionId, (s) => (s.accepted ? s : { ...s, accepted: true })),
    markResolved: (sessionId) => mutate(sessionId, (s) => (s.resolvedAt ? s : { ...s, resolvedAt: now() })),
    toggleFailed: (sessionId, itemNo) =>
      mutate(sessionId, (s) => ({
        ...s,
        failedItems: s.failedItems.includes(itemNo) ? s.failedItems.filter((i) => i !== itemNo) : [...s.failedItems, itemNo],
      })),
    remove: async (sessionId) => {
      set((s) => {
        const { [sessionId]: _removed, ...rest } = s.sessions;
        return { sessions: rest };
      });
      await db.sessions.delete(sessionId);
    },
    reset: async () => {
      set({ sessions: {}, hydrated: true });
      await db.sessions.clear();
    },
  };
});
