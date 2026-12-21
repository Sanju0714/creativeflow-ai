
import "server-only";

import { Redis } from "@upstash/redis";

// Store the Redis client instance
let redis: Redis | undefined;

// Create or reuse the Redis connection
export function getRedis(): Redis {
  if (redis) {
    return redis;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  // Validate environment configuration
  if (!url || !token) {
    throw new Error(
      "Redis environment variables are not configured."
    );
  }

  if (!url.startsWith("https://")) {
    throw new Error(
      "Redis REST URL must use HTTPS."
    );
  }

  // Initialize the Upstash Redis client
  redis = new Redis({
    url,
    token,
  });

  return redis;
}
