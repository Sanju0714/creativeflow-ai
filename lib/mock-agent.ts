import "server-only";
import { getRedis } from "@/lib/redis";
import { validatePendingAnswer } from "@/lib/input-security";

import { getModelById, isModelSelection, type ModelSelection } from "./models";

import type {
  AgentQuestion,
  ChatRequest,
  ChatResponse,
  AgentAnswerRequest,
  MediaAsset,
  AgentStatusRequest,
} from "./types";

// Reusable mock image
const mockImage: MediaAsset = {
  type: "image",
  url: "/mock/sample-image.svg",
  model: "Mock Image Preview",
};

// Label the requested preference, never an actual executed model.
function withModel(response: ChatResponse, selectedModel: ModelSelection): ChatResponse {
  const name = selectedModel === "auto" ? "Auto" : getModelById(selectedModel)?.name ?? selectedModel;
  return {
    ...response,
    selectedModel,
    message: `${response.message}\n\nRequested model: ${name} (simulation only).`,
  };
}

// Durable mock state shared across server instances.
const MOCK_TTL = 600;
type MockRun = { startedAt: number; queued: boolean; final: ChatResponse };

function mockKey(responseId: string): string {
  return `creativeflow:mock:${encodeURIComponent(responseId)}`;
}

async function saveMock(run: MockRun): Promise<void> {
  if (!run.final.responseId) throw new Error("Missing mock response ID.");
  await getRedis().set(mockKey(run.final.responseId), run, { ex: MOCK_TTL });
}

async function saveSnapshot(final: ChatResponse): Promise<ChatResponse> {
  await saveMock({ startedAt: Date.now(), queued: false, final });
  return final;
}

async function queueMock(final: ChatResponse): Promise<ChatResponse> {
  const responseId = `mock-run-${crypto.randomUUID()}`;
  await saveMock({ startedAt: Date.now(), queued: true, final: {
    ...final, responseId, phase: "finished", sequenceNumber: 3,
    status: final.status ?? "completed", pendingInputs: [],
  } });
  return {
    message: "Mock Mode: Your request is queued.",
    conversationId: final.conversationId, responseId,
    selectedModel: final.selectedModel,
    mode: "mock", status: "queued", phase: "queued",
    sequenceNumber: 1, pendingInputs: [],
  };
}

export async function retrieveMockAgent(
  request: AgentStatusRequest
): Promise<ChatResponse> {
  const run = await getRedis().get<MockRun>(mockKey(request.responseId));
  if (!run || run.final.conversationId !== request.conversationId ||
      Date.now() - run.startedAt >= MOCK_TTL * 1000) {
    return { message: "Mock execution unavailable.", mode: "mock",
      error: "Mock execution not found or expired." };
  }
  if (!run.queued) return run.final;
  const elapsed = Date.now() - run.startedAt;
  if (elapsed >= 6500) return run.final;
  const queued = elapsed < 1500;
  return {
    message: queued ? "Mock Mode: Your request is queued." :
      "Mock Mode: Simulating creative processing.",
    conversationId: request.conversationId, responseId: request.responseId,
    selectedModel: run.final.selectedModel,
    mode: "mock", status: queued ? "queued" : "in_progress",
    phase: queued ? "queued" : "running", sequenceNumber: queued ? 1 : 2,
    pendingInputs: [],
  };
}

// Simulate processing latency
async function simulateDelay() {
  await new Promise((resolve) =>
    setTimeout(resolve, 800)
  );
}

// Deterministic demo questions; Live Mode uses the SDK's actual questions.
function mockQuestions(prompt: string): AgentQuestion[] {
  const explicit = /\bclarification\b/.test(prompt);
  const vague = /^(?:(?:please|can you)\s+)?(?:create|generate|design|make|draw)\s+(?:me\s+)?(?:a|an|the)?\s*(?:poster|logo|product (?:image|photo|photograph)|landscape|image|picture)(?:\s+for (?:my|a) business)?[.!?\s]*$/.test(prompt);
  if (!explicit && !vague) return [];
  const question = (id: string, text: string, labels: string[]): AgentQuestion => ({
    id, text, multiple: false, allowText: true,
    options: labels.map((label, i) => ({ id: `${id}-${i + 1}`, label })),
  });
  if (/\bposter\b/.test(prompt)) return [
    question("purpose", "What is the poster for?", ["Advertisement", "Event", "Announcement"]),
    question("audience", "Who is the intended audience?", []),
  ];
  if (/\blogo\b/.test(prompt)) return [
    question("brand", "What is your brand name?", []),
    question("style", "Which logo style do you prefer?", ["Minimal", "Bold", "Classic"]),
  ];
  if (/\b(?:product|perfume|mug)\b/.test(prompt)) return [
    question("product", "Which product should be featured?", []),
    question("presentation", "How should the product be presented?", ["Studio lighting", "Lifestyle scene", "Premium editorial"]),
  ];
  if (/\blandscape\b/.test(prompt)) return [
    question("scenery", "Which scenery do you prefer?", ["Mountains", "Forest", "Coast"]),
    question("atmosphere", "What atmosphere should it have?", ["Sunrise", "Daylight", "Misty"]),
  ];
  return [
    question("subject", "What should the image show?", []),
    question("style", "Which visual style do you prefer?", ["Photorealistic", "Illustration", "Minimal"]),
  ];
}

