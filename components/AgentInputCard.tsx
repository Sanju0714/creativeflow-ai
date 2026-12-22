"use client";

import { useState } from "react";

import type {
  AgentMode,
  PendingInput,
  AgentAnswer,
  ClarificationAnswer,
} from "@/lib/types";

interface AgentInputCardProps {
  input: PendingInput;
  mode?: AgentMode;
  isLoading: boolean;
  onSubmit: (
    inputRequestId: string,
    answer: AgentAnswer
  ) => void;
}

function LoadingSpinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current"
    />
  );
}

function AgentInputForm({
  input,
  mode,
  isLoading,
  onSubmit,
}: AgentInputCardProps) {
  const [selectedOptions, setSelectedOptions] =
    useState<Record<string, string[]>>({});

  const [textAnswers, setTextAnswers] =
    useState<Record<string, string>>({});

  const [validationError, setValidationError] =
    useState("");

  const questions = input.questions ?? [];

  const isClarification =
    input.type === "clarification";

  // Count answered clarification questions
  const answeredCount = questions.filter(
    (question) => {
      const selected =
        selectedOptions[question.id] ?? [];

      const text = question.allowText
        ? (textAnswers[question.id] ?? "").trim()
        : "";

      return selected.length > 0 || text.length > 0;
    }
  ).length;

  const progress =
    questions.length > 0
      ? (answeredCount / questions.length) * 100
      : 0;

  // Handle single-choice and multiple-choice options
  function handleOptionChange(
    questionId: string,
    optionId: string,
    multiple: boolean
  ) {
    if (isLoading) return;

    setValidationError("");

    setSelectedOptions((previous) => {
      const current = previous[questionId] ?? [];

      if (multiple) {
        const updated = current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId];

        return {
          ...previous,
          [questionId]: updated,
        };
      }

      return {
        ...previous,
        [questionId]: [optionId],
      };
    });
  }

  // Handle free-text answers
  function handleTextChange(
    questionId: string,
    value: string
  ) {
    if (isLoading) return;

    setValidationError("");

    setTextAnswers((previous) => ({
      ...previous,
      [questionId]: value,
    }));
  }

  // Validate and submit clarification answers
  function handleClarificationSubmit() {
    if (isLoading) return;

    if (questions.length === 0) {
      setValidationError(
        "No clarification questions are available."
      );

      return;
    }

    const answers: ClarificationAnswer[] = [];

    for (const question of questions) {
      const selected =
        selectedOptions[question.id] ?? [];

      const text = question.allowText
        ? (textAnswers[question.id] ?? "").trim()
        : "";

      if (selected.length === 0 && !text) {
        setValidationError(
          `Please answer: ${question.text}`
        );

        return;
      }

      answers.push({
        question_id: question.id,
        selected_option_ids: selected,
        ...(text ? { text } : {}),
      });
    }

    setValidationError("");

    onSubmit(input.id, {
      kind: "answers",
      answers,
    });
  }

  // Submit an explicit approval decision
  function handleApproval(
    decision: "approve" | "reject"
  ) {
    if (isLoading) return;

    if (decision === "approve" && mode !== "mock" && mode !== "live") return;

    if (!input.acceptedAnswers?.includes(decision)) {
      return;
    }

    onSubmit(input.id, {
      kind: "approval",
      decision,
    });
  }

  return (
    <section
      aria-label={
        isClarification
          ? "Agent clarification"
          : "Generation approval"
      }
      aria-busy={isLoading}
      className={`w-full overflow-hidden rounded-2xl border bg-surface ${
        isClarification
          ? "border-accent/30"
          : "border-amber-500/30"
      }`}
    >

      {/* Card header */}
      <div className="flex items-start gap-3 border-b border-border p-4 sm:p-5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isClarification
              ? "bg-accent/10 text-accent-light"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }`}
        >
          {isClarification ? (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
            </svg>
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-foreground sm:text-base">
            {isClarification
              ? "Let's refine your idea"
              : "Generation approval required"}
          </h3>

          <p className="mt-1 text-xs leading-relaxed text-muted">
            {isClarification
              ? "Help the agent understand your creative preferences."
              : "Review the request before allowing the agent to continue."}
          </p>
        </div>

        <span
          className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-medium ${
            isClarification
              ? "bg-accent/10 text-accent-light"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }`}
        >
          Action required
        </span>
      </div>

      {/* Card body */}
      <div className="space-y-5 p-4 sm:p-5">

        {/* Original agent request */}
        {input.message && (
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {isClarification
                ? "Agent request"
                : "Generation details"}
            </p>

            <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed text-foreground">
              {input.message}
            </p>
          </div>
        )}

        {/* Clarification questions */}
        {isClarification && (
          <div className="space-y-5">

            {/* Answer progress */}
            {questions.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">
                    Your preferences
                  </span>

                  <span className="text-xs tabular-nums text-muted">
                    {answeredCount} / {questions.length} answered
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="Clarification progress"
                  aria-valuemin={0}
                  aria-valuemax={questions.length}
                  aria-valuenow={answeredCount}
                  className="h-1.5 overflow-hidden rounded-full bg-surface-hover"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{
                      width: `${progress}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Individual questions */}
            {questions.map((question, index) => {
              const selected =
                selectedOptions[question.id] ?? [];

              return (
                <fieldset
                  key={question.id}
                  disabled={isLoading}
                  className="min-w-0 space-y-3 rounded-xl border border-border p-3 sm:p-4"
                >
                  <legend className="max-w-full px-1 text-sm font-medium text-foreground">
                    <span className="mr-2 text-accent-light">
                      {index + 1}.
                    </span>

                    {question.text}
                  </legend>

                  {question.options.length > 0 && (
                    <p className="text-xs text-muted">
                      {question.multiple
                        ? "Select one or more options"
                        : "Select one option"}
                    </p>
                  )}

                  {/* Available options */}
                  <div className="space-y-2">
                    {question.options.map((option) => {
                      const isSelected =
                        selected.includes(option.id);

                      return (
                        <label
                          key={option.id}
                          className={`flex items-start gap-3 rounded-xl border p-3 transition-colors focus-within:ring-1 focus-within:ring-accent-light ${
                            isSelected
                              ? "border-accent bg-accent/10"
                              : "border-border bg-background/40 hover:bg-surface-hover"
                          } ${
                            isLoading
                              ? "cursor-not-allowed opacity-60"
                              : "cursor-pointer"
                          }`}
                        >
                          <input
                            type={
                              question.multiple
                                ? "checkbox"
                                : "radio"
                            }
                            name={`${input.id}-${question.id}`}
                            value={option.id}
                            checked={isSelected}
                            onChange={() =>
                              handleOptionChange(
                                question.id,
                                option.id,
                                question.multiple
                              )
                            }
                            className="mt-1 h-4 w-4 shrink-0 accent-accent"
                          />

                          <div className="min-w-0">
                            <span className="wrap-break-word text-sm font-medium text-foreground">
                              {option.label}
                            </span>

                            {option.description && (
                              <p className="mt-1 wrap-break-word text-xs leading-relaxed text-muted">
                                {option.description}
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Free-text answer */}
                  {question.allowText && (
                    <label className="block space-y-2">
                      <span className="text-xs font-medium text-muted">
                        {question.options.length > 0
                          ? "Additional or alternative answer"
                          : "Enter your answer"}
                      </span>

                      <textarea
                        value={
                          textAnswers[question.id] ?? ""
                        }
                        onChange={(event) =>
                          handleTextChange(
                            question.id,
                            event.target.value
                          )
                        }
                        placeholder="Describe your preferences..."
                        rows={3}
                        maxLength={4000}
                        disabled={isLoading}
                        className="w-full resize-y rounded-xl border border-border-light bg-background p-3 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted focus:border-accent disabled:opacity-60"
                      />

                      <span className="block text-right text-[10px] tabular-nums text-muted">
                        {(textAnswers[question.id] ?? "").length.toLocaleString()}
                        {" / 4,000"}
                      </span>
                    </label>
                  )}
                </fieldset>
              );
            })}

            {/* Validation error */}
            {validationError && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/20 bg-red-500/10 p-3"
              >
                <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                  Answer required
                </p>

                <p className="mt-1 text-sm leading-relaxed text-red-700 dark:text-red-300">
                  {validationError}
                </p>
              </div>
            )}

            {/* Submit clarification */}
            <button
              type="button"
              onClick={handleClarificationSubmit}
              disabled={
                isLoading || questions.length === 0
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-light disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <LoadingSpinner />
                  Submitting answers...
                </>
              ) : (
                "Submit preferences"
              )}
            </button>
          </div>
        )}

        {/* Approval request */}
        {input.type === "approval" && (
          <div className="space-y-4">

            {/* Mode-specific credit protection notice */}
            <div className={`rounded-xl border p-3 ${
              mode === "mock"
                ? "border-accent/20 bg-accent/5"
                : "border-amber-500/20 bg-amber-500/5"
            }`}>
              <p className={`text-xs font-semibold ${
                mode === "mock" ? "text-accent-light" : "text-amber-700 dark:text-amber-400"
              }`}>
                {mode === "mock"
                  ? "Simulation notice"
                  : mode === "live"
                    ? "Review before approving"
                    : "Execution mode not confirmed"}
              </p>

              <p className="mt-2 text-xs leading-relaxed text-muted">
                {mode === "mock"
                  ? "This is a simulated generation. A static sample image will be displayed. No fal API credits will be consumed."
                  : mode === "live"
                    ? "This operation may consume API credits. Any estimate shown in the agent request may differ from the final usage cost."
                    : "The execution mode is not confirmed. Approval is disabled until the mode is known."}
              </p>

              <p className="mt-2 text-xs leading-relaxed text-muted">
                Approve only if you want the requested
                operation to continue.
              </p>
            </div>

            {/* Approval actions */}
            <div className="flex flex-col gap-3 sm:flex-row">

              {input.acceptedAnswers?.includes("approve") && (
                <button
                  type="button"
                  disabled={isLoading || (mode !== "mock" && mode !== "live")}
                  onClick={() =>
                    handleApproval("approve")
                  }
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400 transition-colors hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-emerald-700 dark:focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m20 6-11 11-5-5" />
                  </svg>

                  Approve Generation
                </button>
              )}

              {input.acceptedAnswers?.includes("reject") && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    handleApproval("reject")
                  }
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-700 dark:text-red-400 transition-colors hover:bg-red-500/20 focus-visible:outline-2 focus-visible:outline-red-700 dark:focus-visible:outline-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m18 6-12 12" />
                    <path d="m6 6 12 12" />
                  </svg>

                  Reject Request
                </button>
              )}
            </div>

            {isLoading && (
              <div
                role="status"
                className="flex items-center justify-center gap-2 text-xs text-muted"
              >
                <LoadingSpinner />
                Submitting your decision...
              </div>
            )}

            {!input.acceptedAnswers?.length && (
              <p
                role="alert"
                className="text-xs text-amber-700 dark:text-amber-400"
              >
                No approval decisions are available.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Card footer */}
      <div className="border-t border-border bg-background/30 px-4 py-3 text-center">
        <p className="text-[10px] leading-relaxed text-muted">
          {isClarification
            ? "Your preferences help guide the agent's next action."
            : "You control whether the requested operation proceeds."}
        </p>
      </div>
    </section>
  );
}

// Reset form state when the agent issues a new request
export default function AgentInputCard(
  props: AgentInputCardProps
) {
  return (
    <AgentInputForm
      key={props.input.id}
      {...props}
    />
  );
}
