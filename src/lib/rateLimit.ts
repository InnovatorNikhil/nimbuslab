import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

interface RateLimitBucket {
  timestamps: number[];
}

declare global {
  var __nimbusRateLimits: Map<string, RateLimitBucket> | undefined;
}

const store: Map<string, RateLimitBucket> = global.__nimbusRateLimits ?? new Map();
global.__nimbusRateLimits = store;

// Keep memory bounded on long-lived instances
const MAX_KEYS = 5_000;

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim() || 'unknown';
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Lightweight sliding-window rate limiter for auth endpoints.
 *
 * NOTE: In multi-instance Vercel serverless deployments, this provides best-effort
 * per-instance protection against brute force. For globally distributed enforcement,
 * layer Upstash Redis or Vercel Firewall rate limiting in front of /api/auth/*.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now()
): RateLimitResult {
  if (store.size > MAX_KEYS) {
    store.clear();
  }

  const cutoff = nowMs - windowMs;
  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    store.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(nowMs);
  store.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: 'RATE_LIMITED',
        message: `Too many requests. Please wait ${retryAfterSeconds} second(s) and try again.`,
      },
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
      },
    }
  );
}