// Simulate an Agent response without external APIs
export async function runMockAgent(
  request: ChatRequest,
  hasImageAttachment = false
): Promise<ChatResponse> {
  const message = request.message.trim();
  const prompt = message.toLowerCase();

  const conversationId =
    request.conversationId ?? crypto.randomUUID();

  const selectedModel = request.selectedModel ?? "auto";
  if (!isModelSelection(selectedModel)) {
    return { message: "Invalid model selection.", mode: "mock", error: "Unsupported AI model." };
  }
  if (hasImageAttachment && selectedModel !== "auto" && getModelById(selectedModel)?.task !== "edit") {
    return { message: "Invalid model for image editing.", mode: "mock", error: "Please select Auto or an image editing model." };
  }
  const save = (response: ChatResponse) => saveSnapshot(withModel(response, selectedModel));
  const queue = (response: ChatResponse) => queueMock(withModel(response, selectedModel));

  await simulateDelay();

  // Explicit test trigger for a simulated execution failure.
  if (/\bsimulate failure\b/.test(prompt)) {
    return queue({
      message: "Mock Mode: Simulated generation failure.",
      conversationId, mode: "mock", status: "failed",
      executionError: "Simulated execution failure. No API call was made.",
    });
  }

  // Uploaded-image editing always requires simulated approval.
  // Only a boolean is received: no original image bytes or URL are stored.
  if (hasImageAttachment) {
    return save({
      message:
        "Mock Mode: Your image attachment and editing instruction have been received.\n\n" +
        `Requested changes: ${message}\n\n` +
        "Please approve or reject the simulated edit. Your original image will not be uploaded to fal.",
      conversationId,
      responseId: `mock-approval-${crypto.randomUUID()}`,
      mode: "mock",
      status: "in_progress",
      phase: "waiting_for_input",
      sequenceNumber: 1,
      pendingInputs: [{
        id: "mock-approval-input",
        type: "approval",
        message:
          "Proceed with simulated image editing? A static sample will be displayed; no actual image editing will occur.",
        acceptedAnswers: ["approve", "reject"],
      }],
    });
  }

  const questions = mockQuestions(prompt);
  if (questions.length > 0) {
    return save({
      message: "Mock Mode: Please clarify your creative request.",
      conversationId,
      responseId: `mock-clarification-${crypto.randomUUID()}`,
      mode: "mock",
      status: "in_progress",
      phase: "waiting_for_input",
      sequenceNumber: 1,
      pendingInputs: [{
        id: "mock-clarification-input",
        type: "clarification",
        message: "These are simulated questions based on your prompt.",
        questions,
      }],
    });
  }

  // Direct approval request (before ordinary generation or refinement).
  // Clarification takes precedence when both are requested.
  const requestsApproval =
    /\b(?:ask|request|require|wait)\b[^.!?\n]{0,100}\b(?:approval|permission|confirmation)\b/.test(prompt) ||
    /\b(?:approval|permission|confirmation)\s+(?:before|first)\b/.test(prompt);

  if (requestsApproval) {
    return save({
      message:
        "Mock Mode: Your creative request is ready for review.\n\n" +
        `Requested creation: ${message}\n\n` +
        "Please approve or reject before the simulated execution begins.",
      conversationId,
      responseId: `mock-approval-${crypto.randomUUID()}`,
      mode: "mock",
      status: "in_progress",
      phase: "waiting_for_input",
      sequenceNumber: 1,
      pendingInputs: [
        {
          id: "mock-approval-input",
          type: "approval",
          message:
            "Shall I proceed with the simulated image generation? " +
            "This will display a static sample without using API credits.",
          acceptedAnswers: ["approve", "reject"],
        },
      ],
    });
  }

  // Image refinement request
  if (
    /\b(edit|refine|modify|enhance|change|improve)\b/.test(prompt)
  ) {
    return queue({
      message:
        "Mock Mode: Your refinement request has been received.\n\n" +
        `Requested changes: ${message}\n\n` +
        "The image below is a static sample. No actual refinement has been performed.",

      media: [mockImage],

      conversationId,
      mode: "mock",
    });
  }

  // Image generation request
  if (
    /\b(image|picture|artwork|illustration|photo|generate|create|design|draw|poster|logo|landscape)\b/.test(prompt)
  ) {
    return queue({
      message:
        "Mock Mode: Your creative image request has been received.\n\n" +
        `Prompt: ${message}\n\n` +
        "Below is a static sample image for testing the media preview functionality. No AI image has been generated.",

      media: [mockImage],

      conversationId,
      mode: "mock",
    });
  }

  // General conversation
  return withModel({
    message:
      "Mock Mode: I can help you explore creative ideas, " +
      "generate images and refine existing images.\n\n" +
      `Your request: ${message}`,

    conversationId,
    mode: "mock",
    status: "completed",
    phase: "finished",
  }, selectedModel);
}

