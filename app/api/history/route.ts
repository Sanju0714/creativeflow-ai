import "server-only";

import {
  connection,
  NextRequest,
  NextResponse,
} from "next/server";

import { authenticateRequest } from "@/lib/api-auth";

import {
  listSavedConversations,
  saveConversation,
} from "@/lib/chat-history";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

import {
  validateHistoryInput,
  MAX_HISTORY_REQUEST_BYTES,
} from "@/lib/history-validation";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};

// Protect against requests from an outdated account context.
function accountChanged(
  request: NextRequest,
  userId: string
): boolean {
  const expectedUserId = request.headers.get(
    "X-CreativeFlow-User"
  );

  return (
    expectedUserId !== null &&
    expectedUserId !== userId
  );
}

// Read JSON while enforcing an actual byte limit.
async function readBoundedJson(
  request: NextRequest
): Promise<
  | {
      success: true;
      data: unknown;
    }
  | {
      success: false;
      status: number;
      error: string;
    }
> {
  const contentType =
    request.headers.get("content-type") ?? "";

  if (
    contentType.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    return {
      success: false,
      status: 415,
      error: "JSON content is required.",
    };
  }

  const declaredLength =
    request.headers.get("content-length");

  if (declaredLength !== null) {
    const length = Number(declaredLength);

    if (
      !Number.isSafeInteger(length) ||
      length < 0
    ) {
      return {
        success: false,
        status: 400,
        error: "Invalid request size.",
      };
    }

    if (length > MAX_HISTORY_REQUEST_BYTES) {
      return {
        success: false,
        status: 413,
        error: "Conversation request is too large.",
      };
    }
  }

  if (!request.body) {
    return {
      success: false,
      status: 400,
      error: "Request body is required.",
    };
  }

  const reader = request.body.getReader();

  const chunks: Uint8Array[] = [];

  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_HISTORY_REQUEST_BYTES) {
        await reader.cancel();

        return {
          success: false,
          status: 413,
          error: "Conversation request is too large.",
        };
      }

      chunks.push(value);
    }

    const body = Buffer.concat(chunks);

    const text = new TextDecoder(
      "utf-8",
      { fatal: true }
    ).decode(body);

    const data: unknown = JSON.parse(text);

    return {
      success: true,
      data,
    };
  } catch {
    return {
      success: false,
      status: 400,
      error: "Invalid JSON request.",
    };
  } finally {
    reader.releaseLock();
  }
}

// GET /api/history
// List conversations belonging to the verified account.
export async function GET(request: NextRequest) {
  await connection();

  try {
    const auth = authenticateRequest(request);

    if (!auth.authenticated) {
      return auth.response;
    }

    // Use the verified account ID, not the session nonce.
    const identity = {
      userId: auth.session.userId,
    };

    // Reject requests from an outdated account context.
    if (accountChanged(request, identity.userId)) {
      return NextResponse.json(
        {
          error: "Account changed. Please refresh.",
        },
        {
          status: 403,
          headers: PRIVATE_HEADERS,
        }
      );
    }

    // Apply account-level rate limiting.
    const rateLimit = await checkRateLimit(
      "history-read",
      identity.userId
    );

    const headers = {
      ...getRateLimitHeaders(rateLimit),
      ...PRIVATE_HEADERS,
    };

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many history requests.",
        },
        {
          status: 429,
          headers,
        }
      );
    }

    // Retrieve only conversations owned by this account.
    const conversations =
      await listSavedConversations(identity);

    return NextResponse.json(
      {
        conversations,
      },
      {
        status: 200,
        headers,
      }
    );
  } catch (error) {
    console.error(
      "History listing error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error: "Unable to retrieve chat history.",
      },
      {
        status: 500,
        headers: PRIVATE_HEADERS,
      }
    );
  }
}

// POST /api/history
// Create or update an account-specific conversation.
export async function POST(request: NextRequest) {
  await connection();

  try {
    // Verify session and request origin.
    const auth = authenticateRequest(request);

    if (!auth.authenticated) {
      return auth.response;
    }

    // Never trust a userId supplied in the request body.
    const identity = {
      userId: auth.session.userId,
    };

    // Prevent delayed automatic saves after account changes.
    if (accountChanged(request, identity.userId)) {
      return NextResponse.json(
        {
          error: "Account changed. Please refresh.",
        },
        {
          status: 403,
          headers: PRIVATE_HEADERS,
        }
      );
    }

    // Apply account-level history write limits.
    const rateLimit = await checkRateLimit(
      "history-write",
      identity.userId
    );

    const headers = {
      ...getRateLimitHeaders(rateLimit),
      ...PRIVATE_HEADERS,
    };

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many history save requests.",
        },
        {
          status: 429,
          headers,
        }
      );
    }

    // Read and validate the request size.
    const body = await readBoundedJson(request);

    if (!body.success) {
      return NextResponse.json(
        {
          error: body.error,
        },
        {
          status: body.status,
          headers,
        }
      );
    }

    // Phase 18:
    // Validate transcript metadata and ensure any persistent
    // image storage references belong to the verified account.
    //
    // Temporary preview URLs, raw image bytes, pending inputs
    // and external media URLs are excluded from persistence.
    const validation = validateHistoryInput(
      body.data,
      auth.mode,
      identity.userId
    );

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: validation.error,
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Atomic Redis operation with revision protection.
    const result = await saveConversation(
      identity,
      validation.data
    );

    if (!result.success) {
      // Prevent stale updates from overwriting newer history.
      if (result.reason === "conflict") {
        return NextResponse.json(
          {
            error:
              "Conversation has changed. Reload before saving.",
            code: "REVISION_CONFLICT",
          },
          {
            status: 409,
            headers,
          }
        );
      }

      // Enforce account conversation storage limits.
      if (result.reason === "limit") {
        return NextResponse.json(
          {
            error:
              "Conversation storage limit reached.",
            code: "STORAGE_LIMIT",
          },
          {
            status: 422,
            headers,
          }
        );
      }

      return NextResponse.json(
        {
          error: "Invalid conversation.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    // Return the exact committed conversation and revision.
    return NextResponse.json(
      {
        conversation: result.conversation,
      },
      {
        status:
          validation.data.expectedRevision === 0
            ? 201
            : 200,

        headers,
      }
    );
  } catch (error) {
    console.error(
      "History save error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error: "Unable to save conversation.",
      },
      {
        status: 500,
        headers: PRIVATE_HEADERS,
      }
    );
  }
}