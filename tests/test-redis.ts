
import { Redis } from "@upstash/redis";
import { randomUUID } from "node:crypto";

async function testRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token || !url.startsWith("https://")) {
    throw new Error("Invalid Redis configuration.");
  }

  const redis = new Redis({
    url,
    token,
  });

  const testKey = `creativeflow:test:${randomUUID()}`;
  const testValue = "CreativeFlow AI Redis connection successful";

  console.log("Testing Redis connection...\n");

  // Test 1: Connectivity
  const ping = await redis.ping();

  if (ping !== "PONG") {
    throw new Error("Redis PING failed.");
  }

  console.log("PASS: Redis PING -", ping);

  try {
    // Test 2: Write temporary data
    const writeResult = await redis.set(
      testKey,
      testValue,
      { ex: 60 }
    );

    if (writeResult !== "OK") {
      throw new Error("Redis write failed.");
    }

    console.log("PASS: Data written successfully");

    // Test 3: Read temporary data
    const retrievedValue = await redis.get<string>(
      testKey
    );

    if (retrievedValue !== testValue) {
      throw new Error("Redis read verification failed.");
    }

    console.log("PASS: Data retrieved successfully");

  } finally {
    // Test 4: Delete temporary data
    await redis.del(testKey);
  }

  // Verify deletion
  const remainingValue = await redis.get(testKey);

  if (remainingValue !== null) {
    throw new Error("Redis deletion verification failed.");
  }

  console.log("PASS: Data deleted successfully");

  console.log("\nAll Redis connectivity tests passed.");
}

testRedis().catch((error: unknown) => {
  console.error(
    "Redis test failed:",
    error instanceof Error ? error.name : "Unknown error"
  );

  process.exitCode = 1;
});
