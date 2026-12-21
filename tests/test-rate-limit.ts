
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "../lib/rate-limit";

import { getRedis } from "../lib/redis";

type TestCategory = "live-chat" | "live-approval";

async function testRateLimit(
  category: TestCategory,
  expectedLimit: number
) {
  const identifier = `test-${randomUUID()}`;

  const hashedIdentifier = createHash("sha256")
    .update(identifier)
    .digest("hex");

  const redisKey =
    `creativeflow:rate-limit:${category}:${hashedIdentifier}`;

  console.log(`\nTesting: ${category}`);

  try {
    for (let i = 1; i <= expectedLimit; i++) {
      const result = await checkRateLimit(
        category,
        identifier
      );

      assert.equal(result.allowed, true);
      assert.equal(result.limit, expectedLimit);
      assert.equal(result.remaining, expectedLimit - i);

      console.log(
        `Request ${i}: ALLOWED | Remaining: ${result.remaining}`
      );
    }

    // Verify that the next request is blocked
    const blocked = await checkRateLimit(
      category,
      identifier
    );

    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
    assert.ok(blocked.retryAfter > 0);
    assert.ok(blocked.retryAfter <= 86400);

    const headers = getRateLimitHeaders(blocked);

    assert.equal(
      headers["Retry-After"],
      String(blocked.retryAfter)
    );

    console.log(
      `Request ${expectedLimit + 1}: BLOCKED`
    );

    console.log(
      `Retry after: ${blocked.retryAfter} seconds`
    );

    console.log(`${category}: PASSED`);

  } finally {
    // Remove only this isolated test counter
    await getRedis().del(redisKey);

    console.log("Test Redis counter cleaned up.");
  }
}

async function main() {
  console.log("GLOBAL LIVE USAGE LIMIT TEST STARTED");

  await testRateLimit("live-chat", 10);

  await testRateLimit("live-approval", 5);

  console.log("\nALL GLOBAL USAGE LIMIT TESTS PASSED");
  console.log("No fal Agent requests were made.");
}

main().catch((error) => {
  console.error("RATE LIMIT TEST FAILED:", error);
  process.exitCode = 1;
});
