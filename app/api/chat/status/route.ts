
import { NextRequest, NextResponse } from "next/server";

import { retrieveFalAgent } from "@/lib/fal-agent";
import { retrieveMockAgent } from "@/lib/mock-agent";

import {
  authenticateRequest,
  requireLiveAuthorization,
} from "@/lib/api-auth";

import {
  checkRateLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

import {
  ownsResponse,
  ownsAgentConversation,
  registerExecutionSnapshot,
} from "@/lib/conversation-security";

import type {
  ChatResponse,
  AgentStatusRequest,
} from "@/lib/types";

// Validate an identifier
function isValidId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 128
  );
}

// Validate request object
function isObject(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

// Return a standardized ownership error
function ownershipError() {
  return NextResponse.json(
    {
      error:
        "Conversation or response access denied.",
    },
    {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

// Retrieve the latest Agent execution status
export async function POST(request: NextRequest) {
  try {
    // SECURITY: Authenticate and retrieve verified session
    const auth = authenticateRequest(request);

    if (!auth.authenticated) {
      return auth.response;
    }

    const session = auth.session;

    // SECURITY: Resolve account-specific execution mode
    const mode = auth.mode;

    // SECURITY: Apply account-level status rate limit
    const statusRateLimit = await checkRateLimit(
      "status",
      session.username
    );

    if (!statusRateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many status requests. Please try again shortly.",

          retryAfter: statusRateLimit.retryAfter,
        },
        {
          status: 429,
          headers: getRateLimitHeaders(statusRateLimit),
        }
      );
    }

    let body: unknown;

    // Parse incoming JSON
    try {
      body = await request.json();

    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request." },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // Validate request structure
    if (!isObject(body)) {
      return NextResponse.json(
        { error: "Invalid request format." },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const { conversationId, responseId } = body;

    // Validate required identifiers
    if (
      !isValidId(conversationId) ||
      !isValidId(responseId)
    ) {
      return NextResponse.json(
        {
          error: "Invalid conversation or response ID.",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const statusRequest: AgentStatusRequest = {
      conversationId,
      responseId,
    };

    // SECURITY: Prevent mock IDs from reaching the live SDK
    if (
      mode === "live" &&
      responseId.startsWith("mock-")
    ) {
      return NextResponse.json(
        {
          error:
            "Mock response IDs cannot be retrieved in live mode.",

          mode: "live",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // SECURITY: Verify conversation and response ownership
    const authorized = await ownsResponse(
      session,
      conversationId,
      responseId,
      mode
    );

    if (!authorized) {
      return ownershipError();
    }

    // MOCK MODE
    if (mode === "mock") {
      const response =
        await retrieveMockAgent(statusRequest);

      // Verify returned execution identifiers
      if (
        !response.error &&
        (
          response.conversationId !== conversationId ||
          response.responseId !== responseId
        )
      ) {
        return ownershipError();
      }

      // Register the trusted mock execution snapshot
      // and synchronize pending-input state in Redis.
      if (!response.error) {
        const registered =
          await registerExecutionSnapshot(
            session,
            conversationId,
            mode,
            response
          );

        if (!registered) {
          throw new Error(
            "Unable to register mock status snapshot."
          );
        }
      }

      return NextResponse.json(response, {
        status: response.error ? 404 : 200,

        headers: {
          "Cache-Control": "no-store",
        },
      });
    }

    // LIVE MODE

    // SECURITY: Explicitly verify Live Mode authorization
    // before making any external fal SDK request.
    const liveAuthorizationError =
      requireLiveAuthorization(session);

    if (liveAuthorizationError) {
      return liveAuthorizationError;
    }

    // Retrieve the live Agent execution status
    const result = await retrieveFalAgent(responseId);

    // SECURITY: Verify returned response identifier
    if (result.responseId !== responseId) {
      return ownershipError();
    }

    // SECURITY: Verify the returned fal Agent conversation
    // matches the conversation registered in Redis.
    const agentAuthorized =
      await ownsAgentConversation(
        session,
        conversationId,
        result.conversationId,
        mode
      );

    if (!agentAuthorized) {
      return ownershipError();
    }

    // Determine a readable fallback message
    let fallbackMessage =
      "The Agent is processing your request.";

    if (result.pendingSubmission) {
      fallbackMessage =
        "Your answer was saved, but the Agent requires an input retry.";

    } else if (
      result.pendingInputs.length > 0 ||
      result.phase === "waiting_for_input"
    ) {
      fallbackMessage =
        "The Agent requires additional input.";

    } else if (result.status === "failed") {
      fallbackMessage =
        "The Agent could not complete your request.";

    } else if (result.status === "cancelled") {
      fallbackMessage =
        "The Agent execution was cancelled.";

    } else if (result.status === "incomplete") {
      fallbackMessage =
        "The Agent execution ended without fully completing.";

    } else if (result.status === "completed") {
      fallbackMessage =
        result.media.length > 0
          ? "Your creative media is ready."
          : "The Agent has completed your request.";

    } else if (result.phase === "cancelling") {
      fallbackMessage =
        "The Agent execution is being cancelled.";

    } else if (result.status === "queued") {
      fallbackMessage =
        "Your request is waiting for execution.";
    }

    // Prepare standardized response
    const response: ChatResponse = {
      message: result.text || fallbackMessage,

      media: result.media,

      conversationId,

      agentConversationId: result.conversationId,

      responseId: result.responseId,

      mode: "live",

      status: result.status,

      phase: result.phase,

      pendingInputs: result.pendingInputs,

      sequenceNumber: result.sequenceNumber,

      retryInputRequestId:
        result.pendingSubmission?.input_request_id,

      executionError: result.error
        ? "The Agent reported an execution error."
        : undefined,
    };

    // SECURITY:
    // Register the trusted live execution snapshot
    // before exposing it to the browser.
    const registered =
      await registerExecutionSnapshot(
        session,
        conversationId,
        mode,
        response
      );

    if (!registered) {
      throw new Error(
        "Unable to register live status snapshot."
      );
    }

    return NextResponse.json(response, {
      status: 200,

      headers: {
        "Cache-Control": "no-store",
      },
    });

  } catch (error) {
    console.error(
      "Agent status API error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          "Unable to retrieve the Agent execution status.",
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
