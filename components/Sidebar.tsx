
"use client";

import type { AgentMode } from "@/lib/types";

interface SidebarProps {
  onNewChat: () => void;

  conversations: {
    id: string;
    title: string;
  }[];

  activeConversationId?: string;

  onSelectConversation: (id: string) => void;

  onOpenImages?: () => void;

  isImagesActive?: boolean;

  mode?: AgentMode;

  isLoading?: boolean;

  isGuest?: boolean;
}

export default function Sidebar({
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  onOpenImages,
  isImagesActive = false,
  mode,
  isLoading = false,
  isGuest = false,
}: SidebarProps) {
  const isLive = !isGuest && mode === "live";
  const isMock = isGuest || mode === "mock";

  const modeLabel = isGuest
    ? "Guest Demo"
    : isLive
      ? "Live Mode"
      : isMock
        ? "Mock Mode"
        : "Mode not confirmed";

  const modeDescription = isGuest
    ? "Browser simulation · No API credits"
    : isLive
      ? "fal Agent SDK · Live requests"
      : isMock
        ? "Simulation · No API generation"
        : "Creative workspace ready";

  const modeDotColor = isLive
    ? "bg-emerald-600 dark:bg-emerald-400"
    : isMock
      ? "bg-amber-600 dark:bg-amber-400"
      : "bg-muted";

  const modeTextColor = isLive
    ? "text-emerald-700 dark:text-emerald-400"
    : isMock
      ? "text-amber-700 dark:text-amber-400"
      : "text-muted";

  return (
    <aside className="flex h-full w-[190px] shrink-0 flex-col border-r border-border bg-surface p-3 text-foreground">

      {/* Application branding */}
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-lg text-accent-foreground">
            ✦
          </div>

          <div className="min-w-0">
            <h1 className="whitespace-nowrap text-sm font-bold tracking-tight">
              CreativeFlow
              <span className="text-accent-light">
                {" "}AI
              </span>
            </h1>

            <p className="mt-0.5 text-[9px] text-muted">
              AI Creative Workspace
            </p>
          </div>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Imagine, create and refine images through
          natural conversation.
        </p>
      </div>

      {/* New conversation button */}
      <button
        type="button"
        onClick={onNewChat}
        disabled={isLoading}
        className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-[13px] font-semibold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className="text-base leading-none"
          aria-hidden="true"
        >
          +
        </span>

        New Chat
      </button>

      {/* Workspace navigation */}
      <nav
        aria-label="Workspace navigation"
        className="mt-2"
      >
        <button
          type="button"
          onClick={onOpenImages}
          disabled={isLoading || !onOpenImages}
          aria-current={
            isImagesActive ? "page" : undefined
          }
          className={`flex min-h-9 w-full items-center gap-2 rounded-lg border px-2 py-2 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50 ${
            isImagesActive
              ? "border-accent/30 bg-accent/10 text-accent-light"
              : "border-transparent text-muted hover:bg-surface-hover hover:text-foreground"
          }`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect
              x="6"
              y="6"
              width="15"
              height="15"
              rx="2"
            />

            <circle cx="11" cy="11" r="1.5" />

            <path d="m21 16-4-4-7 9" />

            <path d="M17 3H5a2 2 0 0 0-2 2v12" />
          </svg>

          <span className="flex-1">
            Images
          </span>
        </button>
      </nav>

      {/* Conversation history */}
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto border-t border-border pt-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            {isGuest ? "Temporary Chats" : "Recent Chats"}
          </h2>

          {conversations.length > 0 && (
            <span className="rounded-md bg-surface-hover px-1.5 py-0.5 text-[10px] text-muted">
              {conversations.length}
            </span>
          )}
        </div>

        {conversations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-2.5">
            <p className="text-[11px] font-medium text-foreground">
              No conversations yet
            </p>

            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Start a new chat to bring your creative
              ideas to life.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {conversations.map((conversation) => {
              const isActive =
                !isImagesActive &&
                activeConversationId === conversation.id;

              return (
                <button
                  type="button"
                  key={conversation.id}
                  title={conversation.title}
                  aria-current={
                    isActive ? "true" : undefined
                  }
                  disabled={isLoading}
                  onClick={() =>
                    onSelectConversation(conversation.id)
                  }
                  className={`flex min-h-8 w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50 ${
                    isActive
                      ? "border-accent/30 bg-accent/10 text-accent-light"
                      : "border-transparent text-muted hover:bg-surface-hover hover:text-foreground"
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
                  </svg>

                  <span className="min-w-0 flex-1 truncate">
                    {conversation.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Dynamic application status */}
      <div className="mt-3 border-t border-border pt-2.5">
        <div className="rounded-lg border border-border bg-background p-2">
          <div
            className="flex items-center gap-2"
            role="status"
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${modeDotColor}`}
              aria-hidden="true"
            />

            <span
              className={`text-[11px] font-semibold ${modeTextColor}`}
            >
              {modeLabel}
            </span>
          </div>

          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
            {modeDescription}
          </p>

          {isGuest && (
            <p className="mt-1 text-[10px] leading-relaxed text-muted">
              Temporary chats and images.
              Cleared on refresh.
            </p>
          )}
        </div>

        <div className="mt-2.5">
          <p className="text-[10px] text-muted">
            {isGuest
              ? "CreativeFlow Browser Demo"
              : "Powered by fal Agent SDK"}
          </p>

          <p className="mt-0.5 text-[10px] text-muted">
            CreativeFlow AI · V1.0
          </p>
        </div>
      </div>
    </aside>
  );
}