// Simulate clarification and approval answers
export async function runMockAgentAnswer(
  request: AgentAnswerRequest
): Promise<ChatResponse> {
  const {
    conversationId,
    responseId,
    inputRequestId,
    answer,
  } = request;

  await simulateDelay();

  // Retrieve the genuine pending request, never trust an ID prefix alone.
  const current = await retrieveMockAgent({ conversationId, responseId });
  const pending = current.pendingInputs?.find((item) => item.id === inputRequestId);
  if (current.error || current.phase !== "waiting_for_input" || !pending ||
      !validatePendingAnswer(pending, answer).valid) {
    return { message: "Invalid mock Agent request.", mode: "mock", conversationId,
      error: "The simulated input request or answer is invalid or expired." };
  }

  const selectedModel = current.selectedModel ?? "auto";

  // Close the old snapshot before creating a new workflow response.
  async function closeInput(status: "completed" | "cancelled", message: string) {
    return saveSnapshot(withModel({ ...current, message, status, phase: "finished",
      sequenceNumber: (current.sequenceNumber ?? 1) + 1, pendingInputs: [] }, selectedModel));
  }

  if (pending.type === "clarification" && answer.kind === "answers") {
    // Summarize the user's preferences
    const summary = answer.answers
      .map((item) => {
        const options =
          item.selected_option_ids.map((id) =>
            pending.questions?.find((q) => q.id === item.question_id)?.options.find((option) => option.id === id)?.label ?? id
          ).join(", ");

        const text = item.text?.trim();

        return (
          `${item.question_id}: ` +
          ([options, text].filter(Boolean).join(" — ") ||
            "Not specified")
        );
      })
      .join("\n");

    // Return a simulated approval request
    await closeInput("completed", "Mock clarification received.");
    return saveSnapshot(withModel({
      message:
        "Mock Mode: Thank you. Your preferences have been received.\n\n" +
        `${summary}\n\n` +
        "Please review and approve the simulated generation.",

      conversationId,

      responseId: `mock-approval-${crypto.randomUUID()}`,

      mode: "mock",

      status: "in_progress",

      phase: "waiting_for_input",
      sequenceNumber: 1,

      pendingInputs: [
        {
          id: "mock-approval-input",

          type: "approval",

          message:
            "Shall I proceed with the simulated image generation? " +
            "This will display a static sample without using API credits.",

          acceptedAnswers: ["approve", "reject"],
        },
      ],
    }, selectedModel));
  }

  // Process simulated approval decisions
  if (
    pending.type === "approval" &&
    answer.kind === "approval"
  ) {
    // User approved generation
    if (answer.decision === "approve") {
      await closeInput("completed", "Mock approval received.");
      return queueMock(withModel({
        message:
          "Mock Mode: Your approval has been received.\n\n" +
          "The simulated creative workflow is complete. " +
          "Below is a static sample image. No actual AI image generation or editing has been performed.",

        media: [mockImage],

        conversationId,

        responseId,

        mode: "mock",

        status: "completed",

        phase: "finished",

        pendingInputs: [],
      }, selectedModel));
    }

    // User rejected generation
    if (answer.decision === "reject") {
      return closeInput("cancelled",
        "Mock Mode: You rejected the proposed generation. No media has been generated.");
    }
  }

  // Reject unsupported mock requests
  return {
    message: "Invalid mock Agent request.",

    error:
      "The simulated input request or answer is invalid.",

    conversationId,

    mode: "mock",
  };
}
