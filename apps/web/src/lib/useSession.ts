import * as React from "react";
import { findFamily } from "../data/families";
import { useSessionStore } from "../store/session";
import { derive } from "./view";

/** Session + family + everything derived from the evidence log. Null parts mean "go home". */
export function useSession(sessionId: string | undefined) {
  const session = useSessionStore((s) => (sessionId ? s.sessions[sessionId] : undefined));
  const family = session ? findFamily(session.familyId) : undefined;
  const derived = React.useMemo(() => (session && family ? derive(family.bundle, session.evidence) : null), [session, family]);
  return { session, family, derived };
}
