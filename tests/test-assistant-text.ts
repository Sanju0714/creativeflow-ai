
import assert from "node:assert/strict";

import { extractAssistantText } from "../lib/fal-agent";

type TestResponse = Parameters<
  typeof extractAssistantText
>[0];

// Create a simulated assistant message
function createMessage(
  id: string,
  text: string
) {
  return {
    id,
    type: "message",
    role: "assistant",
    status: "completed",
    content: [
      {
        type: "output_text",
        text,
        annotations: [],
      },
    ],
  };
}

// Create a simulated SDK response
function createResponse(
  status: string,
  outputText: string,
  messages: ReturnType<typeof createMessage>[],
  pendingInputs: unknown[] = []
): TestResponse {
  return {
    status,
    output_text: outputText,
    output: messages,
    pending_inputs: pendingInputs,
  } as unknown as TestResponse;
}

let passed = 0;
let failed = 0;

// Execute an individual test
function runTest(
  name: string,
  response: TestResponse,
  expected: string
) {
  try {
    const actual = extractAssistantText(response);

    assert.equal(actual, expected);

    console.log(`PASS: ${name}`);

    passed++;
  } catch (error) {
    console.error(`FAIL: ${name}`);
    console.error(error);

    failed++;
  }
}

console.log("\nCreativeFlow AI");
console.log("Assistant Text Extraction Tests");
console.log("--------------------------------");

// Test 1: Waiting for clarification
runTest(
  "Waiting for clarification",
  createResponse(
    "in_progress",
    "Which visual style would you prefer?",
    [
      createMessage(
        "message-1",
        "Which visual style would you prefer?"
      ),
    ],
    [
      {
        id: "clarification-1",
        kind: "clarification",
        status: "pending",
      },
    ]
  ),
  "Which visual style would you prefer?"
);

// Test 2: Waiting for approval
runTest(
  "Waiting for approval",
  createResponse(
    "in_progress",
    "Please approve the image generation.",
    [
      createMessage(
        "message-1",
        "Please approve the image generation."
      ),
    ],
    [
      {
        id: "approval-1",
        kind: "approval",
        status: "pending",
      },
    ]
  ),
  "Please approve the image generation."
);

// Test 3: Completed image generation
runTest(
  "Completed image generation",
  createResponse(
    "completed",
    "Waiting for approval.\n\nYour generated image is ready.",
    [
      createMessage(
        "message-1",
        "Waiting for approval."
      ),
      createMessage(
        "message-2",
        "Your generated image is ready."
      ),
    ]
  ),
  "Your generated image is ready."
);

// Test 4: Completed image editing
runTest(
  "Completed image editing",
  createResponse(
    "completed",
    "Please approve the edit.\n\nYour matte teal blue mug is ready.",
    [
      createMessage(
        "message-1",
        "Please approve the edit."
      ),
      createMessage(
        "message-2",
        "Your matte teal blue mug is ready."
      ),
    ]
  ),
  "Your matte teal blue mug is ready."
);

// Test 5: Failed execution
runTest(
  "Failed execution",
  createResponse(
    "failed",
    "Image generation failed. Please review the error.",
    []
  ),
  "Image generation failed. Please review the error."
);

// Test 6: Fallback when no message exists
runTest(
  "Fallback to original SDK text",
  createResponse(
    "completed",
    "The requested operation is complete.",
    []
  ),
  "The requested operation is complete."
);

// Test 7: Cancelled generation
runTest(
  "Cancelled generation",
  createResponse(
    "cancelled",
    "Generation cancelled by the user.",
    []
  ),
  "Generation cancelled by the user."
);

// Test 8: Completed response with pending input
runTest(
  "Preserve instructions when input is pending",
  createResponse(
    "completed",
    "Additional approval is required.",
    [
      createMessage(
        "message-1",
        "Preparing your image."
      ),
    ],
    [
      {
        id: "approval-2",
        kind: "approval",
        status: "pending",
      },
    ]
  ),
  "Additional approval is required."
);

// Display final results
console.log("--------------------------------");
console.log(`Total tests: ${passed + failed}`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);

if (failed > 0) {
  console.log("\nSome tests failed.");
  process.exitCode = 1;
} else {
  console.log("\nAll tests passed successfully!");
}
