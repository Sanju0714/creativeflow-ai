
"use client";

import { useState } from "react";

interface CreativeBriefBuilderProps {
  onUsePrompt: (prompt: string) => void;
  onClose: () => void;
  disabled: boolean;
}

const fieldClass =
  "w-full rounded-lg border border-border-light bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent disabled:opacity-50";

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
      className="mb-2 flex max-h-[50dvh] flex-col overflow-hidden rounded-2xl border border-border-light bg-surface shadow-lg sm:max-h-[55dvh]"
    >
      {/* Fixed header */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-accent-light">
            Creative Brief Builder
          </h2>

          <p className="mt-1 text-xs text-muted">
            Build a prompt from your idea. No generation starts here.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close creative brief builder"
          className="shrink-0 rounded-lg px-2 py-1 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          Close
        </button>
      </div>

      {/* Scrollable form content */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <fieldset
          disabled={disabled}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {/* Creative purpose */}
          <label className="min-w-0 space-y-1 text-xs text-muted">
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
          <label className="min-w-0 space-y-1 text-xs text-muted">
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
          <label className="min-w-0 space-y-1 text-xs text-muted">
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
          <label className="min-w-0 space-y-1 text-xs text-muted">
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
          <label className="min-w-0 space-y-1 text-xs text-muted">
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
          <label className="min-w-0 space-y-1 text-xs text-muted">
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
        <div className="mt-3 rounded-lg border border-border bg-background p-3">
          <p className="mb-1 text-xs font-semibold text-muted">
            Prompt preview
          </p>

          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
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
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-border-light px-4 py-2 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!canUse}
            onClick={() => {
              if (canUse) {
                onUsePrompt(prompt);
              }
            }}
            className="min-h-10 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            Use Prompt
          </button>
        </div>
      </div>
    </section>
  );
}
