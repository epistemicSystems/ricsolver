import Dexie, { type EntityTable } from "dexie";
import type { Session } from "./types";

/** IndexedDB via Dexie: sessions survive reloads and work in airplane mode (TDD §9). */
export class BenchDb extends Dexie {
  sessions!: EntityTable<Session, "id">;

  constructor() {
    super("resolver-bench");
    this.version(1).stores({ sessions: "id, familyId, startedAt" });
  }
}

export const db = new BenchDb();
