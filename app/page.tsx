"use client";

import { useState, useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { validateImageFile } from "@/lib/image-validation";
import { isModelSelection, type ModelSelection } from "@/lib/models";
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
  ChatResponse,
  AgentMode,
  PendingInput,
  AgentAnswer,
  AgentAnswerRequest,
  AgentStatusRequest,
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
  isCurrent: () => boolean
) {
  let data = initial;
  const deadline = Date.now() + 300_000;
  const apply = (snapshot: ChatResponse, paused = false) => {
    if (!isCurrent()) return;
    const content = [snapshot.message, snapshot.executionError,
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
        ...m, content, media: snapshot.media, status: snapshot.status,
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
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request), cache: "no-store",
        signal: AbortSignal.timeout(Math.min(15000, Math.max(1, deadline - Date.now())))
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
  const guest = authenticated === false && !authError;
  const canUseWorkspace = authenticated !== null && !authError && !loggingOut;


  useEffect(() => {
    const controller = new AbortController();
    // Capture the ref object, not its numeric value, so cleanup invalidates the latest epoch.
    const generationRef = generation;
    async function checkSession() {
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

  async function handleLogout() {
    if (loggingOut || requestInProgress.current) return;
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

  // Derive the gallery from existing assistant messages, without API calls.
  const galleryImages: GalleryImage[] = canUseWorkspace
    ? conversations.flatMap((conversation) =>
        conversation.messages.flatMap((message) =>
          message.role !== "assistant" ? [] :
            (message.media ?? []).flatMap((asset, index) =>
              asset.type !== "image" ? [] : [{
                id: `${conversation.id}-${message.id}-${index}`,
                url: asset.url,
                conversationId: conversation.id,
                conversationTitle: conversation.title,
                timestamp: message.timestamp,
                model: asset.model,
                mode: message.mode ?? conversation.mode,
              }]
            )
        )
      )
    : [];

  const currentMode = activeConversation?.mode ?? configuredMode;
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
      !prompt ||
      !isModelSelection(selectedModel) ||
      prompt.length > 4000 ||
      requestInProgress.current ||
      hasPendingInputs || activeConversation?.observationPaused || activeConversation?.retryInputRequestId
    ) {
      return;
    }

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
      const response = await fetch("/api/chat", requestOptions);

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

      // Create the assistant message
      const assistantMessage: ChatMessageType = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.message,
        media: data.media,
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
                  ...conversation.messages,
                  assistantMessage,
                ],
              }
            : conversation
        )
      );

      await observe(data, conversationId, assistantMessage.id, setConversations, guest, isCurrent);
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
    if (!canUseWorkspace || requestInProgress.current || !activeConversation) return;

    const { id: conversationId, responseId, mode } = activeConversation;

    if ((mode !== "live" && mode !== "mock") || !responseId) return;
    if (!pendingInputs.some((input) => input.id === inputRequestId)) return;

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
        headers: { "Content-Type": "application/json" },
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
        media: data.media,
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
      await observe(data, conversationId, assistantMessage.id, setConversations, guest, isCurrent);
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
              disabled={loggingOut || isLoading}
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

        {showImages ? (
          <ImageGallery
            images={galleryImages}
            onNewChat={handleNewChat}
            onSelectConversation={handleSelectConversation}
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
                      disabled={!canUseWorkspace || isLoading || !configuredMode}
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