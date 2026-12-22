
"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useState,
  useRef,
  useEffect,
  type FormEvent,
  type KeyboardEvent,
  type ChangeEvent,
} from "react";

import CreativeBriefBuilder from "./CreativeBriefBuilder";
import ModelSelector from "./ModelSelector";
import { DEFAULT_MODEL, type ModelSelection } from "@/lib/models";

import {
  validateImageFile,
  formatImageSize,
} from "@/lib/image-validation";

import type {
  PendingImageAttachment,
  AgentMode,
} from "@/lib/types";

interface ChatInputProps {
  onSend: (
    message: string,
    image?: File,
    model?: ModelSelection
  ) => void;
  isLoading: boolean;
  mode?: AgentMode;
  isGuest?: boolean;
}

const MAX_CHARACTERS = 4000;

export default function ChatInput({
  onSend,
  isLoading,
  mode,
  isGuest = false,
}: ChatInputProps) {
  const [message, setMessage] = useState("");
  const [selectedModel, setSelectedModel] = useState<ModelSelection>(DEFAULT_MODEL);
  const [builderOpen, setBuilderOpen] = useState(false);

  const [attachment, setAttachment] =
    useState<PendingImageAttachment | null>(null);

  const [attachmentError, setAttachmentError] =
    useState("");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const submissionLock = useRef(false);

  const characterCount = message.length;

  const isNearLimit =
    characterCount >= MAX_CHARACTERS * 0.9;

  const isAtLimit =
    characterCount >= MAX_CHARACTERS;

  const canSend =
    message.trim().length > 0 &&
    characterCount <= MAX_CHARACTERS &&
    !isLoading;

  // Automatically resize the prompt textarea
  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) return;

    textarea.style.height = "auto";

    textarea.style.height =
      `${Math.min(
        Math.max(textarea.scrollHeight, 32),
        160
      )}px`;
  }, [message]);

  useEffect(() => {
    if (!isLoading) {
      submissionLock.current = false;
    }
  }, [isLoading]);

  // Release local image preview when the composer unmounts
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  // Remove the current image attachment
  function removeAttachment() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setAttachment(null);
    setAttachmentError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  // Select and validate an image from the device
  function handleImageSelection(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    // Allow selecting the same file again
    event.target.value = "";

    if (!file || isLoading) return;

    const validation = validateImageFile(file);

    if (!validation.valid) {
      setAttachmentError(validation.error);
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    const previewUrl = URL.createObjectURL(file);

    previewUrlRef.current = previewUrl;

    setAttachment({
      id: crypto.randomUUID(),
      name: file.name,
      mimeType: validation.mimeType,
      size: file.size,
      previewUrl,
      file,
    });

    setAttachmentError("");
    textareaRef.current?.focus();
  }

  // Insert the structured prompt into the composer
  function useBuiltPrompt(prompt: string) {
    if (
      isLoading ||
      !prompt.trim() ||
      prompt.length > MAX_CHARACTERS
    ) {
      return;
    }

    setMessage(prompt);
    setBuilderOpen(false);
    textareaRef.current?.focus();
  }

  // Submit the prompt and optional image file
  function sendMessage() {
    const trimmedMessage = message.trim();

    if (
      !trimmedMessage ||
      isLoading ||
      submissionLock.current ||
      trimmedMessage.length > MAX_CHARACTERS
    ) {
      return;
    }

    submissionLock.current = true;

    try {
      onSend(trimmedMessage, attachment?.file, selectedModel);

      setMessage("");
      setBuilderOpen(false);
      removeAttachment();
    } finally {
      // The parent also guards active requests.
      submissionLock.current = false;
    }
  }

  function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    sendMessage();
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (event.nativeEvent.isComposing) return;

    if (
      event.key === "Enter" &&
      !event.shiftKey
    ) {
      event.preventDefault();

      if (!event.repeat) {
        sendMessage();
      }
    }
  }

  return (
    <div className="mx-auto w-full max-w-[690px] shrink-0 px-3 pb-3 pt-3 sm:px-4">

      {/* Creative Brief Builder */}
      {builderOpen && !isLoading && (
        <CreativeBriefBuilder
          onUsePrompt={useBuiltPrompt}
          onClose={() => setBuilderOpen(false)}
          disabled={isLoading}
        />
      )}

      {/* Prompt composer */}
      <form
        onSubmit={handleSubmit}
        aria-busy={isLoading}
        className={`rounded-2xl border bg-surface px-3 py-2 shadow-lg shadow-black/5 transition-colors dark:shadow-black/20 ${
          isLoading
            ? "border-border"
            : "border-border-light focus-within:border-accent"
        }`}
      >

        {/* Hidden image file selector */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageSelection}
          disabled={isLoading}
          aria-label="Select an image from your device"
          className="hidden"
        />

        {/* Selected image preview */}
        {attachment && (
          <div className="mb-2 rounded-xl border border-border bg-background p-2">

            <div className="flex items-center gap-2.5">

              <img
                src={attachment.previewUrl}
                alt="Selected image preview"
                className="h-14 w-14 shrink-0 rounded-lg border border-border object-cover"
              />

              <div className="min-w-0 flex-1">

                <p
                  title={attachment.name}
                  className="truncate text-xs font-medium text-foreground"
                >
                  {attachment.name}
                </p>

                <p className="mt-1 text-[11px] text-muted">
                  {formatImageSize(attachment.size)}
                  {" · Image attached"}
                </p>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    fileInputRef.current?.click()
                  }
                  className="mt-1 text-[11px] font-medium text-accent-light hover:underline disabled:opacity-50"
                >
                  Replace image
                </button>

              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={removeAttachment}
                aria-label="Remove attached image"
                title="Remove image"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="m18 6-12 12" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>

            </div>

            {/* Image privacy notice */}
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {isGuest
                ? "Guest Demo: Your image stays in your browser. Editing is simulated."
                : mode === "mock"
                  ? "Mock Mode: Your image is validated by our server but is not sent to fal. Editing is simulated."
                  : mode === "live"
                    ? "In Live Mode, submitting this image sends it to fal for AI processing. Avoid uploading sensitive images."
                    : "Execution mode is not confirmed. Avoid submitting sensitive images."}
            </p>

          </div>
        )}

        {/* Attachment validation error */}
        {attachmentError && (
          <div
            role="alert"
            className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
          >
            <span>{attachmentError}</span>

            <button
              type="button"
              onClick={() => setAttachmentError("")}
              aria-label="Dismiss attachment error"
              className="shrink-0 font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Prompt textarea */}
        <textarea
          ref={textareaRef}
          value={message}
          onChange={(event) =>
            setMessage(event.target.value)
          }
          onKeyDown={handleKeyDown}
          placeholder={
            isLoading
              ? "CreativeFlow AI is processing your request..."
              : attachment
                ? "Describe how you want to edit this image..."
                : "Describe an image to create or tell me how to edit it..."
          }
          aria-label="Image generation or editing prompt"
          aria-describedby="prompt-counter prompt-help"
          rows={1}
          maxLength={MAX_CHARACTERS}
          disabled={isLoading}
          className="block min-h-8 max-h-40 w-full resize-none overflow-y-auto bg-transparent px-1 py-1.5 text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />

        {/* Composer toolbar */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">

          <div className="flex flex-wrap items-center gap-2.5">

            {/* Attach image button */}
            <button
              type="button"
              disabled={isLoading}
              onClick={() =>
                fileInputRef.current?.click()
              }
              title="Attach a JPG, PNG or WebP image up to 3 MB"
              aria-label="Attach image"
              className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                attachment
                  ? "border-accent/30 bg-accent/10 text-accent-light"
                  : "border-border-light bg-background text-accent-light hover:border-accent/40 hover:bg-surface-hover"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49L13.66 1.85a4 4 0 0 1 5.66 5.66l-9.9 9.9a2 2 0 0 1-2.83-2.83l9.19-9.19" />
              </svg>

              {attachment
                ? "Replace Image"
                : "Attach Image"}
            </button>

            <ModelSelector
              value={selectedModel}
              onChange={setSelectedModel}
              disabled={isLoading}
            />

            {/* Creative Brief Builder button */}
            <button
              type="button"
              disabled={isLoading}
              aria-expanded={builderOpen && !isLoading}
              aria-controls={
                builderOpen && !isLoading
                  ? "creative-brief-builder"
                  : undefined
              }
              onClick={() =>
                setBuilderOpen((previous) => !previous)
              }
              className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                builderOpen
                  ? "border-accent/30 bg-accent/10 text-accent-light"
                  : "border-border-light bg-background text-accent-light hover:border-accent/40 hover:bg-surface-hover"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 4 5 5" />
                <path d="m4 20 1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L9 19l-5 1Z" />
                <path d="M5 3v4" />
                <path d="M3 5h4" />
                <path d="M19 13v4" />
                <path d="M17 15h4" />
              </svg>

              {builderOpen
                ? "Close Builder"
                : "Build a Prompt"}
            </button>

            {/* Character counter */}
            <div className="flex flex-col gap-1">

              <span
                id="prompt-counter"
                className={`text-[11px] tabular-nums ${
                  isAtLimit
                    ? "text-red-700 dark:text-red-400"
                    : isNearLimit
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-muted"
                }`}
              >
                {characterCount.toLocaleString()}
                {" / "}
                {MAX_CHARACTERS.toLocaleString()}
              </span>

              {isAtLimit && (
                <span className="text-[10px] text-red-700 dark:text-red-400">
                  Character limit reached
                </span>
              )}

            </div>

          </div>

          {/* Send button */}
          <button
            type="submit"
            disabled={!canSend}
            aria-label={
              isLoading
                ? "Processing request"
                : "Send prompt"
            }
            className="flex min-h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50"
          >

            {isLoading ? (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent-foreground/30 border-t-accent-foreground"
                  aria-hidden="true"
                />

                <span>Processing...</span>
              </>
            ) : (
              <>
                <span>Send</span>

                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 2 7 17" />
                  <path d="m22 2-7 20-4-9-9-4 20-7Z" />
                </svg>
              </>
            )}

          </button>

        </div>

      </form>

      {/* Processing feedback */}
      {isLoading && (
        <p
          role="status"
          className="mt-2 text-center text-[11px] text-accent-light"
        >
          Working on your request. Please wait...
        </p>
      )}

      {/* Compact composer instructions */}
      <div
        id="prompt-help"
        className="mt-2 text-center"
      >
        <p className="hidden text-[10px] text-muted sm:block">
          Enter to send · Shift + Enter for a new line
        </p>

        <p className="text-[10px] text-muted sm:hidden">
          Create and refine images through conversation.
        </p>

        <p className="mt-0.5 text-[10px] text-muted">
          JPG, PNG or WebP · Maximum 3 MB · One image
        </p>
      </div>

    </div>
  );
}
