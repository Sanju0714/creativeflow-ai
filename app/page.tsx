"use client";

import { useState, useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { validateImageFile } from "@/lib/image-validation";
import { isModelSelection, type ModelSelection } from "@/lib/models";
import { isOwnedImageStorageId, storedImageUrl } from "@/lib/types";
import { runGuestAgent, runGuestAgentAnswer, retrieveGuestAgent, clearGuestAgent } from "@/lib/guest-agent";
import Sidebar from "@/components/Sidebar";
import ChatInput from "@/components/ChatInput";
import ChatMessage from "@/components/ChatMessage";
import AgentInputCard from "@/components/AgentInputCard";
import ThemeToggle from "@/components/ThemeToggle";
import ImageGallery from "@/components/ImageGallery";
import type { GalleryImage } from "@/components/ImageGallery";

import type {
  ChatMessage as ChatMessageType,
  ChatRequest,
  ImageAttachment,
  MediaAsset,
  ChatResponse,
  AgentMode,
  PendingInput,
  AgentAnswer,
  AgentAnswerRequest,
  AgentStatusRequest,
  SavedConversation,
  SavedChatMessage,
  ConversationSummary,
} from "@/lib/types";

// Store each conversation independently
interface Conversation {
  id: string;
  title: string;
  messages: ChatMessageType[];
  agentConversationId?: string;
  responseId?: string;
  mode?: AgentMode;
  status?: string;
  phase?: string;
  pendingInputs?: PendingInput[];
  observationPaused?: boolean;
  retryInputRequestId?: string;
  // Restored transcripts are view-only; no old execution IDs are reused.
  restored?: boolean;
}

// History is separate from session-scoped Agent execution.
interface HistorySnapshot {
  id: string;
  title: string;
  mode: AgentMode;
  messages: SavedChatMessage[];
}

interface HistoryContext {
  userId: string;
  revisions: Map<string, number>;
  fingerprints: Map<string, string>;
  failed: Map<string, string>;
  conflicts: Set<string>;
  running: boolean;
}

// Never persist blob URLs, raw image bytes, pending approvals or Agent IDs.
function historySnapshot(conversation: Conversation): HistorySnapshot | null {
  if (conversation.restored || !conversation.mode || !conversation.messages.length) return null;

  return {
    id: conversation.id,
    title: conversation.title,
    mode: conversation.mode,
    messages: conversation.messages.map((message): SavedChatMessage => ({
      id: message.id,
      role: message.role,
      content: message.content,
      timestamp: message.timestamp,
      selectedModel: message.selectedModel,
      mode: message.mode,
      status: message.status,
      ...(message.attachment ? {
        attachment: {
          id: message.attachment.id,
          name: message.attachment.name,
          mimeType: message.attachment.mimeType,
          size: message.attachment.size,
          storageId: message.attachment.storageId,
        },
      } : {}),
      ...(message.media?.length ? {
        media: message.media.map(asset => ({
          type: asset.type,
          model: asset.model,
          storageId: asset.storageId,
        })),
      } : {}),
    })),
  };
}

// The mock Agent uses this existing public, static sample.
// It needs no private Blob upload or fal credits.
const MOCK_SAMPLE_IMAGE = "/mock/sample-image.svg";

// Keep the current image preview unchanged. The owned storage reference
// is used to restore the image after signing in again.
function displayMedia(
  media: MediaAsset[] | undefined,
  userId?: string
): MediaAsset[] | undefined {
  return media?.map(asset => {
    if (userId && isOwnedImageStorageId(asset.storageId, userId, "generated")) {
      return asset;
    }
    return { ...asset, storageId: undefined };
  });
}

// Restore the account's transcript and its saved images. Never use arbitrary
// URLs from the saved history or restore an old executable approval.
function restoreConversation(saved: SavedConversation): Conversation {
  return {
    id: saved.id,
    title: saved.title,
    mode: saved.mode,
    restored: true,
    messages: saved.messages.map((message): ChatMessageType => {
      const storedAttachment = message.attachment;
      const attachment: ImageAttachment | undefined =
        storedAttachment &&
        isOwnedImageStorageId(storedAttachment.storageId, saved.userId, "upload")
          ? {
              ...storedAttachment,
              previewUrl: storedImageUrl(storedAttachment.storageId),
            }
          : undefined;

      const media: MediaAsset[] = Array.isArray(message.media)
        ? message.media.flatMap((asset): MediaAsset[] => {
            if (asset.type !== "image") return [];

            if (isOwnedImageStorageId(asset.storageId, saved.userId, "generated")) {
              return [{
                type: "image",
                url: storedImageUrl(asset.storageId),
                model: asset.model,
                storageId: asset.storageId,
              }];
            }

            // All existing mock generations show the same static public sample.
            if (saved.mode === "mock" && !asset.storageId) {
              return [{ type: "image", url: MOCK_SAMPLE_IMAGE, model: asset.model }];
            }

            // Older live history contains metadata but no stored image bytes.
            return [];
          })
        : [];

      const missingGenerated = Array.isArray(message.media) &&
        message.media.some(asset => asset.type === "image") &&
        media.length < message.media.filter(asset => asset.type === "image").length;

      return {
        id: message.id,
        role: message.role,
        content: [
          message.content,
          storedAttachment && !attachment
            ? `Uploaded image: ${storedAttachment.name} (preview unavailable).`
            : undefined,
          missingGenerated
            ? "Some generated images were not archived."
            : undefined,
        ].filter(Boolean).join("\n\n"),
        attachment,
        media: media.length ? media : undefined,
        timestamp: message.timestamp,
        selectedModel: message.selectedModel,
        mode: message.mode,
        status: message.status,
      };
    }),
  };
}

async function loadHistory(userId: string, signal: AbortSignal): Promise<Conversation[]> {
  const headers = { "X-CreativeFlow-User": userId };
  const response = await fetch("/api/history", {
    cache: "no-store", credentials: "same-origin", headers, signal,
  });
  const data = await response.json() as { conversations?: ConversationSummary[] };
  if (!response.ok || !Array.isArray(data.conversations)) throw new Error("History could not be loaded.");

  const restored: Conversation[] = [];
  // Limit concurrent reads while preserving the newest-first sidebar order.
  for (let start = 0; start < data.conversations.length; start += 5) {
    const batch = await Promise.all(data.conversations.slice(start, start + 5).map(async summary => {
      const detail = await fetch(`/api/history/${encodeURIComponent(summary.id)}`, {
        cache: "no-store", credentials: "same-origin", headers, signal,
      });
      const body = await detail.json() as { conversation?: SavedConversation };
      const saved = body.conversation;
      if (!detail.ok || !saved || saved.userId !== userId ||
          saved.id !== summary.id || !Array.isArray(saved.messages)) {
        throw new Error("History could not be restored.");
      }
      return restoreConversation(saved);
    }));
    restored.push(...batch);
  }
  return restored;
}

// Suggested creative prompts
const suggestions = [
  {
    icon: "🎨",
    title: "Generate an image",
    prompt: "Create a futuristic city with neon lights.",
  },
  {
    icon: "✨",
    title: "Cinematic artwork",
    prompt: "Create a cinematic landscape with realistic lighting.",
  },
  {
    icon: "📷",
    title: "Product photography",
    prompt: "Create one premium product photograph of a ceramic coffee mug.",
  },
  {
    icon: "💡",
    title: "Explore creative ideas",
    prompt: "Suggest creative ideas for a product advertisement.",
  },
];

// Observe one execution at a time; never resubmit a generation.
async function observe(
  initial: ChatResponse,
  conversationId: string,
  messageId: string,
  setConversations: Dispatch<SetStateAction<Conversation[]>>,
  guest: boolean,
  isCurrent: () => boolean,
  userId?: string
) {
  let data = initial;
  const deadline = Date.now() + 300_000;
  const storageWarnings = new Set<string>();
  const apply = (snapshot: ChatResponse, paused = false) => {
    if (!isCurrent()) return;
    if (snapshot.storageWarning) storageWarnings.add(snapshot.storageWarning);
    const content = [snapshot.message, snapshot.executionError, ...storageWarnings,
      snapshot.retryInputRequestId ? "Input retry required. Check the Agent before resubmitting." : undefined,
      paused ? "Observation paused. The remote execution may still be running." : undefined
    ].filter(Boolean).join("\n\n");
    setConversations(previous => previous.map(c => c.id !== conversationId ? c : {
      ...c, responseId: snapshot.responseId ?? c.responseId,
      agentConversationId: snapshot.agentConversationId ?? c.agentConversationId,
      mode: snapshot.mode, status: snapshot.status, phase: snapshot.phase,
      pendingInputs: snapshot.pendingInputs ?? [], observationPaused: paused,
      retryInputRequestId: snapshot.retryInputRequestId,
      messages: c.messages.map(m => m.id !== messageId ? m : {
        ...m, content, media: displayMedia(snapshot.media, userId), status: snapshot.status,
        pendingInputs: snapshot.pendingInputs, mode: snapshot.mode
      })
    }));
  };
  apply(data);
  const running = (d: ChatResponse) => !d.retryInputRequestId &&
    !(d.pendingInputs?.length) && d.phase !== "waiting_for_input" &&
    (d.status === "queued" || d.status === "in_progress" || d.phase === "cancelling");
  while (isCurrent() && running(data)) {
    if (!data.responseId || Date.now() >= deadline) { apply(data, true); return; }
    await new Promise(resolve => setTimeout(resolve, 2000));
    if (!isCurrent()) return;
    if (Date.now() >= deadline) { apply(data, true); return; }
    try {
      const request: AgentStatusRequest = { conversationId, responseId: data.responseId };
      const response = guest ? null : await fetch("/api/chat/status", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(userId ? { "X-CreativeFlow-User": userId } : {}) },
        body: JSON.stringify(request), cache: "no-store",
        // A completed response may need a little extra time to archive its image.
        signal: AbortSignal.timeout(Math.min(60000, Math.max(1, deadline - Date.now())))
      });
      const next: ChatResponse = response ? await response.json() : await retrieveGuestAgent(request);
      if ((response && !response.ok) || next.error || next.mode !== data.mode || next.responseId !== data.responseId ||
          next.conversationId !== conversationId || typeof next.message !== "string") {
        throw new Error("Status retrieval failed.");
      }
      if (next.sequenceNumber !== undefined && data.sequenceNumber !== undefined && next.sequenceNumber < data.sequenceNumber) continue;
      data = next;
      apply(data);
    } catch { apply(data, true); return; }
  }
  if (data.phase === "waiting_for_input" && !data.pendingInputs?.length) apply(data, true);
}

