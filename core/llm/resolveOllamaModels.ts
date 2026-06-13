import { DEFAULT_OLLAMA_MODELS } from "./constants";

export const resolveOllamaModels = (config: Record<string, unknown>): string[] => {
  if (Array.isArray(config.ollamaModels) && config.ollamaModels.length > 0) {
    return config.ollamaModels.map(String);
  }

  if (typeof config.ollamaModels === "string" && config.ollamaModels.trim()) {
    return config.ollamaModels
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (typeof config.ollamaModel === "string" && config.ollamaModel.trim()) {
    return [config.ollamaModel.trim()];
  }

  return [...DEFAULT_OLLAMA_MODELS];
};
