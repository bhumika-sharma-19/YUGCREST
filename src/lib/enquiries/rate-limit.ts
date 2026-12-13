export const ENQUIRY_RATE_LIMIT = {
  maxRequests: 5,
  windowMs: 10 * 60 * 1000,
  maxTrackedKeys: 2000,
} as const;

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const requestTimestamps = new Map<string, number[]>();

function pruneExpiredKeys(now: number): void {
  const cutoff = now - ENQUIRY_RATE_LIMIT.windowMs;
  for (const [key, timestamps] of requestTimestamps.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      requestTimestamps.delete(key);
    } else {
      requestTimestamps.set(key, active);
    }
  }
}

/**
 * Bounded sliding-window in-memory rate limiter for public enquiry submissions.
 */
export function checkEnquiryRateLimit(
  clientKey: string,
  now = Date.now()
): RateLimitResult {
  const cutoff = now - ENQUIRY_RATE_LIMIT.windowMs;
  const existing = requestTimestamps.get(clientKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= ENQUIRY_RATE_LIMIT.maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + ENQUIRY_RATE_LIMIT.windowMs - now) / 1000)
    );
    requestTimestamps.set(clientKey, active);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  if (
    !requestTimestamps.has(clientKey) &&
    requestTimestamps.size >= ENQUIRY_RATE_LIMIT.maxTrackedKeys
  ) {
    pruneExpiredKeys(now);
    if (requestTimestamps.size >= ENQUIRY_RATE_LIMIT.maxTrackedKeys) {
      const oldestKey = requestTimestamps.keys().next().value;
      if (oldestKey !== undefined) {
        requestTimestamps.delete(oldestKey);
      }
    }
  }

  active.push(now);
  requestTimestamps.set(clientKey, active);

  return {
    allowed: true,
    remaining: Math.max(0, ENQUIRY_RATE_LIMIT.maxRequests - active.length),
    retryAfterSeconds: 0,
  };
}
