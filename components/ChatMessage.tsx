
"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";

import type {
  ChatMessage as ChatMessageType,
  ImageAttachment,
} from "@/lib/types";

import { formatImageSize } from "@/lib/image-validation";

import MediaPreview from "./MediaPreview";

interface ChatMessageProps {
  message: ChatMessageType;
}

// Display the original image attached by the user
function OriginalImagePreview({
  attachment,
}: {
  attachment: ImageAttachment;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="mb-3 w-full max-w-[280px] overflow-hidden rounded-xl border border-border bg-background">

      {/* Original image */}
      {!imageFailed ? (
        <img
          src={attachment.previewUrl}
          alt={`Original uploaded image: ${attachment.name}`}
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
          className="max-h-[260px] w-full object-contain"
        />
      ) : (
        <div className="flex min-h-28 flex-col items-center justify-center gap-2 p-4 text-center">

          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="text-muted"
          >
            <rect
              x="3"
              y="3"
              width="18"
              height="18"
              rx="2"
            />

            <circle cx="8.5" cy="8.5" r="1.5" />

            <path d="m21 15-5-5L5 21" />
          </svg>

          <p className="text-xs font-medium text-muted">
            Image preview unavailable
          </p>

        </div>
      )}

      {/* Original image information */}
      <div className="border-t border-border px-2.5 py-2">

        <div className="mb-1 flex items-center gap-1.5">

          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-accent-light"
          >
            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49L13.66 1.85a4 4 0 0 1 5.66 5.66l-9.9 9.9a2 2 0 0 1-2.83-2.83l9.19-9.19" />
          </svg>

          <span className="text-[11px] font-semibold text-accent-light">
            Original image
          </span>

        </div>

        <p
          title={attachment.name}
          className="truncate text-xs font-medium text-foreground"
        >
          {attachment.name}
        </p>

        <p className="mt-0.5 text-[10px] text-muted">
          {formatImageSize(attachment.size)}
          {" · Uploaded from device"}
        </p>

      </div>

    </div>
  );
}

export default function ChatMessage({
  message,
}: ChatMessageProps) {
  const isUser = message.role === "user";

  const [copyStatus, setCopyStatus] =
    useState<"idle" | "copied" | "error">("idle");

  // Original user attachment
  const hasAttachment =
    isUser && Boolean(message.attachment);

  // AI-generated media only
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
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-lg text-accent-foreground sm:h-9 sm:w-9 sm:text-xl"
        >
          ✦
        </div>
      )}

      {/* Message container */}
      <div
        className={`min-w-0 rounded-2xl px-3 py-3 sm:px-4 sm:py-4 ${
          isUser
            ? `${
                hasAttachment
                  ? "w-full max-w-[min(85%,340px)]"
                  : "max-w-[85%]"
              } rounded-tr-sm border border-accent/20 bg-surface-hover text-foreground`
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
              <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Mock
              </span>
            )}

          </div>

        </div>

        {/* Original image uploaded by the user */}
        {hasAttachment && message.attachment && (
          <OriginalImagePreview
            key={message.attachment.id}
            attachment={message.attachment}
          />
        )}

        {/* Message text */}
        {message.content && (
          <div className="whitespace-pre-wrap wrap-break-word text-sm leading-7 text-foreground">
            {message.content}
          </div>
        )}

        {/* Generated or edited image preview */}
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
                className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-muted transition-colors hover:bg-surface-hover hover:text-accent-light focus-visible:outline-2 focus-visible:outline-accent-light"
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
                      className="text-emerald-700 dark:text-emerald-400"
                    >
                      <path d="m20 6-11 11-5-5" />
                    </svg>

                    <span className="text-emerald-700 dark:text-emerald-400">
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
                  : copyStatus === "copied"
                    ? "Message copied"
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
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-light bg-surface-hover text-accent-light sm:h-9 sm:w-9"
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
