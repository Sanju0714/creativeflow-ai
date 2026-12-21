
import "server-only";
import { getRedis } from "@/lib/redis";
import type { AgentMode } from "@/lib/types";

import type {
  AgentAnswer,
  PendingInput,
} from "@/lib/types";

// Result of pending-input validation
export type InputValidationResult =
  | {
      valid: true;
    }
  | {
      valid: false;
      error: string;
    };

// Return a standardized validation error
function invalid(
  error: string
): InputValidationResult {
  return {
    valid: false,
    error,
  };
}

// Validate an answer against a trusted Agent input
export function validatePendingAnswer(
  pendingInput: PendingInput,
  answer: AgentAnswer
): InputValidationResult {

  // APPROVAL VALIDATION
  if (pendingInput.type === "approval") {
    if (answer.kind !== "approval") {
      return invalid(
        "This input requires an approval decision."
      );
    }

    const acceptedAnswers =
      pendingInput.acceptedAnswers ?? [];

    if (
      !acceptedAnswers.includes(answer.decision)
    ) {
      return invalid(
        "This approval decision is not allowed."
      );
    }

    return { valid: true };
  }

  // CLARIFICATION VALIDATION
  if (pendingInput.type === "clarification") {
    if (answer.kind !== "answers") {
      return invalid(
        "This input requires clarification answers."
      );
    }

    const questions =
      pendingInput.questions ?? [];

    if (questions.length === 0) {
      return invalid(
        "No valid clarification questions are available."
      );
    }

    // Require an answer for every question
    if (
      answer.answers.length !== questions.length
    ) {
      return invalid(
        "Please answer every clarification question."
      );
    }

    const answeredQuestions =
      new Set<string>();

    for (const submitted of answer.answers) {

      // Prevent duplicate question answers
      if (
        answeredQuestions.has(
          submitted.question_id
        )
      ) {
        return invalid(
          "Duplicate question answers are not allowed."
        );
      }

      answeredQuestions.add(
        submitted.question_id
      );

      // Find the original Agent question
      const question = questions.find(
        (item) =>
          item.id === submitted.question_id
      );

      if (!question) {
        return invalid(
          "An unknown question was submitted."
        );
      }

      const selectedOptions =
        submitted.selected_option_ids;

      const text =
        submitted.text?.trim() ?? "";

      // Prevent duplicate selected options
      if (
        new Set(selectedOptions).size !==
        selectedOptions.length
      ) {
        return invalid(
          "Duplicate options are not allowed."
        );
      }

      // Enforce single-selection questions
      if (
        !question.multiple &&
        selectedOptions.length > 1
      ) {
        return invalid(
          "This question allows only one option."
        );
      }

      // Verify every selected option
      const allowedOptions = new Set(
        question.options.map(
          (option) => option.id
        )
      );

      for (const optionId of selectedOptions) {
        if (!allowedOptions.has(optionId)) {
          return invalid(
            "An invalid option was selected."
          );
        }
      }

      // Verify whether custom text is allowed
      if (text && !question.allowText) {
        return invalid(
          "Custom text is not allowed for this question."
        );
      }

      // Require a meaningful answer
      if (
        selectedOptions.length === 0 &&
        !text
      ) {
        return invalid(
          "A clarification answer cannot be empty."
        );
      }
    }

    return { valid: true };
  }

  return invalid(
    "Unsupported pending input type."
  );
}

interface InputSession {
  username: string;
  nonce: string;
  expiresAt: number;
}

interface StoredPendingInput {
  input: PendingInput;
  sequenceNumber: number;
}

export type InputClaimResult =
  | { success: true }
  | {
      success: false;
      status: 400 | 409;
      error: string;
    };

// Calculate remaining session lifetime
function getInputTTL(
  session: InputSession
): number {
  const ttl =
    session.expiresAt -
    Math.floor(Date.now() / 1000);

  if (ttl <= 0) {
    throw new Error("Session has expired.");
  }

  return ttl;
}

