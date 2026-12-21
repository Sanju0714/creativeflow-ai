"use client";

import { useState, useRef, useEffect, type FormEvent, type KeyboardEvent } from "react";
import CreativeBriefBuilder from "./CreativeBriefBuilder";

interface ChatInputProps {
  onSend: (message: string) => void;
  isLoading: boolean;
}

const MAX_CHARACTERS = 4000;

export default function ChatInput({ onSend, isLoading }: ChatInputProps) {
  const [message, setMessage] = useState("");
  const [builderOpen, setBuilderOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const submissionLock = useRef(false);
  const characterCount = message.length;
  const isNearLimit = characterCount >= MAX_CHARACTERS * 0.9;
  const isAtLimit = characterCount >= MAX_CHARACTERS;
  const canSend = message.trim().length > 0 && characterCount <= MAX_CHARACTERS && !isLoading;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [message]);

  useEffect(() => {
    if (!isLoading) submissionLock.current = false;
  }, [isLoading]);

  function useBuiltPrompt(prompt: string) {
    if (isLoading || !prompt.trim() || prompt.length > MAX_CHARACTERS) return;
    setMessage(prompt);
    setBuilderOpen(false);
    textareaRef.current?.focus();
  }

  function sendMessage() {
    const trimmedMessage = message.trim();
    if (!trimmedMessage || isLoading || submissionLock.current || trimmedMessage.length > MAX_CHARACTERS) return;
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendMessage();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) sendMessage();
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-4 pt-2 sm:px-4">
      {builderOpen && !isLoading && <CreativeBriefBuilder onUsePrompt={useBuiltPrompt} onClose={() => setBuilderOpen(false)} disabled={isLoading} />}
      <form onSubmit={handleSubmit} aria-busy={isLoading} className={`rounded-2xl border bg-surface p-3 shadow-lg transition-colors ${isLoading ? "border-border" : "border-border-light focus-within:border-accent"}`}>
        <textarea ref={textareaRef} value={message} onChange={event => setMessage(event.target.value)} onKeyDown={handleKeyDown} placeholder={isLoading ? "CreativeFlow AI is processing your request..." : "Describe an image to create or tell me how to edit it..."} aria-label="Image generation or editing prompt" aria-describedby="prompt-counter prompt-help" rows={2} maxLength={MAX_CHARACTERS} disabled={isLoading} className="min-h-[56px] max-h-40 w-full resize-none overflow-y-auto bg-transparent px-1 py-1 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60" />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={isLoading} aria-expanded={builderOpen && !isLoading} aria-controls={builderOpen && !isLoading ? "creative-brief-builder" : undefined} onClick={() => setBuilderOpen(v => !v)} className="rounded-lg border border-border-light px-3 py-2 text-xs font-medium text-accent-light transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50">{builderOpen ? "Close Builder" : "Build a Prompt"}</button>
            <div className="flex flex-col gap-1">
              <span id="prompt-counter" className={`text-[11px] tabular-nums ${isAtLimit ? "text-red-400" : isNearLimit ? "text-amber-400" : "text-muted"}`}>{characterCount.toLocaleString()}{" / "}{MAX_CHARACTERS.toLocaleString()}</span>
              {isAtLimit && <span className="text-[10px] text-red-400">Character limit reached</span>}
            </div>
          </div>
          <button type="submit" disabled={!canSend} aria-label={isLoading ? "Processing request" : "Send prompt"} className="flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50">
            {isLoading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" /><span>Processing...</span></> : <><span>Send</span><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2 7 17" /><path d="m22 2-7 20-4-9-9-4 20-7Z" /></svg></>}
          </button>
        </div>
      </form>
      {isLoading && <p role="status" className="mt-2 text-center text-[11px] text-accent-light">Working on your request. Please wait...</p>}
      <div id="prompt-help" className="mt-2 space-y-1 text-center"><p className="hidden text-[11px] text-muted sm:block">Enter to send · Shift + Enter for a new line</p><p className="text-[10px] text-muted">Create an image, then refine it through conversation.</p></div>
    </div>
  );
}
