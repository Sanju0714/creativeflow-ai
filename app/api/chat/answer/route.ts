import { NextRequest, NextResponse } from "next/server";

import { answerFalAgent } from "@/lib/fal-agent";
import { runMockAgentAnswer } from "@/lib/mock-agent";
import {
  authenticateRequest,
  requireLiveAuthorization,
} from "@/lib/api-auth";
import { claimPendingInput } from "@/lib/input-security";
import { archiveChatResponse } from "@/lib/archive-chat-media";

import {
  checkRateLimit,
  checkLiveUsageLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

import {
  ownsResponse,
  registerExecutionSnapshot,
} from "@/lib/conversation-security";

import type {
  AgentAnswer,
  AgentAnswerRequest,
  ChatResponse,
} from "@/lib/types";

// Validate an identifier
function isValidId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 128
  );
}

// Validate an object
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

// Validate the Agent answer structure
function isValidAnswer(
  value: unknown
): value is AgentAnswer {
  if (!isObject(value)) {
    return false;
  }

  // Validate approval decisions
  if (value.kind === "approval") {
    return (
      value.decision === "approve" ||
      value.decision === "reject"
    );
  }

  // Validate clarification answers
  if (value.kind === "answers") {
    if (
      !Array.isArray(value.answers) ||
      value.answers.length === 0 ||
      value.answers.length > 50
    ) {
      return false;
    }

    const questionIds = new Set<string>();

    for (const answer of value.answers) {
      if (!isObject(answer)) {
        return false;
      }

      if (!isValidId(answer.question_id)) {
        return false;
      }

      // Prevent duplicate question answers
      if (questionIds.has(answer.question_id)) {
        return false;
      }

      questionIds.add(answer.question_id);

      // Validate selected options
      if (
        !Array.isArray(answer.selected_option_ids) ||
        answer.selected_option_ids.length > 50 ||
        !answer.selected_option_ids.every(isValidId)
      ) {
        return false;
      }

      // Prevent duplicate selected options
      if (
        new Set(answer.selected_option_ids).size !==
        answer.selected_option_ids.length
      ) {
        return false;
      }

      // Validate optional text
      if (
        answer.text !== undefined &&
        (
          typeof answer.text !== "string" ||
          answer.text.length > 4000
        )
      ) {
        return false;
      }

      // Require at least one meaningful answer
      if (
        answer.selected_option_ids.length === 0 &&
        (
          typeof answer.text !== "string" ||
          !answer.text.trim()
        )
      ) {
        return false;
      }
    }

    return true;
  }

  return false;
}