// Generate a session-specific response key
function inputBaseKey(
  session: InputSession,
  conversationId: string,
  responseId: string,
  mode: AgentMode
): string {
  return [
    "creativeflow",
    "inputs",
    mode,
    session.nonce,
    encodeURIComponent(conversationId),
    encodeURIComponent(responseId),
  ].join(":");
}

// Store a trusted pending-input snapshot.
// Older snapshots cannot overwrite newer ones.
export async function storePendingInputs(
  session: InputSession,
  conversationId: string,
  responseId: string,
  mode: AgentMode,
  pendingInputs: PendingInput[],
  sequenceNumber: number
): Promise<void> {
  const redis = getRedis();

  const key = inputBaseKey(
    session,
    conversationId,
    responseId,
    mode
  );

  const ttl = getInputTTL(session);

  const snapshot = {
    sequenceNumber,
    inputs: pendingInputs.map((input) => ({
      input,
      sequenceNumber,
    })),
  };

  const script = `
    local existing = redis.call("GET", KEYS[1])

    if existing then
      local previous = cjson.decode(existing)

      if tonumber(previous.sequenceNumber)
        >= tonumber(ARGV[1]) then
        return 0
      end
    end

    redis.call(
      "SET",
      KEYS[1],
      ARGV[2],
      "EX",
      ARGV[3]
    )

    return 1
  `;

  await redis.eval(
    script,
    [key],
    [
      sequenceNumber,
      JSON.stringify(snapshot),
      ttl,
    ]
  );
}

// Validate and atomically claim a pending input
export async function claimPendingInput(
  session: InputSession,
  conversationId: string,
  responseId: string,
  inputRequestId: string,
  mode: AgentMode,
  answer: AgentAnswer
): Promise<InputClaimResult> {
  const redis = getRedis();

  const key = inputBaseKey(
    session,
    conversationId,
    responseId,
    mode
  );

  const ttl = getInputTTL(session);

  const claimKey =
    `${key}:claim:${encodeURIComponent(inputRequestId)}`;

  const snapshot = await redis.get<{
    sequenceNumber: number;
    inputs: StoredPendingInput[];
  }>(key);

  if (!snapshot) {
    return {
      success: false,
      status: 409,
      error: "No active pending input was found.",
    };
  }

  const stored = snapshot.inputs.find(
    (item) => item.input.id === inputRequestId
  );

  if (!stored) {
    return {
      success: false,
      status: 409,
      error: "This input is no longer pending.",
    };
  }

  // Validate against the original Agent request
  const validation = validatePendingAnswer(
    stored.input,
    answer
  );

  if (!validation.valid) {
    return {
      success: false,
      status: 400,
      error: validation.error,
    };
  }

  // Atomically verify the snapshot and claim the input
  const script = `
    if redis.call("EXISTS", KEYS[2]) == 1 then
      return 0
    end

    local current = redis.call("GET", KEYS[1])

    if not current then
      return -1
    end

    local snapshot = cjson.decode(current)

    if tonumber(snapshot.sequenceNumber)
      ~= tonumber(ARGV[1]) then
      return -1
    end

    local found = false

    for _, entry in ipairs(snapshot.inputs) do
      if entry.input.id == ARGV[2] then
        found = true
        break
      end
    end

    if not found then
      return -1
    end

    local result = redis.call(
      "SET",
      KEYS[2],
      "claimed",
      "NX",
      "EX",
      ARGV[3]
    )

    if result then
      return 1
    end

    return 0
  `;

  const result = await redis.eval<(string | number)[], number>(
    script,
    [key, claimKey],
    [
      snapshot.sequenceNumber,
      inputRequestId,
      ttl,
    ]
  );

  if (result === 0) {
    return {
      success: false,
      status: 409,
      error: "This input has already been submitted.",
    };
  }

  if (result !== 1) {
    return {
      success: false,
      status: 409,
      error:
        "The pending input has changed. Check the execution status.",
    };
  }

  return { success: true };
}
