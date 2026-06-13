import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse as parseYaml } from "yaml";

const load = (fileName: string): Record<string, unknown> => {
  try {
    return parseYaml(readFileSync(resolve(process.cwd(), "config", fileName), "utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export const nested = (obj: Record<string, unknown>, ...keys: string[]): Record<string, unknown> => {
  let cur: Record<string, unknown> = obj;
  for (const k of keys) cur = (cur[k] as Record<string, unknown>) ?? {};
  return cur;
};

export const num = (obj: Record<string, unknown>, key: string, fallback: number): number => {
  const v = obj[key];
  return Number.isFinite(Number(v)) ? Number(v) : fallback;
};

export const str = (obj: Record<string, unknown>, key: string, fallback: string): string => {
  const v = obj[key];
  return typeof v === "string" && v.length > 0 ? v : fallback;
};

export const llmCfg = load("llm.yaml");
export const toolsCfg = load("tools.yaml");
export const apiCfg = load("api.yaml");
export const connCfg = load("connections.yaml");
