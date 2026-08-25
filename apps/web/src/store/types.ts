import type { Evidence } from "@resolver/schemas";

/**
 * A bench session (TDD §6). Resolution state is the append-only evidence log and nothing
 * else: the AST, candidate set, packet, and screen state are recomputed from it with
 * `resolve()` on every render. The rest is bench bookkeeping.
 */
export interface Session {
  id: string;
  familyId: string;
  startedAt: string;
  /** Set once the packet first reaches repair-resolved: the north-star timing. */
  resolvedAt: string | null;
  /** "Open packet" was pressed: a repair-ready session shows the packet even with variants left. */
  accepted: boolean;
  /** Append-only. A retraction is an entry with `retracts`; nothing is ever removed or filtered. */
  evidence: Evidence[];
  /** Callouts the technician marked failed — a bench mark, not resolver evidence. */
  failedItems: string[];
}
