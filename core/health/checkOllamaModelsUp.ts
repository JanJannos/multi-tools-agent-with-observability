import type { Reachability } from "./ping";

interface OllamaPsModel {
  name?: string;
  model?: string;
}

const isModelUp = (loaded: string[], required: string): boolean =>
  loaded.some((name) => name === required || name.startsWith(`${required}:`) || name.includes(required));

export const checkOllamaModelsUp = async (
  baseUrl: string,
  models: string[],
): Promise<Reachability> => {
  if (models.length === 0) return "unreachable";

  try {
    const response = await fetch(`${baseUrl}/api/ps`);
    if (!response.ok) return "unreachable";

    const data = (await response.json()) as { models?: OllamaPsModel[] };
    const loaded = (data.models ?? []).flatMap((entry) =>
      [entry.name, entry.model].filter((name): name is string => Boolean(name)),
    );

    return models.every((model) => isModelUp(loaded, model)) ? "reachable" : "unreachable";
  } catch {
    return "unreachable";
  }
};
