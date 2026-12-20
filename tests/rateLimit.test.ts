import { describe, expect, it } from 'vitest';
import { checkRateLimit } from '@/lib/rateLimit';

describe('Auth Rate Limiter', () => {
  it('allows requests up to the limit, blocks the next, and resets after window', () => {
    const key = `test-rl-${Date.now()}`;
    const t0 = 1_000_000;

    expect(checkRateLimit(key, 3, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60_000, t0 + 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 60_000, t0 + 2000).allowed).toBe(true);

    const blocked = checkRateLimit(key, 3, 60_000, t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After sliding window passes oldest timestamp
    const allowedAgain = checkRateLimit(key, 3, 60_000, t0 + 61_000);
    expect(allowedAgain.allowed).toBe(true);
  });
});
