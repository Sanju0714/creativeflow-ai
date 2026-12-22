
"use client";

import {
  useState,
  useRef,
  useEffect,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import CreativeBriefBuilder from "./CreativeBriefBuilder";

interface ChatInputProps {
  onSend: (message: string) => void;
  isLoading: boolean;
}

const MAX_CHARACTERS = 4000;

export default function ChatInput({
  onSend,
  isLoading,
}: ChatInputProps) {
  const [message, setMessage] = useState("");
  const [builderOpen, setBuilderOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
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

  // Submit the prompt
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
      onSend(trimmedMessage);
      setMessage("");
      setBuilderOpen(false);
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
      </div>

    </div>
  );
}
