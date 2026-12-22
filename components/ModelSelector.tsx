
"use client";

import {
  CREATIVE_MODELS,
  isModelSelection,
  type ModelSelection,
} from "@/lib/models";

interface ModelSelectorProps {
  value: ModelSelection;
  onChange: (model: ModelSelection) => void;
  disabled?: boolean;
}

export default function ModelSelector({
  value,
  onChange,
  disabled = false,
}: ModelSelectorProps) {
  const generationModels = CREATIVE_MODELS.filter(
    (model) => model.task === "generate"
  );

  const editingModels = CREATIVE_MODELS.filter(
    (model) => model.task === "edit"
  );

  return (
    <div className="relative inline-flex items-center">
      <select
        aria-label="Select AI model"
        title="Choose an AI model"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const selection = event.target.value;

          if (isModelSelection(selection)) {
            onChange(selection);
          }
        }}
        className="
          h-8
          w-[132px]
          cursor-pointer
          appearance-none
          truncate
          rounded-lg
          border
          border-border
          bg-surface
          py-1
          pl-2.5
          pr-7
          text-xs
          font-medium
          text-foreground
          outline-none
          transition-colors
          hover:bg-surface-hover
          focus:border-accent
          disabled:cursor-not-allowed
          disabled:opacity-50
          sm:w-[148px]
        "
      >
        <option value="auto">Auto</option>

        <optgroup label="Image generation">
          {generationModels.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name}
            </option>
          ))}
        </optgroup>

        <optgroup label="Image editing">
          {editingModels.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name}
            </option>
          ))}
        </optgroup>
      </select>

      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          right-2.5
          text-muted
        "
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}
