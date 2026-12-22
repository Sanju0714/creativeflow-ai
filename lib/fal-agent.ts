
import "server-only";

import { createFalClient } from "@fal-ai/client";

import type {
  MediaAsset,
  PendingInput,
  AgentAnswer,
} from "./types";

import {
  getModelById,
  isModelSelection,
  type ModelSelection,
} from "./models";

import { validateImageContent } from "./image-validation";

// Initialize the complete fal client
function getFalClient() {
  const apiKey = process.env.FAL_KEY;

  if (!apiKey) {
    throw new Error("FAL_KEY is not configured.");
  }

  return createFalClient({
    credentials: apiKey,
    retry: {
      maxRetries: 0,
    },
  });
}

// Initialize the fal Agent client
function getAgent() {
  return getFalClient().agent;
}

// Infer response type directly from the SDK
type AgentResponse = Awaited<
  ReturnType<
    ReturnType<typeof getAgent>["responses"]["create"]
  >
>;

// Infer request type directly from the SDK
type AgentRequest = Parameters<
  ReturnType<typeof getAgent>["responses"]["create"]
>[0];

// Infer generation settings from the installed SDK
type GenerationOverrides = NonNullable<
  NonNullable<
    AgentRequest["fal"]
  >["generation_settings_overrides"]
>;

// Configure supported generation model preferences
function buildGenerationOverrides(
  selectedModel: ModelSelection
): GenerationOverrides {
  const overrides: GenerationOverrides = {
    reviewBeforeGenerating: true,
  };

  // Auto lets the Agent choose a suitable model
  if (selectedModel === "auto") {
    overrides.preferredModels = {
      "text-to-image": null,
    };

    overrides.groups = {
      "text-to-image": {
        model: null,
      },
    };

    return overrides;
  }

  const model = getModelById(selectedModel);

  if (!model) {
    throw new Error("Unsupported AI model.");
  }

  // Apply explicit image generation preferences
  if (model.task === "generate") {
    overrides.preferredModels = {
      "text-to-image": model.id,
    };

    overrides.groups = {
      "text-to-image": {
        model: model.id,
      },
    };
  } else {
    // Clear generation preferences for editing requests
    overrides.preferredModels = {
      "text-to-image": null,
    };

    overrides.groups = {
      "text-to-image": {
        model: null,
      },
    };
  }

  return overrides;
}

// Build the creative instruction
function buildCreativeInstruction(
  message: string,
  selectedModel: ModelSelection
): string {
  const text = message.trim();

  if (selectedModel === "auto") {
    return [
      text,
      "Generate only one image if image generation or editing is required.",
    ].join("\n\n");
  }

  const model = getModelById(selectedModel);

  if (!model) {
    throw new Error("Unsupported AI model.");
  }

  // The installed SDK does not expose a dedicated
  // image-editing model override.
  // Express editing preferences through the prompt.
  if (model.task === "edit") {
    return [
      text,
      `Please use ${model.name} (${model.id}) for image editing.`,
      "Generate only one edited image.",
      "If the requested model is unavailable, ask before using an alternative.",
    ].join("\n\n");
  }

  return [
    text,
    "Generate only one image if generation is required.",
    "If the selected model is unavailable, ask before using an alternative.",
  ].join("\n\n");
}

// Upload a validated image to fal storage
async function uploadImageToFal(
  fal: ReturnType<typeof getFalClient>,
  file: File
): Promise<string> {
  // Additional server-side validation
  const validation = await validateImageContent(file);

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Request temporary storage for the uploaded image
  const imageUrl = await fal.storage.upload(file, {
    lifecycle: {
      expiresIn: "1d",
    },
  });

  // Validate the returned storage URL
  if (
    typeof imageUrl !== "string" ||
    !imageUrl.startsWith("https://")
  ) {
    throw new Error(
      "Image upload did not return a valid URL."
    );
  }

  return imageUrl;
}

// Construct text-only or multimodal Agent input
function buildAgentInput(
  message: string,
  imageUrl?: string
): AgentRequest["input"] {
  const text = message.trim();

  // Preserve the text-only workflow
  if (!imageUrl) {
    return text;
  }

  // Send editing instructions and image together
  return [
    {
      role: "user",
      content: [
        {
          type: "input_text",
          text,
        },
        {
          type: "input_image",
          image_url: imageUrl,
        },
      ],
    },
  ];
}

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
  // is active or waiting for user input
  if (response.status !== "completed") {
    return response.output_text;
  }

  // Do not treat pending input as a final response
  if (
    response.pending_inputs.some(
      (input) => input.status === "pending"
    )
  ) {
    return response.output_text;
  }

  // Select the latest completed assistant message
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
  // assistant message is available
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
// Supports text, uploaded images and model preferences
export async function runFalAgent(
  message: string,
  agentConversationId?: string,
  imageFile?: File,
  selectedModel: ModelSelection = "auto"
) {
  // Additional server-side model validation
  if (!isModelSelection(selectedModel)) {
    throw new Error("Unsupported AI model.");
  }

  const model =
    selectedModel === "auto"
      ? undefined
      : getModelById(selectedModel);

  // Prevent generation-model selection for
  // an uploaded-image editing request
  if (imageFile && model?.task === "generate") {
    throw new Error(
      "Please select Auto or an image editing model."
    );
  }

  const fal = getFalClient();
  const agent = fal.agent;

  // Prepare the creative instruction
  const instruction = buildCreativeInstruction(
    message,
    selectedModel
  );

  // Prepare model preferences
  const generationOverrides =
    buildGenerationOverrides(selectedModel);

  // Upload only when an image is attached
  const imageUrl = imageFile
    ? await uploadImageToFal(fal, imageFile)
    : undefined;

  const response = await agent.responses.create({
    // Pass text or multimodal input
    input: buildAgentInput(
      instruction,
      imageUrl
    ),

    // Preserve conversational context
    ...(agentConversationId
      ? {
          conversation: agentConversationId,
        }
      : {}),

    fal: {
      on_ambiguity: "ask",

      generation_settings_overrides:
        generationOverrides,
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
