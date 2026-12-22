
export type ImageTask = "generate" | "edit";

export interface CreativeModel {
  id: string;
  name: string;
  task: ImageTask;
  description: string;
}

export const CREATIVE_MODELS = [
  {
    id: "fal-ai/flux/schnell",
    name: "FLUX Schnell",
    task: "generate",
    description: "Fast image generation",
  },
  {
    id: "fal-ai/flux/dev",
    name: "FLUX Dev",
    task: "generate",
    description: "Detailed creative image generation",
  },
  {
    id: "google/nano-banana-2.1",
    name: "Nano Banana 2.1",
    task: "generate",
    description: "Prompt-based image creation",
  },
  {
    id: "openai/gpt-image-2",
    name: "GPT Image 2",
    task: "generate",
    description: "Instruction-based image creation",
  },
  {
    id: "google/nano-banana-2.1/edit",
    name: "Nano Banana 2.1 Edit",
    task: "edit",
    description: "Image transformation and refinement",
  },
  {
    id: "openai/gpt-image-2/edit",
    name: "GPT Image 2 Edit",
    task: "edit",
    description: "Instruction-based image editing",
  },
] as const satisfies readonly CreativeModel[];

export type CreativeModelId =
  (typeof CREATIVE_MODELS)[number]["id"];

export type ModelSelection = "auto" | CreativeModelId;

export const DEFAULT_MODEL: ModelSelection = "auto";

export function isImageTask(value: unknown): value is ImageTask {
  return value === "generate" || value === "edit";
}

export function isAllowedModel(
  value: unknown
): value is CreativeModelId {
  return (
    typeof value === "string" &&
    CREATIVE_MODELS.some((model) => model.id === value)
  );
}

export function isModelSelection(
  value: unknown
): value is ModelSelection {
  return value === "auto" || isAllowedModel(value);
}

export function getModelsForTask(task: ImageTask) {
  return CREATIVE_MODELS.filter((model) => model.task === task);
}

export function getModelById(id: string) {
  return CREATIVE_MODELS.find((model) => model.id === id);
}

export function isModelAllowedForTask(
  selection: unknown,
  task: ImageTask
): boolean {
  if (selection === "auto") {
    return true;
  }

  return CREATIVE_MODELS.some(
    (model) => model.id === selection && model.task === task
  );
}
