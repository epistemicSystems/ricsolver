/**
 * How every route of the runtime model proxy fails (TDD §9).
 *
 * One shape for all three — the nameplate read, freeform evidence, ask-the-manual — because
 * the bench treats them all the same way: the feature says what went wrong in one short
 * sentence and the deterministic path carries on without it. Upstream detail (keys, model
 * ids, response bodies) never crosses this wire; it goes to the operator's log.
 */
import { z } from "zod";

export const ProxyFailure = z.object({
  error: z.string().min(1),
  /** Set when a limiter refused; the bench shows it as "try again in Ns". */
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type ProxyFailure = z.infer<typeof ProxyFailure>;
