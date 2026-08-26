/**
 * Rate limiting for the model proxy (TDD §9: "one serverless function, rate-limited").
 *
 * A token bucket per client and one for the function as a whole. The per-client bucket
 * stops one bench from looping the camera; the global bucket is the spend ceiling, because
 * a vision call costs money and the proxy has no authentication in v1.
 *
 * State is in-memory, so on a serverless platform it is per isolate: a burst spread across
 * cold starts sees a fresh bucket. That is deliberate for v1 — it bounds the common case
 * without a KV round-trip on every read. `Buckets` is a plain class over an injected clock,
 * so a KV- or Durable-Object-backed limiter can replace it behind the same `take()`.
 */
export interface RateLimit {
  /** Bucket size — the burst a caller may spend at once. */
  capacity: number;
  /** Sustained rate; tokens refill continuously, not in steps. */
  perMinute: number;
}

export interface RateDecision {
  ok: boolean;
  /** Whole seconds until one token is available. 0 when `ok`. */
  retryAfterSeconds: number;
}

interface Bucket {
  tokens: number;
  at: number;
}

/** Keys idle long enough to have refilled completely are dropped at this size. */
const PRUNE_ABOVE = 5000;

export class Buckets {
  readonly #limit: RateLimit;
  readonly #now: () => number;
  readonly #buckets = new Map<string, Bucket>();

  constructor(limit: RateLimit, now: () => number = Date.now) {
    this.#limit = limit;
    this.#now = now;
  }

  /** Spend one token for `key`, or say how long the caller must wait. */
  take(key: string): RateDecision {
    const { capacity, perMinute } = this.#limit;
    const now = this.#now();
    const bucket = this.#buckets.get(key) ?? { tokens: capacity, at: now };
    const refilled = Math.min(capacity, bucket.tokens + ((now - bucket.at) / 60_000) * perMinute);

    if (refilled >= 1) {
      this.#buckets.set(key, { tokens: refilled - 1, at: now });
      if (this.#buckets.size > PRUNE_ABOVE) this.#prune(now);
      return { ok: true, retryAfterSeconds: 0 };
    }
    this.#buckets.set(key, { tokens: refilled, at: now });
    const seconds = perMinute > 0 ? ((1 - refilled) / perMinute) * 60 : Number.POSITIVE_INFINITY;
    return { ok: false, retryAfterSeconds: Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : 3600 };
  }

  #prune(now: number): void {
    const full = (60_000 * this.#limit.capacity) / this.#limit.perMinute;
    for (const [key, bucket] of this.#buckets) if (now - bucket.at >= full) this.#buckets.delete(key);
  }
}
