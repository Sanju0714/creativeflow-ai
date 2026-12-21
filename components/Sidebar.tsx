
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

  mode?: AgentMode;

  isLoading?: boolean;
}

export default function Sidebar({
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  mode,
  isLoading = false,
}: SidebarProps) {
  const isLive = mode === "live";
  const isMock = mode === "mock";

  const modeLabel = isLive
    ? "Live Mode"
    : isMock
      ? "Mock Mode"
      : "Mode not confirmed";

  const modeDescription = isLive
    ? "Connected to fal Agent SDK"
    : isMock
      ? "Simulation · No API generation"
      : "Creative workspace ready";

  const modeDotColor = isLive
    ? "bg-emerald-400"
    : isMock
      ? "bg-amber-400"
      : "bg-zinc-500";

  const modeTextColor = isLive
    ? "text-emerald-400"
    : isMock
      ? "text-amber-400"
      : "text-muted";

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-background p-4 text-foreground">

      {/* Application branding */}
      <div className="mb-7">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-2xl text-white">
            ✦
          </div>

          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight">
              CreativeFlow
              <span className="text-accent-light">
                {" "}AI
              </span>
            </h1>

            <p className="mt-0.5 text-[10px] text-muted">
              AI Creative Workspace
            </p>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-muted">
          Imagine, create and refine images through
          natural conversation.
        </p>
      </div>

      {/* New conversation button */}
      <button
        type="button"
        onClick={onNewChat}
        disabled={isLoading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className="text-xl leading-none"
          aria-hidden="true"
        >
          +
        </span>

        New Chat
      </button>

      {/* Conversation history */}
      <div className="mt-7 min-h-0 flex-1 overflow-y-auto">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Recent Chats
          </h2>

          {conversations.length > 0 && (
            <span className="rounded-md bg-surface px-2 py-0.5 text-[10px] text-muted">
              {conversations.length}
            </span>
          )}
        </div>

        {conversations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-4">
            <p className="text-xs font-medium text-foreground">
              No conversations yet
            </p>

            <p className="mt-2 text-xs leading-relaxed text-muted">
              Start a new chat to bring your creative
              ideas to life.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {conversations.map((conversation) => {
              const isActive =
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
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50 ${
                    isActive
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
      <div className="mt-4 border-t border-border pt-4">
        <div className="rounded-xl border border-border bg-surface/50 p-3">
          <div
            className="flex items-center gap-2"
            role="status"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${modeDotColor}`}
              aria-hidden="true"
            />

            <span
              className={`text-xs font-semibold ${modeTextColor}`}
            >
              {modeLabel}
            </span>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            {modeDescription}
          </p>
        </div>

        <div className="mt-4">
          <p className="text-[10px] text-muted">
            Powered by fal Agent SDK
          </p>

          <p className="mt-1 text-[10px] text-zinc-500">
            CreativeFlow AI · V1.0
          </p>
        </div>
      </div>
    </aside>
  );
}
