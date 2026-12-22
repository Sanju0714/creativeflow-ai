import type { ModelSelection } from "./models";

// Supported message roles, formats and execution modes.
export type MessageRole = "user" | "assistant";
export type MediaType = "image" | "video";
export type AgentMode = "mock" | "live";

export type SupportedImageMimeType =
  | "image/jpeg"
  | "image/png"
  | "image/webp";

// Original attachment limit: 3 MB.
// Larger generated outputs may be stored separately, up to 10 MB.
export const MAX_IMAGE_SIZE = 3 * 1024 * 1024;
export const MAX_STORED_IMAGE_SIZE = 10 * 1024 * 1024;

export const SUPPORTED_IMAGE_TYPES: readonly SupportedImageMimeType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// An internal storage identifier is not a public URL or a credential.
// The server constructs it from the verified account ID, image kind,
// SHA-256 content digest and validated file extension.
export type StoredImageKind = "upload" | "generated";

const IMAGE_STORAGE_ID_PATTERN =
  /^[a-zA-Z0-9_-]{1,128}~(?:upload|generated)~[a-f0-9]{64}\.(?:jpg|png|webp)$/;

export function isImageStorageId(value: unknown): value is string {
  return typeof value === "string" &&
    IMAGE_STORAGE_ID_PATTERN.test(value);
}

// Restrict references to the authenticated account and expected image kind.
// Actual Blob reads must also perform the same ownership check.
export function isOwnedImageStorageId(
  value: unknown,
  userId: string,
  kind?: StoredImageKind
): value is string {
  if (!isImageStorageId(value)) return false;
  const [owner, imageKind] = value.split("~");
  return owner === userId && (!kind || imageKind === kind);
}

// Same-origin image delivery URL. No Blob credentials reach the browser.
export function storedImageUrl(storageId: string): string {
  if (!isImageStorageId(storageId)) {
    throw new Error("Invalid image storage reference.");
  }
  return `/api/media/${encodeURIComponent(storageId)}`;
}

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: SupportedImageMimeType;
  size: number;
  previewUrl: string;
  storageId?: string;
}

export interface PendingImageAttachment extends ImageAttachment {
  file: File;
}

export type AgentStatus =
  | "queued"
  | "in_progress"
  | "completed"
  | "incomplete"
  | "failed"
  | "cancelled";

export type AgentPhase =
  | "queued"
  | "running"
  | "waiting_for_input"
  | "cancelling"
  | "finished";

export interface MediaAsset {
  type: MediaType;
  url: string;
  // Actual model reported by the execution, if available.
  model?: string;
  // Set only after server-side archival succeeds.
  storageId?: string;
}

export interface AgentOption {
  id: string;
  label: string;
  description?: string;
}

export interface AgentQuestion {
  id: string;
  text: string;
  multiple: boolean;
  options: AgentOption[];
  allowText: boolean;
}

export interface PendingInput {
  id: string;
  type: "clarification" | "approval";
  message?: string;
  questions?: AgentQuestion[];
  acceptedAnswers?: Array<"approve" | "reject">;
}

export interface ClarificationAnswer {
  question_id: string;
  selected_option_ids: string[];
  text?: string;
}

export type AgentAnswer =
  | {
      kind: "answers";
      answers: ClarificationAnswer[];
    }
  | {
      kind: "approval";
      decision: "approve" | "reject";
    };

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  attachment?: ImageAttachment;
  media?: MediaAsset[];
  selectedModel?: ModelSelection;
  timestamp: string;
  mode?: AgentMode;
  status?: string;
  pendingInputs?: PendingInput[];
}

// Image bytes are submitted separately in FormData.
export interface ChatRequest {
  message: string;
  conversationId?: string;
  agentConversationId?: string;
  selectedModel?: ModelSelection;
}

export interface AgentAnswerRequest {
  conversationId: string;
  responseId: string;
  inputRequestId: string;
  answer: AgentAnswer;
}

export interface AgentStatusRequest {
  conversationId: string;
  responseId: string;
}

export interface ChatResponse {
  message: string;
  media?: MediaAsset[];
  conversationId?: string;
  agentConversationId?: string;
  responseId?: string;
  selectedModel?: ModelSelection;
  mode: AgentMode;
  status?: string;
  phase?: string;
  pendingInputs?: PendingInput[];
  sequenceNumber?: number;
  retryInputRequestId?: string;
  executionError?: string;
  error?: string;
  // Server-confirmed permanent reference for a newly uploaded image.
  attachmentStorageId?: string;
  // Archival failures must not be reported as Agent execution failures.
  storageWarning?: string;
}

// Persistent history.
export const MAX_SAVED_CONVERSATIONS = 50;
export const MAX_SAVED_MESSAGES = 100;
export const MAX_CONVERSATION_TITLE_LENGTH = 100;

// Preserve compatibility with existing text-only history records.
export const CHAT_HISTORY_SCHEMA_VERSION = 1;

export interface SavedImageAttachment {
  id: string;
  name: string;
  mimeType: SupportedImageMimeType;
  size: number;
  storageId?: string;
}

export interface SavedMediaAsset {
  type: MediaType;
  // Kept for backwards compatibility. Browser-provided URLs
  // must never be persisted or used as trusted image references.
  url?: string;
  model?: string;
  storageId?: string;
}

// Pending inputs and Agent execution IDs are deliberately excluded.
export interface SavedChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  attachment?: SavedImageAttachment;
  media?: SavedMediaAsset[];
  selectedModel?: ModelSelection;
  timestamp: string;
  mode?: AgentMode;
  status?: string;
}

// Historical record, not an Agent execution authorization record.
export interface SavedConversation {
  schemaVersion: typeof CHAT_HISTORY_SCHEMA_VERSION;
  id: string;
  userId: string;
  title: string;
  messages: SavedChatMessage[];
  mode: AgentMode;
  createdAt: string;
  updatedAt: string;
  revision: number;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: AgentMode;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  revision: number;
}

export interface ConversationListResponse {
  conversations: ConversationSummary[];
  error?: string;
}

export interface ConversationDetailResponse {
  conversation?: SavedConversation;
  error?: string;
}
