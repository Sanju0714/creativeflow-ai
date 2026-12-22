import { NextRequest, NextResponse } from "next/server";

import { retrieveFalAgent } from "@/lib/fal-agent";
import { retrieveMockAgent } from "@/lib/mock-agent";
import { archiveChatResponse } from "@/lib/archive-chat-media";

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

function isValidId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 128
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

const NO_STORE = { "Cache-Control": "no-store" };

function ownershipError() {
  return NextResponse.json(
    { error: "Conversation or response access denied." },
    { status: 403, headers: NO_STORE }
  );
}

// Retrieve the latest Agent snapshot, never resubmit an execution.
export async function POST(request: NextRequest) {
  try {
    // Authenticate and resolve the account's authorized execution mode.
    const auth = authenticateRequest(request);
    if (!auth.authenticated) return auth.response;

    const session = auth.session;
    const mode = auth.mode;

    const expectedUserId = request.headers.get("X-CreativeFlow-User");
    if (expectedUserId !== null && expectedUserId !== session.userId) {
      return NextResponse.json(
        { error: "Account changed. Please refresh." },
        { status: 403, headers: NO_STORE }
      );
    }

    const statusRateLimit = await checkRateLimit("status", session.username);

    if (!statusRateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many status requests. Please try again shortly.",
          retryAfter: statusRateLimit.retryAfter,
        },
        { status: 429, headers: getRateLimitHeaders(statusRateLimit) }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request." },
        { status: 400, headers: NO_STORE }
      );
    }

    if (!isObject(body)) {
      return NextResponse.json(
        { error: "Invalid request format." },
        { status: 400, headers: NO_STORE }
      );
    }

    const { conversationId, responseId } = body;

    if (!isValidId(conversationId) || !isValidId(responseId)) {
      return NextResponse.json(
        { error: "Invalid conversation or response ID." },
        { status: 400, headers: NO_STORE }
      );
    }

    const statusRequest: AgentStatusRequest = { conversationId, responseId };

    // Do not send mock response identifiers to the live SDK.
    if (mode === "live" && responseId.startsWith("mock-")) {
      return NextResponse.json(
        {
          error: "Mock response IDs cannot be retrieved in live mode.",
          mode: "live",
        },
        { status: 400, headers: NO_STORE }
      );
    }

    // Verify the authenticated session owns the requested execution.
    const authorized = await ownsResponse(
      session, conversationId, responseId, mode
    );
    if (!authorized) return ownershipError();

    // Mock mode remains independent of fal and external generation.
    if (mode === "mock") {
      const response = await retrieveMockAgent(statusRequest);

      if (
        !response.error &&
        (
          response.conversationId !== conversationId ||
          response.responseId !== responseId
        )
      ) {
        return ownershipError();
      }

      if (!response.error) {
        const registered = await registerExecutionSnapshot(
          session, conversationId, mode, response
        );
        if (!registered) {
          throw new Error("Unable to register mock status snapshot.");
        }
      }

      return NextResponse.json(response, {
        status: response.error ? 404 : 200,
        headers: NO_STORE,
      });
    }

    // Only approved accounts may retrieve a live Agent response.
    const liveAuthorizationError = requireLiveAuthorization(session);
    if (liveAuthorizationError) return liveAuthorizationError;

    const result = await retrieveFalAgent(responseId);

    // Verify both the response identifier and Agent conversation association.
    if (result.responseId !== responseId) return ownershipError();

    const agentAuthorized = await ownsAgentConversation(
      session, conversationId, result.conversationId, mode
    );
    if (!agentAuthorized) return ownershipError();

    let fallbackMessage = "The Agent is processing your request.";

    if (result.pendingSubmission) {
      fallbackMessage =
        "Your answer was saved, but the Agent requires an input retry.";
    } else if (
      result.pendingInputs.length > 0 ||
      result.phase === "waiting_for_input"
    ) {
      fallbackMessage = "The Agent requires additional input.";
    } else if (result.status === "failed") {
      fallbackMessage = "The Agent could not complete your request.";
    } else if (result.status === "cancelled") {
      fallbackMessage = "The Agent execution was cancelled.";
    } else if (result.status === "incomplete") {
      fallbackMessage =
        "The Agent execution ended without fully completing.";
    } else if (result.status === "completed") {
      fallbackMessage = result.media.length > 0
        ? "Your creative media is ready."
        : "The Agent has completed your request.";
    } else if (result.phase === "cancelling") {
      fallbackMessage = "The Agent execution is being cancelled.";
    } else if (result.status === "queued") {
      fallbackMessage = "Your request is waiting for execution.";
    }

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
      retryInputRequestId: result.pendingSubmission?.input_request_id,
      executionError: result.error
        ? "The Agent reported an execution error."
        : undefined,
    };

    // Synchronize trusted pending-input state and ownership before exposing
    // any response or archiving media to the authenticated account.
    const registered = await registerExecutionSnapshot(
      session, conversationId, mode, response
    );
    if (!registered) {
      throw new Error("Unable to register live status snapshot.");
    }

    // Phase 18: archive completed live outputs. Repeated status calls
    // reuse existing archival references rather than regenerating images.
    const archivedResponse = await archiveChatResponse(session.userId, response);

    return NextResponse.json(archivedResponse, {
      status: 200,
      headers: NO_STORE,
    });
  } catch (error) {
    console.error(
      "Agent status API error:",
      error instanceof Error ? error.name : "Unknown error"
    );

    return NextResponse.json(
      { error: "Unable to retrieve the Agent execution status." },
      { status: 502, headers: NO_STORE }
    );
  }
}
