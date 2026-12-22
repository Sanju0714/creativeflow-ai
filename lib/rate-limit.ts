
import "server-only";

import { createHash } from "node:crypto";
import { getRedis } from "@/lib/redis";

// Supported rate-limit categories
export type RateLimitCategory =
  | "signup"
  | "login"
  | "chat"
  | "answer"
  | "status"
  | "live-chat"
  | "live-approval";

// Rate-limit configuration
interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
}

// Standardized rate-limit result
export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfter: number;
}

// Centralized rate-limit policies
const RATE_LIMITS: Record<
  RateLimitCategory,
  RateLimitConfig
> = {
  signup: {
    limit: 5,
    windowSeconds: 900,
  },

  login: {
    limit: 5,
    windowSeconds: 300,
  },

  chat: {
    limit: 10,
    windowSeconds: 60,
  },

  answer: {
    limit: 10,
    windowSeconds: 60,
  },

  status: {
    limit: 60,
    windowSeconds: 60,
  },

  "live-chat": {
    limit: 10,
    windowSeconds: 86400,
  },

  "live-approval": {
    limit: 5,
    windowSeconds: 86400,
  },
};

// Hash identifiers before storing them in Redis
function hashIdentifier(identifier: string): string {
  return createHash("sha256")
    .update(identifier)
    .digest("hex");
}

// Generate a namespaced Redis rate-limit key
function rateLimitKey(
  category: RateLimitCategory,
  identifier: string
): string {
  return [
    "creativeflow",
    "rate-limit",
    category,
    hashIdentifier(identifier),
  ].join(":");
}

// Atomic fixed-window rate limiter.
//
// The entire operation executes inside Redis.
// Concurrent requests cannot independently
// acquire the same remaining allowance.
const RATE_LIMIT_SCRIPT = `
  local limit = tonumber(ARGV[1])
  local window = tonumber(ARGV[2])

  local current =
    tonumber(redis.call("GET", KEYS[1]) or "0")

  if current >= limit then
    local ttl = redis.call("TTL", KEYS[1])

    if ttl < 0 then
      redis.call("EXPIRE", KEYS[1], window)
      ttl = window
    end

    return {0, current, math.max(ttl, 1)}
  end

  local count = redis.call("INCR", KEYS[1])

  if count == 1 then
    redis.call("EXPIRE", KEYS[1], window)
  end

  local ttl = redis.call("TTL", KEYS[1])

  if ttl < 0 then
    redis.call("EXPIRE", KEYS[1], window)
    ttl = window
  end

  return {1, count, math.max(ttl, 1)}
`;

// Check and consume a rate-limit allowance
export async function checkRateLimit(
  category: RateLimitCategory,
  identifier: string
): Promise<RateLimitResult> {
  const normalizedIdentifier = identifier.trim();

  if (!normalizedIdentifier) {
    throw new Error(
      "Rate-limit identifier is required."
    );
  }

  const config = RATE_LIMITS[category];

  const redis = getRedis();

  const key = rateLimitKey(
    category,
    normalizedIdentifier
  );

  const result = await redis.eval<
    number[],
    number[]
  >(
    RATE_LIMIT_SCRIPT,
    [key],
    [
      config.limit,
      config.windowSeconds,
    ]
  );

  // Fail closed if Redis returns an unexpected result
  if (
    !Array.isArray(result) ||
    result.length !== 3 ||
    !result.every(
      (value) =>
        typeof value === "number" &&
        Number.isSafeInteger(value)
    )
  ) {
    throw new Error(
      "Invalid rate-limit response from Redis."
    );
  }

  const [allowed, count, ttl] = result;

  if (
    (allowed !== 0 && allowed !== 1) ||
    count < 0 ||
    ttl < 1 ||
    ttl > config.windowSeconds
  ) {
    throw new Error(
      "Invalid rate-limit state."
    );
  }

  return {
    allowed: allowed === 1,

    limit: config.limit,

    remaining: Math.max(
      0,
      config.limit - count
    ),

    retryAfter: allowed === 1 ? 0 : ttl,
  };
}

// Check global Live Mode usage limits.
//
// The shared identifier prevents users from
// resetting the allowance by logging in again.
export async function checkLiveUsageLimit(
  category: "live-chat" | "live-approval"
): Promise<RateLimitResult> {
  return checkRateLimit(
    category,
    "global-live-usage"
  );
}

// Generate standardized rate-limit response headers
export function getRateLimitHeaders(
  result: RateLimitResult
): Record<string, string> {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",

    "X-RateLimit-Limit":
      String(result.limit),

    "X-RateLimit-Remaining":
      String(result.remaining),
  };

  if (!result.allowed) {
    headers["Retry-After"] =
      String(result.retryAfter);
  }

  return headers;
}