export default function Home() {
  const [conversations, setConversations] = useState<
    Conversation[]
  >([]);

  const [activeConversationId, setActiveConversationId] =
    useState<string>();

  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState<"chat" | "images">("chat");

  const scrollRef = useRef<HTMLDivElement>(null);
  const [configuredMode, setConfiguredMode] = useState<AgentMode>();
  const [configError, setConfigError] = useState(false);
  const requestInProgress = useRef(false);
  const attachmentUrls = useRef(new Set<string>());

  useEffect(() => {
    const urls = attachmentUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [authError, setAuthError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const identity = useRef<string | null>(null);
  const generation = useRef(0);
  const historyContext = useRef<HistoryContext | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadError, setHistoryLoadError] = useState("");
  const [historySaving, setHistorySaving] = useState(false);
  const [historySaveError, setHistorySaveError] = useState("");
  const [historySaved, setHistorySaved] = useState(false);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [gallery, setGallery] = useState<{
    hidden: Set<string>;
    status: "loading" | "ready" | "saving" | "unavailable";
    error: string;
  }>({ hidden: new Set(), status: "loading", error: "" });
  const galleryMutationLock = useRef(false);
  const guest = authenticated === false && !authError;
  const canUseWorkspace = authenticated !== null && !authError && !loggingOut;


  useEffect(() => {
    const controller = new AbortController();
    // Capture the ref object, not its numeric value, so cleanup invalidates the latest epoch.
    const generationRef = generation;
    let checkingSession = false;
    async function checkSession() {
      if (checkingSession) return;
      checkingSession = true;
      try {
        const response = await fetch("/api/auth/session", {
          cache: "no-store", signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok || typeof data.authenticated !== "boolean") {
          throw new Error("Session check failed.");
        }
        if (data.mode !== "mock" && data.mode !== "live") throw new Error("Invalid mode.");
        if (data.authenticated && typeof data.user?.id !== "string") throw new Error("Invalid identity.");
        if (!controller.signal.aborted) {
          const nextIdentity = data.authenticated ? `user:${data.user.id}:${data.mode}` : "guest";
          if (identity.current !== nextIdentity) {
            generation.current++;
            identity.current = nextIdentity;
            historyContext.current = data.authenticated ? {
              userId: data.user.id,
              revisions: new Map(),
              fingerprints: new Map(),
              failed: new Map(),
              conflicts: new Set(),
              running: false,
            } : null;
            setHistoryLoading(data.authenticated);
            setHistoryLoadError("");
            setHistorySaveError("");
            setHistorySaving(false);
            setHistorySaved(false);
            const context = historyContext.current;
            const epoch = generation.current;
            galleryMutationLock.current = false;
            setGallery({
              hidden: new Set(),
              status: context ? "loading" : "ready",
              error: "",
            });
            if (context) {
              // Load account-specific gallery removals alongside saved history.
              void fetch("/api/gallery", {
                cache: "no-store",
                credentials: "same-origin",
                headers: { "X-CreativeFlow-User": context.userId },
                signal: controller.signal,
              }).then(async response => {
                const data = await response.json();
                if (!response.ok || !Array.isArray(data.hiddenIds)) {
                  throw new Error("Could not load gallery preferences.");
                }
                if (!controller.signal.aborted && generation.current === epoch) {
                  setGallery({
                    hidden: new Set<string>(data.hiddenIds.filter((id: unknown): id is string => typeof id === "string")),
                    status: "ready",
                    error: "",
                  });
                }
              }).catch(() => {
                if (!controller.signal.aborted && generation.current === epoch) {
                  setGallery({
                    hidden: new Set(),
                    status: "unavailable",
                    error: "Could not load the gallery. Refresh to try again.",
                  });
                }
              });
              // Restore once per account/mode change, not on every session poll.
              void loadHistory(context.userId, controller.signal)
                .then(restored => {
                  if (controller.signal.aborted || generation.current !== epoch ||
                      historyContext.current !== context) return;
                  setConversations(previous => [...previous.filter(c => !c.restored), ...restored]);
                })
                .catch(() => {
                  if (!controller.signal.aborted && generation.current === epoch &&
                      historyContext.current === context) {
                    setHistoryLoadError("Could not load saved chats. Refresh to retry. New chats can still be saved.");
                  }
                })
                .finally(() => {
                  if (!controller.signal.aborted && generation.current === epoch &&
                      historyContext.current === context) setHistoryLoading(false);
                });
            }
            clearGuestAgent();
            for (const url of attachmentUrls.current) URL.revokeObjectURL(url);
            attachmentUrls.current.clear();
            setConversations([]);
            setActiveConversationId(undefined);
            setWorkspaceView("chat");
            requestInProgress.current = false;
            setIsLoading(false);
          }
          setAuthenticated(data.authenticated);
          setConfiguredMode(data.authenticated ? data.mode : "mock");
          setAuthError("");
          setConfigError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          generation.current++;
          identity.current = null;
          historyContext.current = null;
          galleryMutationLock.current = false;
          setGallery({ hidden: new Set(), status: "unavailable", error: "" });
          setHistoryLoading(false);
          setHistoryLoadError("");
          setHistorySaveError("");
          setHistorySaving(false);
          setHistorySaved(false);
          clearGuestAgent();
          for (const url of attachmentUrls.current) URL.revokeObjectURL(url);
          attachmentUrls.current.clear();
          setConversations([]);
          setActiveConversationId(undefined);
          setWorkspaceView("chat");
          requestInProgress.current = false;
          setIsLoading(false);
          setAuthenticated(false);
          setConfiguredMode(undefined);
          setConfigError(true);
          setAuthError("Unable to verify session. Refresh or sign in again.");
        }
      } finally {
        checkingSession = false;
      }
    }
    void checkSession();
    const interval = window.setInterval(checkSession, 30000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      generationRef.current++;
      clearGuestAgent();
    };
  }, []);

  // Save only after a turn stops processing. Polling snapshots do not
  // individually trigger database writes. Each conversation has its own revision.
  useEffect(() => {
    const context = historyContext.current;
    if (!authenticated || authError || historyLoading || historySaving ||
        loggingOut || isLoading || !configuredMode || !context || context.running) return;

    const work = conversations.flatMap(conversation => {
      const snapshot = historySnapshot(conversation);
      if (!snapshot || snapshot.mode !== configuredMode ||
          context.conflicts.has(snapshot.id)) return [];
      const fingerprint = JSON.stringify(snapshot);
      if (context.fingerprints.get(snapshot.id) === fingerprint ||
          context.failed.get(snapshot.id) === fingerprint) return [];
      return [{ snapshot, fingerprint }];
    });
    if (!work.length) return;

    const epoch = generation.current;
    const current = () => generation.current === epoch && historyContext.current === context;
    const timer = window.setTimeout(() => {
      if (!current() || context.running || requestInProgress.current) return;
      context.running = true;
      setHistorySaving(true);
      void (async () => {
        try {
          for (const { snapshot, fingerprint } of work) {
            if (!current()) return;
            const expectedRevision = context.revisions.get(snapshot.id) ?? 0;
            try {
              const response = await fetch("/api/history", {
                method: "POST",
                credentials: "same-origin",
                cache: "no-store",
                headers: {
                  "Content-Type": "application/json",
                  "X-CreativeFlow-User": context.userId,
                },
                body: JSON.stringify({ ...snapshot, expectedRevision }),
                signal: AbortSignal.timeout(15000),
              });
              const data = await response.json() as { conversation?: SavedConversation; error?: string; code?: string };
              if (!current()) return;
              if (!response.ok) {
                if (response.status === 409) context.conflicts.add(snapshot.id);
                throw new Error(response.status === 409
                  ? "A saved chat changed elsewhere. Refresh to load its latest revision; local changes were not overwritten."
                  : data.error || "Could not save chat.");
              }
              const saved = data.conversation;
              if (!saved || saved.userId !== context.userId || saved.id !== snapshot.id ||
                  saved.mode !== snapshot.mode || saved.revision !== expectedRevision + 1) {
                throw new Error("Unexpected history response. Refresh before retrying.");
              }
              context.revisions.set(snapshot.id, saved.revision);
              context.fingerprints.set(snapshot.id, fingerprint);
              context.failed.delete(snapshot.id);
              setHistorySaved(true);
            } catch (error) {
              if (!current()) return;
              context.failed.set(snapshot.id, fingerprint);
              setHistorySaveError(error instanceof Error ? error.message : "Could not save chat.");
            }
          }
          if (current() && context.failed.size === 0 && context.conflicts.size === 0) {
            setHistorySaveError("");
          }
        } finally {
          context.running = false;
          if (current()) setHistorySaving(false);
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authenticated, authError, configuredMode, conversations, historyLoading,
    historySaving, historyRetry, isLoading, loggingOut]);

  function retryHistorySave() {
    const context = historyContext.current;
    if (!context || context.running) return;
    // A stale revision must never be blindly retried.
    for (const id of context.failed.keys()) {
      if (!context.conflicts.has(id)) context.failed.delete(id);
    }
    setHistoryRetry(previous => previous + 1);
  }

  async function handleLogout() {
    if (loggingOut || requestInProgress.current || historyContext.current?.running || galleryMutationLock.current) return;
    const context = historyContext.current;
    const unsaved = conversations.some(conversation => {
      const snapshot = historySnapshot(conversation);
      return snapshot && context?.fingerprints.get(snapshot.id) !== JSON.stringify(snapshot);
    });
    if (unsaved && !window.confirm("Some chats have not been saved. Sign out anyway?")) return;
    setLoggingOut(true);
    setAuthError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const data = await response.json();
      if (!response.ok || data.success !== true) throw new Error();
      window.location.replace("/");
    } catch {
      setAuthError("Logout failed. Please try again.");
      setLoggingOut(false);
    }
  }

  // Find the currently selected conversation
  const activeConversation = conversations.find(
    (conversation) =>
      conversation.id === activeConversationId
  );

  const messages = canUseWorkspace ? activeConversation?.messages ?? [] : [];
  const showImages = canUseWorkspace && workspaceView === "images";

  // Derive gallery entries from chat messages, excluding removed entries.
  const galleryImages: GalleryImage[] = canUseWorkspace &&
    gallery.status !== "loading" && gallery.status !== "unavailable"
    ? conversations.flatMap((conversation) =>
        conversation.messages.flatMap((message) =>
          message.role !== "assistant" ? [] :
            (message.media ?? []).flatMap((asset, index) =>
              asset.type !== "image" ? [] : [{
                // A stored image keeps its identity even after a history reload.
                id: `${conversation.id}:${message.id}:${asset.storageId ?? index}`,
                url: asset.url,
                conversationId: conversation.id,
                conversationTitle: conversation.title,
                timestamp: message.timestamp,
                model: asset.model,
                mode: message.mode ?? conversation.mode,
              }]
            )
        )
      ).filter(image => !gallery.hidden.has(image.id))
    : [];

  // Remove from the gallery without changing any saved chat or Blob file.
  async function handleRemoveGalleryImages(ids: string[]) {
    if (!ids.length || gallery.status !== "ready" || galleryMutationLock.current ||
        !canUseWorkspace) return;
    const accountId = historyContext.current?.userId;
    if (!guest && !accountId) return;

    const epoch = generation.current;
    galleryMutationLock.current = true;
    setGallery(previous => ({ ...previous, status: "saving", error: "" }));

    try {
      // Small batches keep even a clear-all request manageable.
      for (let offset = 0; offset < ids.length; offset += 500) {
        const batch = ids.slice(offset, offset + 500);
        if (generation.current !== epoch) return;

        if (accountId) {
          const response = await fetch("/api/gallery", {
            method: "POST",
            credentials: "same-origin",
            headers: {
              "Content-Type": "application/json",
              "X-CreativeFlow-User": accountId,
            },
            body: JSON.stringify({ ids: batch }),
            signal: AbortSignal.timeout(15000),
          });
          const data = await response.json();
          if (!response.ok || data.success !== true) {
            throw new Error(data.error || "Could not remove images.");
          }
        }

        if (generation.current !== epoch) return;
        setGallery(previous => ({
          ...previous,
          hidden: new Set([...previous.hidden, ...batch]),
        }));
      }
    } catch (error) {
      if (generation.current === epoch) {
        setGallery(previous => ({
          ...previous,
          error: error instanceof Error ? error.message : "Unable to remove images.",
        }));
      }
    } finally {
      if (generation.current === epoch) {
        galleryMutationLock.current = false;
        setGallery(previous => ({ ...previous, status: "ready" }));
      }
    }
  }

  const currentMode = activeConversation?.restored ? configuredMode : activeConversation?.mode ?? configuredMode;
  const modeLabel = guest ? "Guest Demo" : currentMode === "live" ? "Live Mode" : currentMode === "mock" ? "Mock Mode" : configError ? "Mode unavailable" : "Checking mode…";


  const pendingInputs =
    canUseWorkspace ? activeConversation?.pendingInputs ?? [] : [];

  const hasPendingInputs = pendingInputs.length > 0;

  // Automatically scroll to the latest message
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const frame = requestAnimationFrame(() => {
      container.scrollTop = messages.length === 0 ? 0 : container.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [conversations, activeConversationId, isLoading, workspaceView, messages.length]);

  // Start a new conversation
  const handleNewChat = () => {
    if (requestInProgress.current) return;

    setWorkspaceView("chat");
    setActiveConversationId(undefined);
    setSidebarOpen(false);
  };

  // Open an existing conversation
  const handleSelectConversation = (id: string) => {
    if (requestInProgress.current) return;

    if (!canUseWorkspace) return;
    setWorkspaceView("chat");
    setActiveConversationId(id);
    setSidebarOpen(false);
  };

  const handleOpenImages = () => {
    if (!canUseWorkspace || requestInProgress.current) return;
    setWorkspaceView("images");
    setSidebarOpen(false);
  };

  // Process a user message
  const handleSend = async (
    content: string,
    image?: File,
    selectedModel: ModelSelection = "auto"
  ) => {
    const prompt = content.trim();

    // Prevent empty, overlapping or blocked requests
    if (
      !canUseWorkspace ||
      !configuredMode ||
      historyLoading ||
      activeConversation?.restored ||
      !prompt ||
      !isModelSelection(selectedModel) ||
      prompt.length > 4000 ||
      requestInProgress.current ||
      hasPendingInputs || activeConversation?.observationPaused || activeConversation?.retryInputRequestId
    ) {
      return;
    }

    const accountId = historyContext.current?.userId;
    if (!guest && !accountId) return;

    let attachment: ImageAttachment | undefined;
    if (image) {
      const validation = validateImageFile(image);
      if (!validation.valid) return;
      const previewUrl = URL.createObjectURL(image);
      attachmentUrls.current.add(previewUrl);
      attachment = {
        id: crypto.randomUUID(),
        name: image.name,
        mimeType: validation.mimeType,
        size: image.size,
        previewUrl,
      };
    }

    const epoch = generation.current;
    const isCurrent = () => generation.current === epoch;
    requestInProgress.current = true;

    // Reuse the local conversation ID
    const conversationId =
      activeConversationId ?? crypto.randomUUID();

    // Retrieve the existing fal Agent conversation ID
    const agentConversationId =
      activeConversation?.agentConversationId;

    const userMessage: ChatMessageType = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
      attachment,
      selectedModel,
      timestamp: new Date().toISOString(),
    };

    // Create or update the conversation
    setConversations((previous) => {
      const existing = previous.find(
        (conversation) =>
          conversation.id === conversationId
      );

      if (existing) {
        return previous.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                messages: [
                  ...conversation.messages,
                  userMessage,
                ],
              }
            : conversation
        );
      }

      return [
        {
          id: conversationId,
          title: prompt.slice(0, 40),
          mode: configuredMode,
          messages: [userMessage],
        },
        ...previous,
      ];
    });

    setActiveConversationId(conversationId);
    setIsLoading(true);

    try {
      // Prepare the backend request
      const chatRequest: ChatRequest = {
        message: prompt,
        conversationId,
        agentConversationId,
        selectedModel,
      };

      let data: ChatResponse;
      if (guest) {
        data = await runGuestAgent(chatRequest, Boolean(image));
        if (data.error) throw new Error(data.error);
      } else {
      // Keep JSON for text-only requests; use multipart for images.
      let requestOptions: RequestInit;
      if (image) {
        const form = new FormData();
        form.append("message", prompt);
        form.append("selectedModel", selectedModel);
        form.append("conversationId", conversationId);
        if (agentConversationId) {
          form.append("agentConversationId", agentConversationId);
        }
        form.append("image", image, image.name);
        requestOptions = { method: "POST", body: form };
      } else {
        requestOptions = {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(chatRequest),
        };
      }
      const headers = new Headers(requestOptions.headers);
      if (accountId) headers.set("X-CreativeFlow-User", accountId);
      const response = await fetch("/api/chat", { ...requestOptions, headers });

      // Parse the backend response
      data = await response.json();

      // Handle unsuccessful HTTP responses
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : "Unable to process your request."
        );
      }

      }
      if (!isCurrent()) return;
      // Validate essential response fields
      if (
        typeof data.message !== "string" ||
        data.mode !== configuredMode
      ) {
        throw new Error("Invalid Agent response.");
      }

      // Attach the server-confirmed durable ID to the original user message.
      const storedAttachment = attachment && accountId &&
        isOwnedImageStorageId(data.attachmentStorageId, accountId, "upload")
          ? { ...attachment, storageId: data.attachmentStorageId }
          : attachment;

      // Create the assistant message
      const assistantMessage: ChatMessageType = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.message,
        media: displayMedia(data.media, accountId),
        mode: data.mode,
        status: data.status,
        pendingInputs: data.pendingInputs,
        timestamp: new Date().toISOString(),
      };

      // Store the response and Agent conversation details
      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,

                agentConversationId:
                  data.mode === "live"
                    ? data.agentConversationId ??
                      conversation.agentConversationId
                    : undefined,

                responseId: data.responseId,

                mode: data.mode,

                status: data.status,

                phase: data.phase,

                pendingInputs:
                  data.pendingInputs ?? [],

                messages: [
                  ...conversation.messages.map(message =>
                    message.id === userMessage.id && storedAttachment
                      ? { ...message, attachment: storedAttachment }
                      : message
                  ),
                  assistantMessage,
                ],
              }
            : conversation
        )
      );

      await observe(data, conversationId, assistantMessage.id, setConversations, guest, isCurrent, accountId);
    } catch (error) {
      if (!isCurrent()) return;
      // Display handled request errors in chat without triggering the dev overlay.
      console.warn("Chat request unsuccessful:", error instanceof Error ? error.message : "Unknown error");

      const errorMessage: ChatMessageType = {
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          error instanceof Error
            ? error.message
            : "Unable to process your request. Please try again.",
        timestamp: new Date().toISOString(),
      };

      // Add the error message to the conversation
      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                messages: [
                  ...conversation.messages,
                  errorMessage,
                ],
              }
            : conversation
        )
      );

    } finally {
      if (isCurrent()) {
        requestInProgress.current = false;
        setIsLoading(false);
      }
    }
  };

  // Submit a clarification answer or explicit approval decision
  const handleAgentAnswer = async (
    inputRequestId: string,
    answer: AgentAnswer
  ) => {
    if (!canUseWorkspace || requestInProgress.current || !activeConversation || activeConversation.restored) return;

    const { id: conversationId, responseId, mode } = activeConversation;

    if ((mode !== "live" && mode !== "mock") || !responseId) return;
    if (!pendingInputs.some((input) => input.id === inputRequestId)) return;

    const accountId = historyContext.current?.userId;
    if (!guest && !accountId) return;
    const epoch = generation.current;
    const isCurrent = () => generation.current === epoch;
    requestInProgress.current = true;
    setIsLoading(true);

    try {
      const answerRequest: AgentAnswerRequest = {
        conversationId,
        responseId,
        inputRequestId,
        answer,
      };

      const response = guest ? null : await fetch("/api/chat/answer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accountId ? { "X-CreativeFlow-User": accountId } : {}),
        },
        body: JSON.stringify(answerRequest),
      });

      const data: ChatResponse = response ? await response.json() : await runGuestAgentAnswer(answerRequest);
      if (!isCurrent()) return;

      if ((response && !response.ok) || data.error) {
        throw new Error(data.error || "Unable to submit your answer.");
      }

      if (typeof data.message !== "string" || data.mode !== mode) {
        throw new Error("Invalid Agent answer response.");
      }

      const userMessage: ChatMessageType = {
        id: crypto.randomUUID(),
        role: "user",
        content: answer.kind === "approval"
          ? (answer.decision === "approve" ? "Approved." : "Rejected.")
          : "Clarification answers submitted.",
        timestamp: new Date().toISOString(),
      };

      const assistantMessage: ChatMessageType = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.message,
        media: displayMedia(data.media, accountId),
        mode: data.mode,
        status: data.status,
        pendingInputs: data.pendingInputs,
        timestamp: new Date().toISOString(),
      };

      setConversations((previous) => previous.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              agentConversationId: data.agentConversationId ?? conversation.agentConversationId,
              responseId: data.responseId ?? responseId,
              mode: data.mode,
              status: data.status,
              phase: data.phase,
              pendingInputs: data.pendingInputs ?? [],
              messages: [...conversation.messages, userMessage, assistantMessage],
            }
          : conversation
      ));
      await observe(data, conversationId, assistantMessage.id, setConversations, guest, isCurrent, accountId);
    } catch (error) {
      if (!isCurrent()) return;
      // Handled answer errors are displayed in chat.
      console.warn("Agent answer request unsuccessful:", error instanceof Error ? error.message : "Unknown error");
      const errorMessage: ChatMessageType = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: error instanceof Error ? error.message : "Unable to submit your answer.",
        timestamp: new Date().toISOString(),
      };

      // Preserve pending requests so the user can retry.
      setConversations((previous) => previous.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, messages: [...conversation.messages, errorMessage] }
          : conversation
      ));
    } finally {
      if (isCurrent()) {
        requestInProgress.current = false;
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
        />
      )}

      {/* Responsive sidebar */}
      <div
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 h-full transition-transform duration-200 md:static md:shrink-0 md:translate-x-0 ${
          sidebarOpen
            ? "visible translate-x-0"
            : "invisible -translate-x-full md:visible"
        }`}
      >
        <Sidebar
          onNewChat={handleNewChat}
          conversations={canUseWorkspace ? conversations : []}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onOpenImages={canUseWorkspace ? handleOpenImages : undefined}
          isImagesActive={showImages}
          mode={currentMode}
          isGuest={guest}
          isLoading={isLoading}
        />
      </div>

      {/* Main workspace */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">

        {/* Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 sm:px-6">

          <div className="flex min-w-0 items-center gap-3">

            {/* Mobile menu button */}
            <button
              type="button"
              aria-label="Open sidebar"
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-border p-2 text-muted hover:bg-surface md:hidden"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold">
                {showImages ? "Creative Library" : "Creative Workspace"}
              </h2>

              <p className="mt-1 text-xs text-muted">
                {showImages ? "Your generated images" : "Imagine. Create. Refine."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
          {/* Dynamic execution mode */}
          <span
            className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] ${
              currentMode === "live"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                currentMode === "live"
                  ? "bg-emerald-400"
                  : "bg-amber-400"
              }`}
            />

            {modeLabel}
          </span>
          <ThemeToggle />
          {authenticated === null ? (
            <span className="text-xs text-muted">Checking session…</span>
          ) : authenticated ? (
            <button type="button" onClick={handleLogout}
              disabled={loggingOut || isLoading || historySaving || gallery.status === "saving"}
              className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface disabled:opacity-50">
              {loggingOut ? "Signing out…" : "Logout"}
            </button>
          ) : (
            <a href="/login" className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover">Login</a>
          )}
          </div>
        </header>
        {guest && <p className="border-b border-border px-4 py-2 text-center text-xs text-muted">Guest Demo: static previews only. Prompts and attachments stay in this browser. Chats disappear on refresh. <a href="/signup" className="text-accent-light underline">Create account</a></p>}
        {authError && <p role="alert" className="p-2 text-center text-xs text-amber-700 dark:text-amber-400">{authError}</p>}
        {authenticated && !authError && (
          <div className="shrink-0 border-b border-border px-4 py-1.5 text-center text-[11px] text-muted" role="status">
            {historyLoading ? "Loading saved chats…" :
              historySaving ? "Saving chat history…" :
              historySaveError ? (
                <>
                  <span className="text-amber-700 dark:text-amber-400">{historySaveError}</span>
                  <button type="button" onClick={retryHistorySave} className="ml-2 text-accent-light underline">Retry save</button>
                </>
              ) : historySaved ? "Chat history saved" :
                "Chats and available images are saved automatically"}
            {historyLoadError && <p className="mt-1 text-amber-700 dark:text-amber-400">{historyLoadError}</p>}
          </div>
        )}

        {showImages ? (
          <ImageGallery
            images={galleryImages}
            onNewChat={handleNewChat}
            onSelectConversation={handleSelectConversation}
            onRemoveImages={handleRemoveGalleryImages}
            loading={gallery.status === "loading" || historyLoading}
            unavailable={gallery.status === "unavailable"}
            saving={gallery.status === "saving"}
            error={gallery.error}
          />
        ) : (
          <>
        {/* Conversation area */}
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">

          {messages.length === 0 ? (

            /* Welcome screen */
            <div className="flex min-h-full items-start justify-center px-4 pt-4 pb-7 sm:px-5 sm:pt-5">
              <div className="w-full max-w-2xl text-center">

                {/* Application symbol */}
                <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 text-2xl text-accent-light">
                  ✦
                </div>

                <p className="mb-1 text-[11px] font-medium uppercase tracking-widest text-accent-light">
                  Your AI Creative Agent
                </p>

                <h1 className="text-xl font-bold tracking-tight sm:text-[22px]">
                  What will you create today?
                </h1>

                <p className="mx-auto mt-2 max-w-lg text-[13px] leading-snug text-muted">
                  Create original images and refine them through natural conversation.
                </p>

                {/* Prompt suggestion cards */}
                <div className="mx-auto mt-4 grid w-full max-w-[540px] grid-cols-1 gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion.title}
                      type="button"
                      onClick={() =>
                        handleSend(suggestion.prompt)
                      }
                      disabled={!canUseWorkspace || isLoading || !configuredMode || historyLoading}
                      className="group rounded-xl border border-border bg-surface p-2 text-left transition-colors hover:border-accent/60 hover:bg-accent/5 disabled:opacity-50"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md bg-surface-hover text-xs">
                          {suggestion.icon}
                        </span>

                        <h3 className="text-xs font-semibold transition-colors group-hover:text-accent-light">
                          {suggestion.title}
                        </h3>
                      </div>

                      <p className="mt-1 text-[11px] leading-snug text-muted">
                        {suggestion.prompt}
                      </p>
                    </button>
                  ))}
                </div>

              </div>
            </div>
          ) : (

            /* Active conversation */
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-10 sm:px-6">

              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                />
              ))}

              {/* Processing indicator */}
              {isLoading && (
                <div
                  role="status"
                  className="flex items-center gap-3"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-xl text-accent-light">
                    ✦
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent/20 border-t-accent-light" />

                    <span className="text-sm text-muted">
                      {activeConversation?.status === "queued" ? "Waiting in queue..." : "Processing your request..."}
                    </span>
                  </div>
                </div>
              )}

              {/* Agent execution status */}
              {!isLoading &&
                activeConversation?.status && (
                  <div className="rounded-lg border border-border bg-surface px-4 py-3 text-xs text-muted">

                    <p>
                      Agent status:{" "}
                      <span className="font-medium text-accent-light">
                        {hasPendingInputs ? "Waiting for your input" : activeConversation.status.replaceAll("_", " ")}
                      </span>
                    </p>

                    {activeConversation.phase && (
                      <p className="mt-1">
                        Phase: {activeConversation.phase.replaceAll("_", " ")}
                      </p>
                    )}
                  </div>
                )}

              {/* Pending Agent input requests */}
              {hasPendingInputs && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                    Additional input required
                  </h3>

                  {pendingInputs.map((input) => (
                    <AgentInputCard
                      key={`${activeConversationId}-${activeConversation?.responseId}-${input.id}`}
                      input={input}
                      mode={currentMode === "live" || currentMode === "mock" ? currentMode : undefined}
                      isLoading={isLoading || Boolean(activeConversation?.observationPaused || activeConversation?.retryInputRequestId) || (currentMode !== "live" && currentMode !== "mock") || !activeConversation?.responseId}
                      onSubmit={handleAgentAnswer}
                    />
                  ))}

                  {currentMode === "mock" && (
                    <p className="text-xs text-muted">
                      Mock simulation only. No external API calls or AI generation.
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleNewChat}
                    className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent-light hover:bg-accent/20 disabled:opacity-50"
                  >
                    Start a new chat
                  </button>
                </div>
              )}

              
            </div>
          )}
        </div>

        {configError && !configuredMode && (
          <p role="alert" className="border-t border-border p-3 text-center text-sm text-amber-700 dark:text-amber-400">
            Unable to confirm the server mode. Refresh after checking the server configuration.
          </p>
        )}
        {/* Prompt input */}
        {!canUseWorkspace ? (
          <div className="border-t border-border p-5 text-center text-sm text-muted">
            {authenticated === null ? "Checking your session…" : loggingOut ? "Signing out…" : (
              <>Please <a href="/login" className="font-medium text-accent-light underline">log in</a> to generate and edit images.</>
            )}
          </div>
        ) : historyLoading ? (
          <div className="border-t border-border p-4 text-center text-xs text-muted">
            Loading your saved chats…
          </div>
        ) : activeConversation?.restored ? (
          <div className="border-t border-border p-4 text-center text-xs text-muted">
            Saved {activeConversation.mode === "live" ? "Live" : "Mock"} chat · Read-only history. Start a new chat to continue creating.
            <button type="button" onClick={handleNewChat} className="ml-3 font-medium text-accent-light underline">New Chat</button>
          </div>
        ) : activeConversation?.observationPaused || activeConversation?.retryInputRequestId ? (
          <div className="border-t border-border p-4 text-center text-sm text-muted">
            Observation paused. Check the existing execution before starting another request.
            <button type="button" onClick={handleNewChat} className="ml-3 text-accent-light underline">Start a new chat</button>
          </div>
        ) : hasPendingInputs ? (
          <div className="border-t border-border px-4 py-4 text-center text-sm text-muted">
            Complete the questions or approval above to continue.
          </div>
        ) : (
          <ChatInput
            isGuest={guest}
            key={`${guest ? "guest" : "account"}-${activeConversationId ?? "new-chat"}`}
            mode={configuredMode}
            onSend={handleSend}
            isLoading={isLoading || !configuredMode}
          />
        )}
          </>
        )}
      </main>
    </div>
  );
}