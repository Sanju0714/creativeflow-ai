
import "server-only";

import {
  connection,
  NextRequest,
  NextResponse,
} from "next/server";

import { authenticateRequest } from "@/lib/api-auth";

import {
  getSavedConversation,
} from "@/lib/chat-history";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

// GET /api/history/[id]
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  await connection();

  try {
    const auth = authenticateRequest(request);

    if (!auth.authenticated) {
      return auth.response;
    }

    const identity = {
      userId: auth.session.userId,
    };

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

    const { id } = await context.params;

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
      return NextResponse.json(
        {
          error: "Invalid conversation ID.",
        },
        {
          status: 400,
          headers,
        }
      );
    }

    const conversation =
      await getSavedConversation(identity, id);

    if (!conversation) {
      return NextResponse.json(
        {
          error: "Conversation not found.",
        },
        {
          status: 404,
          headers,
        }
      );
    }

    return NextResponse.json(
      {
        conversation,
      },
      {
        status: 200,
        headers,
      }
    );
  } catch (error) {
    console.error(
      "History retrieval error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error: "Unable to retrieve conversation.",
      },
      {
        status: 500,
        headers: PRIVATE_HEADERS,
      }
    );
  }
}
