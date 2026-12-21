
import "server-only";

import { getRedis } from "@/lib/redis";
import { storePendingInputs } from "@/lib/input-security";

import type {
  AgentMode,
  PendingInput,
} from "@/lib/types";

interface SessionIdentity {
  username: string;
  nonce: string;
  expiresAt: number;
}

interface ConversationOwnership {
  username: string;
  sessionNonce: string;
  conversationId: string;
  mode: AgentMode;
}

interface AgentConversationOwnership {
  agentConversationId: string;
}

interface ResponseOwnership {
  responseId: string;
  agentConversationId: string;
}

// Calculate remaining session lifetime
function getSessionTTL(
  session: SessionIdentity
): number {
  const now = Math.floor(Date.now() / 1000);
  const ttl = session.expiresAt - now;

  if (ttl <= 0) {
    throw new Error("Session has expired.");
  }

  return ttl;
}

// Generate Redis keys
function conversationKey(
  conversationId: string
): string {
  return `creativeflow:conversation:${encodeURIComponent(conversationId)}`;
}

function agentConversationKey(
  conversationId: string
): string {
  return `${conversationKey(conversationId)}:agent`;
}

function responseKey(
  conversationId: string,
  responseId: string
): string {
  return `${conversationKey(conversationId)}:response:${encodeURIComponent(responseId)}`;
}

// Register ownership without overwriting existing records
export async function registerConversation(
  session: SessionIdentity,
  conversationId: string,
  mode: AgentMode
): Promise<boolean> {
  const redis = getRedis();

  const ownership: ConversationOwnership = {
    username: session.username,
    sessionNonce: session.nonce,
    conversationId,
    mode,
  };

  const result = await redis.set(
    conversationKey(conversationId),
    ownership,
    {
      nx: true,
      ex: getSessionTTL(session),
    }
  );

  return result === "OK";
}

// Verify conversation ownership
export async function ownsConversation(
  session: SessionIdentity,
  conversationId: string,
  mode: AgentMode
): Promise<boolean> {
  getSessionTTL(session);

  const redis = getRedis();

  const ownership =
    await redis.get<ConversationOwnership>(
      conversationKey(conversationId)
    );

  if (!ownership) {
    return false;
  }

  const usernameMatches =
    ownership.username === session.username;

  const nonceMatches =
    ownership.sessionNonce === session.nonce;

  const conversationMatches =
    ownership.conversationId === conversationId;

  const modeMatches =
    ownership.mode === mode;

  const authorized =
    usernameMatches &&
    nonceMatches &&
    conversationMatches &&
    modeMatches;

  return authorized;
}

// Associate an Agent conversation with a local conversation
export async function bindAgentConversation(
  session: SessionIdentity,
  conversationId: string,
  agentConversationId: string,
  mode: AgentMode
): Promise<boolean> {
  if (
    !(await ownsConversation(
      session,
      conversationId,
      mode
    ))
  ) {
    return false;
  }

  const redis = getRedis();

  const ownership: AgentConversationOwnership = {
    agentConversationId,
  };

  const result = await redis.set(
    agentConversationKey(conversationId),
    ownership,
    {
      nx: true,
      ex: getSessionTTL(session),
    }
  );

  if (result === "OK") {
    return true;
  }

  const existing =
    await redis.get<AgentConversationOwnership>(
      agentConversationKey(conversationId)
    );

  const matches =
    existing?.agentConversationId ===
    agentConversationId;

  return matches;
}

// Verify Agent conversation association
export async function ownsAgentConversation(
  session: SessionIdentity,
  conversationId: string,
  agentConversationId: string,
  mode: AgentMode
): Promise<boolean> {
  if (
    !(await ownsConversation(
      session,
      conversationId,
      mode
    ))
  ) {
    return false;
  }

  const redis = getRedis();

  const ownership =
    await redis.get<AgentConversationOwnership>(
      agentConversationKey(conversationId)
    );

  const matches =
    ownership?.agentConversationId ===
    agentConversationId;

  return matches;
}

