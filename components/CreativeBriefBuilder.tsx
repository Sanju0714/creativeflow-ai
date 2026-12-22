
"use client";

import { useState } from "react";

interface CreativeBriefBuilderProps {
  onUsePrompt: (prompt: string) => void;
  onClose: () => void;
  disabled: boolean;
}

const fieldClass =
  "w-full rounded-lg border border-border-light bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50";

const labelClass =
  "min-w-0 space-y-1.5 text-xs font-medium text-muted";

export default function CreativeBriefBuilder({
  onUsePrompt,
  onClose,
  disabled,
}: CreativeBriefBuilderProps) {
  const [purpose, setPurpose] = useState("Product photography");
  const [subject, setSubject] = useState("");
  const [style, setStyle] = useState("No preference");
  const [lighting, setLighting] = useState("No preference");
  const [background, setBackground] = useState("");
  const [ratio, setRatio] = useState("No preference");

  // Build the structured prompt locally
  const prompt = [
    `Create an image for ${purpose.toLowerCase()} featuring ${subject.trim()}.`,
    style !== "No preference"
      ? `Visual style: ${style}.`
      : "",
    lighting !== "No preference"
      ? `Lighting: ${lighting}.`
      : "",
    background.trim()
      ? `Background: ${background.trim()}.`
      : "",
    ratio !== "No preference"
      ? `Aspect ratio: ${ratio}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const canUse =
    !disabled &&
    !!subject.trim() &&
    prompt.length <= 4000;

  return (
    <section
      id="creative-brief-builder"
      aria-label="Creative brief builder"
      className="mb-2 flex max-h-[50dvh] flex-col overflow-hidden rounded-2xl border border-border-light bg-surface shadow-lg shadow-black/5 dark:shadow-black/20 sm:max-h-[55dvh]"
    >

      {/* Fixed header */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">

        <div className="flex min-w-0 items-start gap-3">

          {/* Builder icon */}
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent-light">

            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="19"
              height="19"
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

          </div>

          <div className="min-w-0">

            <h2 className="text-sm font-semibold text-foreground">
              Creative Brief Builder
            </h2>

            <p className="mt-1 text-xs leading-relaxed text-muted">
              Build a prompt from your idea. No generation starts here.
            </p>

          </div>

        </div>

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close creative brief builder"
          title="Close builder"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="m18 6-12 12" />
            <path d="m6 6 12 12" />
          </svg>
        </button>

      </div>

      {/* Scrollable form content */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">

        <fieldset
          disabled={disabled}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >

          {/* Creative purpose */}
          <label className={labelClass}>
            Creative purpose

            <select
              className={fieldClass}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            >
              {[
                "Product photography",
                "Social media poster",
                "Brand illustration",
                "Landscape artwork",
                "Logo design",
                "Other creative work",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>

          {/* Subject */}
          <label className={labelClass}>
            Subject{" "}
            <span className="text-accent-light">
              (required)
            </span>

            <input
              className={fieldClass}
              value={subject}
              maxLength={1000}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. White ceramic coffee mug"
              aria-required="true"
            />
          </label>

          {/* Visual style */}
          <label className={labelClass}>
            Visual style

            <select
              className={fieldClass}
              value={style}
              onChange={(e) => setStyle(e.target.value)}
            >
              {[
                "No preference",
                "Minimalist",
                "Luxury",
                "Photorealistic",
                "Cinematic",
                "Illustrated",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>

          {/* Lighting */}
          <label className={labelClass}>
            Lighting

            <select
              className={fieldClass}
              value={lighting}
              onChange={(e) => setLighting(e.target.value)}
            >
              {[
                "No preference",
                "Natural lighting",
                "Studio lighting",
                "Soft lighting",
                "Dramatic lighting",
                "Golden hour lighting",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>

          {/* Background */}
          <label className={labelClass}>
            Background

            <input
              className={fieldClass}
              value={background}
              maxLength={1000}
              onChange={(e) => setBackground(e.target.value)}
              placeholder="Optional"
            />
          </label>

          {/* Aspect ratio */}
          <label className={labelClass}>
            Aspect ratio

            <select
              className={fieldClass}
              value={ratio}
              onChange={(e) => setRatio(e.target.value)}
            >
              {[
                "No preference",
                "Square (1:1)",
                "Landscape (16:9)",
                "Portrait (9:16)",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>

        </fieldset>

        {/* Prompt preview */}
        <div className="mt-4 rounded-xl border border-accent/20 bg-accent/5 p-4">

          <div className="mb-2 flex items-center justify-between gap-2">

            <p className="text-xs font-semibold text-accent-light">
              Prompt preview
            </p>

            {subject.trim() && (
              <span
                className={`text-[10px] tabular-nums ${
                  prompt.length > 4000
                    ? "text-red-700 dark:text-red-400"
                    : "text-muted"
                }`}
              >
                {prompt.length.toLocaleString()} / 4,000
              </span>
            )}

          </div>

          <p
            className={`whitespace-pre-wrap wrap-break-word text-sm leading-relaxed ${
              subject.trim()
                ? "text-foreground"
                : "text-muted"
            }`}
          >
            {subject.trim()
              ? prompt
              : "Enter a subject to preview your prompt."}
          </p>

        </div>

      </div>

      {/* Fixed footer and action buttons */}
      <div className="shrink-0 border-t border-border bg-surface px-4 py-3">

        <p className="mb-3 text-[11px] leading-relaxed text-muted">
          Use Prompt replaces the current draft.
          You can edit it before sending.
        </p>

        <div className="flex items-center justify-end gap-2">

          {/* Cancel button */}
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-border-light bg-background px-4 py-2 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            Cancel
          </button>

          {/* Use Prompt button */}
          <button
            type="button"
            disabled={!canUse}
            onClick={() => {
              if (canUse) {
                onUsePrompt(prompt);
              }
            }}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >

            Use Prompt

            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>

          </button>

        </div>

      </div>

    </section>
  );
}
