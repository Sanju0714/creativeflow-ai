import "server-only";

import { getRedis } from "@/lib/redis";

import {
  CHAT_HISTORY_SCHEMA_VERSION,
  MAX_SAVED_CONVERSATIONS,
  MAX_SAVED_MESSAGES,
  MAX_CONVERSATION_TITLE_LENGTH,
} from "@/lib/types";

import type {
  AgentMode,
  SavedChatMessage,
  SavedConversation,
  ConversationSummary,
} from "@/lib/types";

const MAX_CONVERSATION_BYTES = 512 * 1024;

interface HistoryIdentity {
  userId: string;
}

interface SaveConversationInput {
  id: string;
  title: string;
  mode: AgentMode;
  messages: SavedChatMessage[];
  expectedRevision: number;
}

type SaveResult =
  | {
      success: true;
      conversation: SavedConversation;
    }
  | {
      success: false;
      reason: "conflict" | "limit" | "invalid";
    };

function validId(value: string): boolean {
  return typeof value === "string" &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function historyPrefix(identity: HistoryIdentity): string {
  if (!validId(identity.userId)) {
    throw new Error("Invalid history identity.");
  }

  return `creativeflow:history:${identity.userId}`;
}

function indexKey(identity: HistoryIdentity): string {
  return `${historyPrefix(identity)}:index`;
}

function conversationKey(
  identity: HistoryIdentity,
  conversationId: string
): string {
  if (!validId(conversationId)) {
    throw new Error("Invalid conversation ID.");
  }

  return `${historyPrefix(identity)}:chat:${conversationId}`;
}

function toSummary(conversation: SavedConversation): ConversationSummary {
  return {
    id: conversation.id,
    title: conversation.title,
    mode: conversation.mode,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    messageCount: conversation.messages.length,
    revision: conversation.revision,
  };
}

export async function getSavedConversation(
  identity: HistoryIdentity,
  conversationId: string
): Promise<SavedConversation | null> {
  if (!validId(conversationId)) return null;

  const conversation = await getRedis().get<SavedConversation>(
    conversationKey(identity, conversationId)
  );

  if (
    !conversation ||
    conversation.userId !== identity.userId ||
    conversation.id !== conversationId ||
    conversation.schemaVersion !== CHAT_HISTORY_SCHEMA_VERSION ||
    !Array.isArray(conversation.messages)
  ) {
    return null;
  }

  return conversation;
}

export async function listSavedConversations(
  identity: HistoryIdentity
): Promise<ConversationSummary[]> {
  const ids = await getRedis().zrange<string[]>(
    indexKey(identity),
    0,
    MAX_SAVED_CONVERSATIONS - 1,
    { rev: true }
  );

  if (ids.length === 0) return [];

  const conversations = await Promise.all(
    ids.map(id => getSavedConversation(identity, id))
  );

  return conversations
    .filter((conversation): conversation is SavedConversation => conversation !== null)
    .map(toSummary);
}

// Check ownership, revision and account limits in a single atomic operation.
// Return the exact committed record directly rather than performing a second
// GET which could race with a newer concurrent save.
const SAVE_CONVERSATION_SCRIPT = `
local existing = redis.call("GET", KEYS[1])
local incoming = cjson.decode(ARGV[1])
local expected = tonumber(ARGV[2])

if existing then
  local current = cjson.decode(existing)

  if current.userId ~= incoming.userId
    or current.id ~= incoming.id
    or current.mode ~= incoming.mode
    or current.schemaVersion ~= incoming.schemaVersion then
    return {"invalid"}
  end

  if tonumber(current.revision) ~= expected then
    return {"conflict"}
  end

  incoming.createdAt = current.createdAt
else
  if expected ~= 0 then
    return {"conflict"}
  end

  local count = redis.call("ZCARD", KEYS[2])

  if count >= tonumber(ARGV[3]) then
    return {"limit"}
  end
end

incoming.revision = expected + 1
local committed = cjson.encode(incoming)

if string.len(committed) > tonumber(ARGV[6]) then
  return {"limit"}
end

redis.call("SET", KEYS[1], committed)
redis.call("ZADD", KEYS[2], tonumber(ARGV[4]), ARGV[5])

return {"saved", committed}
`;

// The calling API must validate and sanitize messages and media references.
// This storage module does not grant permission to execute an Agent.
export async function saveConversation(
  identity: HistoryIdentity,
  input: SaveConversationInput
): Promise<SaveResult> {
  if (
    !validId(identity.userId) ||
    !validId(input.id) ||
    typeof input.title !== "string" ||
    !Array.isArray(input.messages) ||
    input.messages.length === 0 ||
    input.messages.length > MAX_SAVED_MESSAGES ||
    (input.mode !== "mock" && input.mode !== "live") ||
    !Number.isSafeInteger(input.expectedRevision) ||
    input.expectedRevision < 0 ||
    input.expectedRevision >= Number.MAX_SAFE_INTEGER
  ) {
    return { success: false, reason: "invalid" };
  }

  const title = input.title.trim().slice(0, MAX_CONVERSATION_TITLE_LENGTH);
  const now = new Date().toISOString();

  const conversation: SavedConversation = {
    schemaVersion: CHAT_HISTORY_SCHEMA_VERSION,
    id: input.id,
    userId: identity.userId,
    title: title || "Untitled conversation",
    messages: input.messages,
    mode: input.mode,
    createdAt: now,
    updatedAt: now,
    revision: input.expectedRevision + 1,
  };

  const serialized = JSON.stringify(conversation);

  if (Buffer.byteLength(serialized, "utf8") > MAX_CONVERSATION_BYTES) {
    return { success: false, reason: "limit" };
  }

  const result = await getRedis().eval<string[], unknown>(
    SAVE_CONVERSATION_SCRIPT,
    [conversationKey(identity, input.id), indexKey(identity)],
    [
      serialized,
      String(input.expectedRevision),
      String(MAX_SAVED_CONVERSATIONS),
      String(Date.parse(now)),
      input.id,
      String(MAX_CONVERSATION_BYTES),
    ]
  );

  if (!Array.isArray(result) || result.length === 0) {
    throw new Error("Invalid history storage response.");
  }

  const [status, record] = result;

  if (status === "conflict" || status === "limit" || status === "invalid") {
    return { success: false, reason: status };
  }

  if (status !== "saved" || result.length !== 2) {
    throw new Error("Invalid history save result.");
  }

  // Upstash may automatically deserialize the returned JSON value.
  const committed: unknown =
    typeof record === "string" ? JSON.parse(record) : record;

  if (
    typeof committed !== "object" ||
    committed === null ||
    Array.isArray(committed)
  ) {
    throw new Error("Invalid saved conversation.");
  }

  const saved = committed as SavedConversation;

  if (
    saved.userId !== identity.userId ||
    saved.id !== input.id ||
    saved.mode !== input.mode ||
    saved.schemaVersion !== CHAT_HISTORY_SCHEMA_VERSION ||
    saved.revision !== input.expectedRevision + 1 ||
    !Array.isArray(saved.messages)
  ) {
    throw new Error("Unexpected saved conversation.");
  }

  return { success: true, conversation: saved };
}