// Register an Agent response
export async function registerResponse(
  session: SessionIdentity,
  conversationId: string,
  agentConversationId: string,
  responseId: string,
  mode: AgentMode
): Promise<boolean> {
  if (
    !(await ownsAgentConversation(
      session,
      conversationId,
      agentConversationId,
      mode
    ))
  ) {
    return false;
  }

  const redis = getRedis();

  const ownership: ResponseOwnership = {
    responseId,
    agentConversationId,
  };

  const result = await redis.set(
    responseKey(conversationId, responseId),
    ownership,
    {
      nx: true,
      ex: getSessionTTL(session),
    }
  );

  if (result === "OK") {
    return true;
  }

  const existing =
    await redis.get<ResponseOwnership>(
      responseKey(conversationId, responseId)
    );

  const matches =
    existing?.responseId === responseId &&
    existing?.agentConversationId ===
      agentConversationId;

  return matches;
}

// Verify Agent response ownership
export async function ownsResponse(
  session: SessionIdentity,
  conversationId: string,
  responseId: string,
  mode: AgentMode
): Promise<boolean> {
  if (
    !(await ownsConversation(
      session,
      conversationId,
      mode
    ))
  ) {
    return false;
  }

  const redis = getRedis();

  const ownership =
    await redis.get<ResponseOwnership>(
      responseKey(conversationId, responseId)
    );

  const responseMatches =
    ownership?.responseId === responseId;

  if (!ownership || !responseMatches) {
    return false;
  }

  const authorized =
    await ownsAgentConversation(
      session,
      conversationId,
      ownership.agentConversationId,
      mode
    );

  return authorized;
}

// Register ownership and pending inputs
// for a trusted Agent execution snapshot
export async function registerExecutionSnapshot(
  session: SessionIdentity,
  conversationId: string,
  mode: AgentMode,
  snapshot: {
    conversationId?: string;
    agentConversationId?: string;
    responseId?: string;
    pendingInputs?: PendingInput[];
    sequenceNumber?: number;
    phase?: string;
    retryInputRequestId?: string;
  }
): Promise<boolean> {
  const conversationMatches =
    snapshot.conversationId === conversationId;

  if (!conversationMatches) {
    return false;
  }

  // Determine the trusted Agent conversation ID
  const agentConversationId =
    mode === "mock"
      ? `mock-agent-${conversationId}`
      : snapshot.agentConversationId;

  if (!agentConversationId) {
    return false;
  }

  // Associate the Agent conversation
  // with the authenticated local conversation
  const bound = await bindAgentConversation(
    session,
    conversationId,
    agentConversationId,
    mode
  );

  if (!bound) {
    return false;
  }

  // Mock conversational responses may not
  // contain an execution response ID
  if (!snapshot.responseId) {
    return mode === "mock";
  }

  // Register response ownership
  const registered = await registerResponse(
    session,
    conversationId,
    agentConversationId,
    snapshot.responseId,
    mode
  );

  if (!registered) {
    return false;
  }

  // SECURITY:
  // Store only trusted, versioned Agent snapshots
  if (
    typeof snapshot.sequenceNumber === "number" &&
    Number.isSafeInteger(snapshot.sequenceNumber) &&
    snapshot.sequenceNumber >= 0
  ) {
    // Only accept pending inputs when the Agent
    // is genuinely waiting for user input.
    //
    // Do not allow automatic resubmission when
    // the Agent reports a pending input retry.
    const pendingInputs =
      snapshot.phase === "waiting_for_input" &&
      !snapshot.retryInputRequestId
        ? snapshot.pendingInputs ?? []
        : [];

    // Store the trusted pending-input state.
    // Older snapshots cannot overwrite newer ones.
    await storePendingInputs(
      session,
      conversationId,
      snapshot.responseId,
      mode,
      pendingInputs,
      snapshot.sequenceNumber
    );

  }

  return true;
}
