
"use client";

import { useState } from "react";
import type {
  ChatMessage as ChatMessageType,
} from "@/lib/types";

import MediaPreview from "./MediaPreview";

interface ChatMessageProps {
  message: ChatMessageType;
}

export default function ChatMessage({
  message,
}: ChatMessageProps) {
  const isUser = message.role === "user";

  const [copyStatus, setCopyStatus] =
    useState<"idle" | "copied" | "error">("idle");

  const hasMedia =
    !isUser &&
    (message.media?.some(
      (asset) => asset.type === "image"
    ) ?? false);

  const isMock =
    !isUser && message.mode === "mock";

  // Format the message timestamp
  const messageDate = new Date(message.timestamp);

  const formattedTime = Number.isNaN(
    messageDate.getTime()
  )
    ? ""
    : messageDate.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

  // Copy message text
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(
        message.content
      );

      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <article
      aria-label={
        isUser
          ? "Your message"
          : "CreativeFlow AI response"
      }
      className={`flex w-full items-start gap-2 sm:gap-3 ${
        isUser
          ? "justify-end"
          : "justify-start"
      }`}
    >

      {/* Assistant avatar */}
      {!isUser && (
        <div
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-lg text-white sm:h-9 sm:w-9 sm:text-xl"
        >
          ✦
        </div>
      )}

      {/* Message container */}
      <div
        className={`min-w-0 rounded-2xl px-3 py-3 sm:px-4 sm:py-4 ${
          isUser
            ? "max-w-[85%] rounded-tr-sm border border-accent/30 bg-accent/10 text-foreground"
            : `${
                hasMedia
                  ? "w-full max-w-[calc(100%-44px)] sm:max-w-[calc(100%-48px)]"
                  : "max-w-[85%] sm:max-w-[90%]"
              } rounded-tl-sm border border-border bg-surface text-foreground`
        }`}
      >

        {/* Message header */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">

            {/* Sender name */}
            <p
              className={`text-xs font-semibold ${
                isUser
                  ? "text-accent-muted"
                  : "text-accent-light"
              }`}
            >
              {isUser
                ? "You"
                : "CreativeFlow AI"}
            </p>

            {/* Mock response indicator */}
            {isMock && (
              <span className="rounded-md border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-400">
                Mock
              </span>
            )}
          </div>
        </div>

        {/* Message text */}
        {message.content && (
          <div className="whitespace-pre-wrap wrap-break-word text-sm leading-7 text-foreground">
            {message.content}
          </div>
        )}

        {/* Generated image preview */}
        {hasMedia && message.media && (
          <MediaPreview media={message.media} />
        )}

        {/* Message footer */}
        <div
          className={`mt-3 flex items-center gap-3 ${
            isUser
              ? "justify-end"
              : "justify-between"
          }`}
        >

          {/* Assistant message actions */}
          {!isUser && message.content && (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                title="Copy message"
                aria-label="Copy assistant message"
                className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-muted transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent-light"
              >
                {copyStatus === "copied" ? (
                  <>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="text-emerald-400"
                    >
                      <path d="m20 6-11 11-5-5" />
                    </svg>

                    <span className="text-emerald-400">
                      Copied
                    </span>
                  </>
                ) : (
                  <>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect
                        x="8"
                        y="8"
                        width="12"
                        height="12"
                        rx="2"
                      />

                      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
                    </svg>

                    <span>Copy</span>
                  </>
                )}
              </button>

              <span
                role="status"
                className="text-[10px] text-muted"
              >
                {copyStatus === "error"
                  ? "Copy unavailable"
                  : ""}
              </span>
            </div>
          )}

          {/* Message timestamp */}
          {formattedTime && (
            <time
              dateTime={message.timestamp}
              className="ml-auto shrink-0 text-[10px] tabular-nums text-muted"
            >
              {formattedTime}
            </time>
          )}
        </div>
      </div>

      {/* User avatar */}
      {isUser && (
        <div
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-light bg-surface-hover text-muted sm:h-9 sm:w-9"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />

            <circle cx="12" cy="7" r="4" />
          </svg>
        </div>
      )}
    </article>
  );
}
