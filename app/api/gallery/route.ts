import "server-only";

import { connection, NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/api-auth";
import { getRedis } from "@/lib/redis";
import { checkRateLimit, getRateLimitHeaders } from "@/lib/rate-limit";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};

const MAX_BATCH = 500;
const MAX_HIDDEN_IDS = 40000;

function galleryKey(userId: string) {
  return `creativeflow:gallery:hidden:${userId}`;
}

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_~.:-]{1,512}$/.test(value);
}

function accountChanged(request: NextRequest, userId: string) {
  const expected = request.headers.get("X-CreativeFlow-User");
  return expected !== null && expected !== userId;
}

// Load the signed-in account's removed gallery entries.
export async function GET(request: NextRequest) {
  await connection();

  try {
    const auth = authenticateRequest(request);
    if (!auth.authenticated) return auth.response;

    const userId = auth.session.userId;

    if (accountChanged(request, userId)) {
      return NextResponse.json({ error: "Account changed. Refresh the workspace." }, {
        status: 409, headers: PRIVATE_HEADERS,
      });
    }

    const rate = await checkRateLimit("history-read", userId);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many gallery requests. Try again shortly." }, {
        status: 429, headers: { ...getRateLimitHeaders(rate), ...PRIVATE_HEADERS },
      });
    }

    const hiddenIds = (await getRedis().smembers(galleryKey(userId))).filter(validId);

    return NextResponse.json({ hiddenIds }, { headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json({ error: "Unable to load the gallery." }, {
      status: 500, headers: PRIVATE_HEADERS,
    });
  }
}

// Remove selected entries from the gallery only. Chat data and private
// image files are untouched. Redis set additions are idempotent.
export async function POST(request: NextRequest) {
  await connection();

  try {
    const auth = authenticateRequest(request);
    if (!auth.authenticated) return auth.response;

    const userId = auth.session.userId;

    if (accountChanged(request, userId)) {
      return NextResponse.json({ error: "Account changed. Refresh the workspace." }, {
        status: 409, headers: PRIVATE_HEADERS,
      });
    }

    const rate = await checkRateLimit("history-write", userId);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many gallery updates. Try again shortly." }, {
        status: 429, headers: { ...getRateLimitHeaders(rate), ...PRIVATE_HEADERS },
      });
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.split(";")[0].trim().toLowerCase() !== "application/json") {
      return NextResponse.json({ error: "JSON content is required." }, {
        status: 415, headers: PRIVATE_HEADERS,
      });
    }

    const length = Number(request.headers.get("content-length") ?? 0);
    if (!Number.isSafeInteger(length) || length < 0 || length > 512 * 1024) {
      return NextResponse.json({ error: "Gallery request is too large." }, {
        status: 413, headers: PRIVATE_HEADERS,
      });
    }

    const body: unknown = await request.json().catch(() => null);
    const ids = body && typeof body === "object" && "ids" in body ? body.ids : undefined;

    if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_BATCH || !ids.every(validId)) {
      return NextResponse.json({ error: "Invalid gallery image IDs." }, {
        status: 400, headers: PRIVATE_HEADERS,
      });
    }

    const uniqueIds = [...new Set<string>(ids)];
    const redis = getRedis();
    const key = galleryKey(userId);

    if ((await redis.scard(key)) + uniqueIds.length > MAX_HIDDEN_IDS) {
      return NextResponse.json({ error: "Gallery removal limit reached." }, {
        status: 422, headers: PRIVATE_HEADERS,
      });
    }

    await redis.sadd(key, uniqueIds[0], ...uniqueIds.slice(1));

    return NextResponse.json({ success: true }, { headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json({ error: "Unable to update the gallery." }, {
      status: 500, headers: PRIVATE_HEADERS,
    });
  }
}
