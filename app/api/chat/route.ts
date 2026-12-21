
import { NextRequest, NextResponse } from "next/server";

import { runMockAgent } from "@/lib/mock-agent";
import { runFalAgent } from "@/lib/fal-agent";
import { authenticateRequest } from "@/lib/api-auth";

import {
  checkRateLimit,
  checkLiveUsageLimit,
  getRateLimitHeaders,
} from "@/lib/rate-limit";

import {
  registerConversation,
  ownsConversation,
  ownsAgentConversation,
  registerExecutionSnapshot,
} from "@/lib/conversation-security";

import type {
  ChatRequest,
  ChatResponse,
} from "@/lib/types";

// Validate optional conversation IDs
function isValidConversationId(value: unknown): boolean {
  return (
    value === undefined ||
    (
      typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= 128
    )
  );
}

// Return a standardized ownership error
function ownershipError() {
  return NextResponse.json(
    {
      error:
        "Conversation access denied. Please start a new chat.",
    },
    {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

// Detect explicit requests for unsupported media
function requestsUnsupportedMedia(
  message: string
): boolean {
  const normalized = message
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  const unsupportedPatterns = [
    /\b(?:generate|create|make|produce|render)\s+(?:(?:me|us)\s+)?(?:(?:a|an|the|one|short|long|cinematic|realistic|animated|new)\s+)*(?:video|animation|audio|music|song|sound effect|voiceover|voice-over|3d model|3d asset)\b(?!\s+(?:game|poster|thumbnail|cover|logo|banner|image|illustration|artwork|concept|icon|design|still|screenshot)\b)/i,

    /\b(?:convert|turn|transform)\b.{0,120}\binto\s+(?:a\s+|an\s+)?(?:video|animation|3d model|3d asset)\b/i,

    /^(?:please\s+)?animate\s+(?:this|that|the|my|our|it)\b/i,

    /\b(?:text-to-video|image-to-video|text-to-speech|image-to-3d)\s+(?:generation|conversion)\b/i,
  ];

  return unsupportedPatterns.some(
    (pattern) => pattern.test(normalized)
  );
}

// Handle incoming chat requests
export async function POST(request: NextRequest) {
  try {
    // Authenticate and retrieve verified session
    const auth = authenticateRequest(request);

    if (!auth.authenticated) {
      return auth.response;
    }

    const session = auth.session;

    // SECURITY: Apply account-level chat rate limit
    const chatRateLimit = await checkRateLimit(
      "chat",
      session.username
    );

    if (!chatRateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many chat requests. Please try again shortly.",
          retryAfter: chatRateLimit.retryAfter,
        },
        {
          status: 429,
          headers: getRateLimitHeaders(chatRateLimit),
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
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Invalid request format." },
        { status: 400 }
      );
    }

    const {
      message,
      conversationId,
      agentConversationId,
    } = body as Record<string, unknown>;

    // Validate user message
    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      return NextResponse.json(
        { error: "Please enter a valid message." },
        { status: 400 }
      );
    }

    if (message.length > 4000) {
      return NextResponse.json(
        {
          error:
            "Message must not exceed 4000 characters.",
        },
        { status: 400 }
      );
    }

    // Validate conversation identifiers
    if (!isValidConversationId(conversationId)) {
      return NextResponse.json(
        { error: "Invalid conversation ID." },
        { status: 400 }
      );
    }

    if (!isValidConversationId(agentConversationId)) {
      return NextResponse.json(
        { error: "Invalid agent conversation ID." },
        { status: 400 }
      );
    }

    const localConversationId =
      typeof conversationId === "string"
        ? conversationId
        : crypto.randomUUID();

    const chatRequest: ChatRequest = {
      message: message.trim(),

      conversationId: localConversationId,

      agentConversationId:
        typeof agentConversationId === "string"
          ? agentConversationId
          : undefined,
    };

    // Read execution mode
    const mode = process.env.AGENT_MODE ?? "mock";

    if (mode !== "mock" && mode !== "live") {
      console.error("Invalid AGENT_MODE configuration.");

      return NextResponse.json(
        { error: "Invalid server configuration." },
        { status: 500 }
      );
    }

    // Version 1 supports image generation and editing only
    if (requestsUnsupportedMedia(chatRequest.message)) {
      return NextResponse.json(
        {
          error:
            "CreativeFlow AI Version 1 supports image generation and image editing only. Video, audio and 3D generation are planned for Version 2. Please describe an image you would like to create or edit.",
          mode,
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // Prevent mock conversation IDs reaching fal
    if (
      mode === "live" &&
      chatRequest.agentConversationId?.startsWith("mock-")
    ) {
      return NextResponse.json(
        {
          error:
            "Mock Agent conversations cannot be used in live mode.",
          mode: "live",
        },
        { status: 400 }
      );
    }

    // SECURITY: Register or verify conversation ownership
    if (chatRequest.agentConversationId) {
      const authorized = await ownsAgentConversation(
        session,
        localConversationId,
        chatRequest.agentConversationId,
        mode
      );

      if (!authorized) {
        return ownershipError();
      }
    } else {
      const registered = await registerConversation(
        session,
        localConversationId,
        mode
      );

      if (!registered) {
        if (mode === "mock") {
          const authorized = await ownsConversation(
            session,
            localConversationId,
            mode
          );

          if (!authorized) {
            return ownershipError();
          }
        } else {
          return NextResponse.json(
            {
              error:
                "Unable to start this conversation. Please start a new chat.",
            },
            {
              status: 409,
              headers: {
                "Cache-Control": "no-store",
              },
            }
          );
        }
      }
    }

    // MOCK MODE
    if (mode === "mock") {
      const response = await runMockAgent(chatRequest);

      // Register trusted execution identifiers
      if (!response.error) {
        const registered =
          await registerExecutionSnapshot(
            session,
            localConversationId,
            mode,
            response
          );

        if (!registered) {
          throw new Error(
            "Unable to register mock execution ownership."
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

    // SECURITY: Enforce global live request allowance
    const liveUsageLimit = await checkLiveUsageLimit(
      "live-chat"
    );

    if (!liveUsageLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "The daily Live Mode request limit has been reached. Please try again later.",
          retryAfter: liveUsageLimit.retryAfter,
          mode: "live",
        },
        {
          status: 429,
          headers: getRateLimitHeaders(liveUsageLimit),
        }
      );
    }

    // Execute the fal Agent only after security checks
    const result = await runFalAgent(
      chatRequest.message,
      chatRequest.agentConversationId
    );

    let fallbackMessage =
      "Your creative request has been accepted.";

    if (result.pendingSubmission) {
      fallbackMessage =
        "The Agent requires an input retry.";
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
          ? "Your creative image is ready."
          : "The Agent has completed your request.";
    } else if (result.phase === "cancelling") {
      fallbackMessage =
        "The Agent execution is being cancelled.";
    } else if (result.status === "queued") {
      fallbackMessage =
        "Your request is waiting for execution.";
    } else if (result.status === "in_progress") {
      fallbackMessage =
        "The Agent is processing your creative request.";
    }

    // Prepare standardized execution snapshot
    const response: ChatResponse = {
      message: result.text || fallbackMessage,

      media: result.media,

      conversationId: localConversationId,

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

    // SECURITY: Register trusted Agent execution identifiers
    const registered =
      await registerExecutionSnapshot(
        session,
        localConversationId,
        mode,
        response
      );

    if (!registered) {
      throw new Error(
        "Unable to register live execution ownership."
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
      "Chat API error:",
      error instanceof Error
        ? error.name
        : "Unknown error"
    );

    return NextResponse.json(
      {
        error:
          "Unable to confirm your request. Check before submitting again.",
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
