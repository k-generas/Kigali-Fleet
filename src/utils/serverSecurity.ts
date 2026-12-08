import crypto from 'node:crypto';

/**
 * Constant-time string comparison via SHA-256 digest so length mismatches
 * never throw or leak secret length via timing side-channels.
 */
export function timingSafeSecretEqual(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export function stripCrlf(value: string): string {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

export function isValidPositiveAmount(value: unknown, maxAmount = 1_000_000_000): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > maxAmount) return null;
  return num;
}

export function isAllowedCorsOrigin(params: {
  origin?: string;
  requestHost?: string;
  appUrl?: string;
  allowedOriginsEnv?: string;
  isProduction: boolean;
}): boolean {
  const { origin, requestHost, appUrl, allowedOriginsEnv, isProduction } = params;
  if (!origin) return true;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return false;
  }

  // Always allow same-host requests (handles Cloud Run preview/shared URLs cleanly)
  if (requestHost && parsedOrigin.host.toLowerCase() === requestHost.toLowerCase()) {
    return true;
  }

  // Always allow localhost / 127.0.0.1 in non-production
  if (
    !isProduction &&
    (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
  ) {
    return true;
  }

  const allowlist = new Set<string>(['https://modokalinka.vercel.app']);
  if (appUrl && !appUrl.startsWith('MY_')) {
    try {
      allowlist.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  if (allowedOriginsEnv) {
    for (const raw of allowedOriginsEnv.split(',')) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        allowlist.add(new URL(trimmed).origin);
      } catch {
        // ignore invalid origin entry
      }
    }
  }

  return allowlist.has(parsedOrigin.origin);
}

/**
 * Lightweight sliding-window in-memory rate limiter with automatic bounded pruning.
 */
export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();
  private lastPruneAt = Date.now();

  constructor(private readonly maxEntries = 10_000) {}

  check(key: string, maxRequests: number, windowMs: number, now = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    if (now - this.lastPruneAt > Math.max(windowMs, 30_000) || this.buckets.size > this.maxEntries) {
      this.prune(windowMs, now);
    }

    const cutoff = now - windowMs;
    const timestamps = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= maxRequests) {
      this.buckets.set(key, timestamps);
      const oldest = timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  private prune(windowMs: number, now: number) {
    this.lastPruneAt = now;
    const cutoff = now - windowMs;
    for (const [k, list] of this.buckets.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(k);
      } else {
        this.buckets.set(k, fresh);
      }
    }
  }
}

export function decodeFirestoreRestValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return String(val.stringValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreRestValue)
      : [];
  }
  if ('mapValue' in val) {
    return decodeFirestoreRestDocument(val.mapValue?.fields);
  }
  return undefined;
}

export function decodeFirestoreRestDocument(fields: Record<string, any> | undefined): Record<string, any> {
  const out: Record<string, any> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [key, rawVal] of Object.entries(fields)) {
    out[key] = decodeFirestoreRestValue(rawVal);
  }
  return out;
}
