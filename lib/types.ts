
// Supported message roles
export type MessageRole = "user" | "assistant";

// Supported media formats
export type MediaType = "image" | "video";

// Supported execution modes
export type AgentMode = "mock" | "live";

// Official fal Agent execution statuses
export type AgentStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "incomplete"
  | "failed"
  | "cancelled";

// Official fal Agent execution phases
export type AgentPhase =
  | "queued"
  | "running"
  | "waiting_for_input"
  | "cancelling"
  | "finished";

// Generated media asset
export interface MediaAsset {
  type: MediaType;
  url: string;
  model?: string;
}

// Clarification option
export interface AgentOption {
  id: string;
  label: string;
  description?: string;
}

// Clarification question
export interface AgentQuestion {
  id: string;
  text: string;
  multiple: boolean;
  options: AgentOption[];
  allowText: boolean;
}

// Pending clarification or approval request
export interface PendingInput {
  id: string;
  type: "clarification" | "approval";
  message?: string;
  questions?: AgentQuestion[];
  acceptedAnswers?: Array<"approve" | "reject">;
}

// User's answer to a clarification question
export interface ClarificationAnswer {
  question_id: string;
  selected_option_ids: string[];
  text?: string;
}

// Supported Agent answer formats
export type AgentAnswer =
  | {
      kind: "answers";
      answers: ClarificationAnswer[];
    }
  | {
      kind: "approval";
      decision: "approve" | "reject";
    };

// Individual chat message
export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  media?: MediaAsset[];
  timestamp: string;
  mode?: AgentMode;
  status?: string;
  pendingInputs?: PendingInput[];
}

// Request sent to the chat API
export interface ChatRequest {
  message: string;
  conversationId?: string;
  agentConversationId?: string;
}

// Request sent to the Agent answer API
export interface AgentAnswerRequest {
  conversationId: string;
  responseId: string;
  inputRequestId: string;
  answer: AgentAnswer;
}

// Request sent to the Agent status API
export interface AgentStatusRequest {
  conversationId: string;
  responseId: string;
}

// Response returned by the backend
export interface ChatResponse {
  message: string;
  media?: MediaAsset[];
  conversationId?: string;
  agentConversationId?: string;
  responseId?: string;
  mode: AgentMode;
  status?: string;
  phase?: string;
  pendingInputs?: PendingInput[];

  // Latest execution snapshot sequence
  sequenceNumber?: number;

  // Input request requiring resubmission
  retryInputRequestId?: string;

  // Error reported by the Agent execution
  executionError?: string;

  // Error reported by the application or API
  error?: string;
}
