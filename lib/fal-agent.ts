
import { createFalClient } from "@fal-ai/client";

import type {
  MediaAsset,
  PendingInput,
  AgentAnswer,
} from "./types";

// Default authorized image generation model
const DEFAULT_IMAGE_MODEL = "fal-ai/flux/schnell";

// Initialize the fal Agent client
function getAgent() {
  const apiKey = process.env.FAL_KEY;

  if (!apiKey) {
    throw new Error("FAL_KEY is not configured.");
  }

  const fal = createFalClient({
    credentials: apiKey,
    retry: {
      maxRetries: 0,
    },
  });

  return fal.agent;
}

// Infer response type directly from the SDK
type AgentResponse = Awaited<
  ReturnType<
    ReturnType<typeof getAgent>["responses"]["create"]
  >
>;

// Extract relevant assistant response text
export function extractAssistantText(
  response: AgentResponse
): string {
  const messages = response.output.filter(
    (item) =>
      item.type === "message" &&
      item.role === "assistant"
  );

  // Preserve accumulated instructions while execution
  // is active or waiting for user input.
  if (response.status !== "completed") {
    return response.output_text;
  }

  // Do not treat pending input as a final response.
  if (
    response.pending_inputs.some(
      (input) => input.status === "pending"
    )
  ) {
    return response.output_text;
  }

  // Select the latest completed assistant message.
  for (const message of [...messages].reverse()) {
    if (
      message.type !== "message" ||
      message.status !== "completed"
    ) {
      continue;
    }

    const text = message.content
      .map((content) => {
        if (content.type === "output_text") {
          return content.text;
        }

        if (content.type === "fal.block") {
          return content.fallback_text;
        }

        return "";
      })
      .filter((text) => text.trim().length > 0)
      .join("\n\n")
      .trim();

    if (text) {
      return text;
    }
  }

  // Preserve SDK text when no separate completed
  // assistant message is available.
  return response.output_text;
}

// Extract image artifacts only
function extractMedia(
  artifacts: AgentResponse["artifacts"]
): MediaAsset[] {
  const media: MediaAsset[] = [];
  const seenUrls = new Set<string>();

  for (const artifact of artifacts) {
    for (const file of artifact.files ?? []) {
      // Version 1 supports images only
      if (!file.mime_type.startsWith("image/")) {
        continue;
      }

      if (
        !file.url ||
        !file.url.startsWith("https://") ||
        seenUrls.has(file.url)
      ) {
        continue;
      }

      seenUrls.add(file.url);

      media.push({
        type: "image",
        url: file.url,
      });
    }
  }

  return media;
}

// Extract pending clarification and approval requests
function extractPendingInputs(
  inputs: AgentResponse["pending_inputs"]
): PendingInput[] {
  return inputs
    .filter((input) => input.status === "pending")
    .map((input): PendingInput => {
      if (input.kind === "clarification") {
        return {
          id: input.id,
          type: "clarification",
          message: input.prompt,

          questions: input.questions.map(
            (question) => ({
              id: question.id,
              text: question.text,
              multiple: question.multiple,
              allowText: question.allow_text,

              options: question.options.map(
                (option) => ({
                  id: option.id,
                  label: option.label,
                  description: option.description,
                })
              ),
            })
          ),
        };
      }

      return {
        id: input.id,
        type: "approval",
        message: input.prompt,
        acceptedAnswers: input.accepted_answers,
      };
    });
}

// Convert SDK responses into our internal format
function processAgentResponse(
  response: AgentResponse
) {
  const artifacts =
    response.final_artifacts.length > 0
      ? response.final_artifacts
      : response.artifacts;

  return {
    responseId: response.id,

    conversationId:
      response.fal.conversation_id,

    status: response.status,

    phase: response.fal.phase,

    sequenceNumber:
      response.fal.sequence_number,

    text: extractAssistantText(response),

    media: extractMedia(artifacts),

    pendingInputs: extractPendingInputs(
      response.pending_inputs
    ),

    pendingSubmission:
      response.fal.pending_submission,

    error: response.error,
  };
}

// Initiate asynchronous Agent execution
export async function runFalAgent(
  message: string,
  agentConversationId?: string
) {
  const agent = getAgent();

  const response = await agent.responses.create({
    // Pass the user's actual message directly
    input: message.trim(),

    // Preserve conversational context
    ...(agentConversationId
      ? {
          conversation: agentConversationId,
        }
      : {}),

    fal: {
      on_ambiguity: "ask",

      generation_settings_overrides: {
        preferredModels: {
          "text-to-image": DEFAULT_IMAGE_MODEL,
        },

        groups: {
          "text-to-image": {
            model: DEFAULT_IMAGE_MODEL,

            fields: {
              num_images: {
                value: 1,
                sourceEndpointId: DEFAULT_IMAGE_MODEL,
                label: "Number of images",
              },
            },
          },
        },

        reviewBeforeGenerating: true,
      },
    },
  });

  return processAgentResponse(response);
}

// Submit a clarification or approval answer
export async function answerFalAgent(
  responseId: string,
  inputRequestId: string,
  answer: AgentAnswer
) {
  const agent = getAgent();

  const response = await agent.responses.answer(
    responseId,
    {
      input_request_id: inputRequestId,
      answer,
    }
  );

  return processAgentResponse(response);
}

// Retrieve the latest execution snapshot
export async function retrieveFalAgent(
  responseId: string
) {
  const agent = getAgent();

  const response =
    await agent.responses.retrieve(responseId);

  return processAgentResponse(response);
}
