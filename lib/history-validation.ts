import "server-only";

import { isModelSelection } from "@/lib/models";

import {
  MAX_SAVED_MESSAGES,
  MAX_IMAGE_SIZE,
  MAX_CONVERSATION_TITLE_LENGTH,
  isOwnedImageStorageId,
} from "@/lib/types";

import type {
  AgentMode,
  SavedChatMessage,
  SavedImageAttachment,
  SavedMediaAsset,
} from "@/lib/types";

export const MAX_HISTORY_REQUEST_BYTES = 512 * 1024;
const MAX_ASSISTANT_CONTENT_LENGTH = 16000;
const MAX_USER_CONTENT_LENGTH = 4000;
const MAX_MEDIA_PER_MESSAGE = 8;

export interface ValidatedHistoryInput {
  id: string;
  title: string;
  mode: AgentMode;
  messages: SavedChatMessage[];
  expectedRevision: number;
}

type ValidationResult =
  | { valid: true; data: ValidatedHistoryInput }
  | { valid: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" &&
    value !== null &&
    !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function validMode(value: unknown): value is AgentMode {
  return value === "mock" || value === "live";
}

function normalizeTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

// Preserve only metadata and an optional account-scoped internal ID.
// Never accept preview URLs, raw image bytes or Blob credentials.
function sanitizeAttachment(
  value: unknown,
  userId: string
): SavedImageAttachment | null {
  if (!isRecord(value)) return null;
  const { id, name, mimeType, size, storageId } = value;

  if (
    !validId(id) ||
    typeof name !== "string" ||
    name.length === 0 ||
    name.length > 255 ||
    (mimeType !== "image/jpeg" &&
      mimeType !== "image/png" &&
      mimeType !== "image/webp") ||
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > MAX_IMAGE_SIZE
  ) {
    return null;
  }

  const attachment: SavedImageAttachment = { id, name, mimeType, size };

  if (storageId !== undefined) {
    if (!isOwnedImageStorageId(storageId, userId, "upload")) return null;
    // Reject an internal reference whose extension contradicts its metadata.
    const expectedExtension =
      mimeType === "image/jpeg" ? ".jpg" :
      mimeType === "image/png" ? ".png" : ".webp";
    if (!storageId.endsWith(expectedExtension)) return null;
    attachment.storageId = storageId;
  }

  return attachment;
}

// Browser-provided media URLs are NOT trusted.
// The owned storage reference is resolved only by the protected media API.
function sanitizeMedia(
  value: unknown,
  userId: string
): SavedMediaAsset[] | null {
  if (!Array.isArray(value) || value.length > MAX_MEDIA_PER_MESSAGE) return null;

  const media: SavedMediaAsset[] = [];
  for (const item of value) {
    if (!isRecord(item) || item.type !== "image") return null;
    const asset: SavedMediaAsset = { type: "image" };

    if (typeof item.model === "string" && item.model.length <= 200) {
      asset.model = item.model;
    }

    if (item.storageId !== undefined) {
      if (!isOwnedImageStorageId(item.storageId, userId, "generated")) return null;
      asset.storageId = item.storageId;
    }

    media.push(asset);
  }

  return media;
}

function sanitizeMessage(
  value: unknown,
  conversationMode: AgentMode,
  userId: string
): SavedChatMessage | null {
  if (!isRecord(value)) return null;

  const {
    id, role, content, timestamp, mode, status,
    selectedModel, attachment, media,
  } = value;

  if (
    !validId(id) ||
    (role !== "user" && role !== "assistant") ||
    typeof content !== "string"
  ) {
    return null;
  }

  const maxLength = role === "user"
    ? MAX_USER_CONTENT_LENGTH
    : MAX_ASSISTANT_CONTENT_LENGTH;

  if (content.length > maxLength) return null;

  const normalizedTimestamp = normalizeTimestamp(timestamp);
  if (!normalizedTimestamp) return null;

  const message: SavedChatMessage = {
    id, role, content, timestamp: normalizedTimestamp,
  };

  if (mode !== undefined) {
    if (!validMode(mode) || mode !== conversationMode) return null;
    message.mode = mode;
  }

  if (selectedModel !== undefined) {
    if (typeof selectedModel !== "string" || !isModelSelection(selectedModel)) {
      return null;
    }
    message.selectedModel = selectedModel;
  }

  // Preserve descriptive status only, not executable requests.
  if (
    typeof status === "string" &&
    ["queued", "in_progress", "completed", "incomplete", "failed", "cancelled"].includes(status)
  ) {
    message.status = status;
  }

  if (attachment !== undefined) {
    if (role !== "user") return null;
    const sanitized = sanitizeAttachment(attachment, userId);
    if (!sanitized) return null;
    message.attachment = sanitized;
  }

  if (media !== undefined) {
    if (role !== "assistant") return null;
    const sanitized = sanitizeMedia(media, userId);
    if (!sanitized) return null;
    // Omit empty arrays to keep Redis Lua JSON serialization consistent.
    if (sanitized.length > 0) message.media = sanitized;
  }

  return message;
}

// The userId must come from authenticateRequest(), never the request body.
// A valid reference is constrained to this account but may still be missing;
// the protected media endpoint checks the actual private Blob at read time.
export function validateHistoryInput(
  value: unknown,
  authorizedMode: AgentMode,
  userId: string
): ValidationResult {
  if (!isRecord(value) || !validId(userId)) {
    return { valid: false, error: "Invalid conversation data." };
  }

  const { id, title, mode, messages, expectedRevision } = value;

  if (
    !validId(id) ||
    typeof title !== "string" ||
    title.length > MAX_CONVERSATION_TITLE_LENGTH ||
    !validMode(mode) ||
    mode !== authorizedMode ||
    typeof expectedRevision !== "number" ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0 ||
    expectedRevision >= Number.MAX_SAFE_INTEGER ||
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > MAX_SAVED_MESSAGES
  ) {
    return { valid: false, error: "Invalid conversation metadata." };
  }

  const sanitizedMessages: SavedChatMessage[] = [];
  const messageIds = new Set<string>();

  for (const item of messages) {
    const message = sanitizeMessage(item, mode, userId);
    if (!message || messageIds.has(message.id)) {
      return { valid: false, error: "Invalid or duplicate chat message or image reference." };
    }
    messageIds.add(message.id);
    sanitizedMessages.push(message);
  }

  return {
    valid: true,
    data: {
      id,
      title: title.trim(),
      mode,
      messages: sanitizedMessages,
      expectedRevision,
    },
  };
}