// Handle Agent answer requests
export async function POST(request: NextRequest) {
  try {
    // SECURITY LAYER 1:
    // Authenticate and retrieve verified session
    const auth = authenticateRequest(request);

    if (!auth.authenticated) {
      return auth.response;
    }

    const session = auth.session;
    const mode = auth.mode;

    // Reject submissions from a stale account context.
    const expectedUserId = request.headers.get("X-CreativeFlow-User");
    if (expectedUserId !== null && expectedUserId !== session.userId) {
      return NextResponse.json(
        { error: "Account changed. Please refresh." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    // SECURITY: Account-level answer rate limit
    const answerRateLimit = await checkRateLimit(
      "answer",
      session.username
    );

    if (!answerRateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many answer requests. Please try again shortly.",
          retryAfter: answerRateLimit.retryAfter,
        },
        {
          status: 429,
          headers: getRateLimitHeaders(answerRateLimit),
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
        { status: 400 }
      );
    }

    // Validate request structure
    if (!isObject(body)) {
      return NextResponse.json(
        { error: "Invalid request format." },
        { status: 400 }
      );
    }

    const {
      conversationId,
      responseId,
      inputRequestId,
      answer,
    } = body;

    // Validate required identifiers
    if (
      !isValidId(conversationId) ||
      !isValidId(responseId) ||
      !isValidId(inputRequestId)
    ) {
      return NextResponse.json(
        { error: "Invalid conversation or request ID." },
        { status: 400 }
      );
    }

    // SECURITY LAYER 2:
    // Validate submitted answer structure
    if (!isValidAnswer(answer)) {
      return NextResponse.json(
        { error: "Invalid Agent answer." },
        { status: 400 }
      );
    }

    // Prepare standardized answer request
    const answerRequest: AgentAnswerRequest = {
      conversationId,
      responseId,
      inputRequestId,
      answer,
    };

    // Enforce Live Mode authorization before quota or input claims.
    if (mode === "live") {
      const authorizationError = requireLiveAuthorization(session);
      if (authorizationError) return authorizationError;
    }

    // Prevent simulated IDs reaching fal
    if (
      mode === "live" &&
      (
        responseId.startsWith("mock-") ||
        inputRequestId.startsWith("mock-")
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Mock Agent requests cannot be submitted in live mode.",
          mode: "live",
        },
        { status: 400 }
      );
    }

    // SECURITY LAYER 3:
    // Verify conversation and response ownership
    const authorized = await ownsResponse(
      session,
      conversationId,
      responseId,
      mode
    );

    if (!authorized) {
      return ownershipError();
    }

    // SECURITY: Reserve live approval allowance before claiming input.
    // A denied quota must not consume the pending-input claim.
    if (
      mode === "live" &&
      answer.kind === "approval" &&
      answer.decision === "approve"
    ) {
      const liveApprovalLimit = await checkLiveUsageLimit(
        "live-approval"
      );

      if (!liveApprovalLimit.allowed) {
        return NextResponse.json(
          {
            error: "The daily Live Mode approval limit has been reached. Please try again later.",
            retryAfter: liveApprovalLimit.retryAfter,
            mode: "live",
          },
          {
            status: 429,
            headers: getRateLimitHeaders(liveApprovalLimit),
          }
        );
      }
    }

    // SECURITY LAYER 4:
    // Verify genuine pending input,
    // validate the answer against Agent requirements,
    // and atomically prevent duplicate submissions.
    const claim = await claimPendingInput(
      session,
      conversationId,
      responseId,
      inputRequestId,
      mode,
      answer
    );

    if (!claim.success) {
      return NextResponse.json(
        {
          error: claim.error,
        },
        {
          status: claim.status,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // IMPORTANT:
    // The input has now been claimed.
    // Do not automatically release the claim
    // if execution fails, because the Agent
    // may already have accepted the request.

    // MOCK MODE
    if (mode === "mock") {
      const response = await runMockAgentAnswer(
        answerRequest
      );

      // Register any newly returned execution identifiers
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
            "Unable to register mock answer ownership."
          );
        }
      }

      return NextResponse.json(response, {
        status: response.error ? 400 : 200,

        headers: {
          "Cache-Control": "no-store",
        },
      });
    }

    // LIVE MODE
    // Submit the validated and claimed Agent answer
    const result = await answerFalAgent(
      responseId,
      inputRequestId,
      answer
    );

    // Determine appropriate fallback message
    let fallbackMessage =
      "Your answer has been submitted.";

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
    } else if (result.status === "in_progress") {
      fallbackMessage =
        "The Agent is processing your answer.";
    }

    // Prepare standardized execution snapshot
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

    // SECURITY LAYER 5:
    // Register trusted execution identifiers
    // and synchronize the latest pending-input state.
    const registered =
      await registerExecutionSnapshot(
        session,
        conversationId,
        mode,
        response
      );

    if (!registered) {
      throw new Error(
        "Unable to register live answer ownership."
      );
    }

    // Archive completed live images only after trusted execution registration.
    // Do not retry Agent execution if image archival fails.
    const archivedResponse = await archiveChatResponse(
      session.userId,
      response
    );

    return NextResponse.json(archivedResponse, {
      status: 200,

      headers: {
        "Cache-Control": "no-store",
      },
    });

  } catch (error) {
    console.error(
      "Agent answer API error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          "Unable to confirm your answer. Check the execution status before resubmitting.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
