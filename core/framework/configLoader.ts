import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import dotenv from "dotenv";

dotenv.config();

export type ServiceConfig = Record<string, unknown>;

const parseConfigYaml = (configPath: string): ServiceConfig => {
  const raw = readFileSync(configPath, "utf8");
  return parseYaml(raw) as ServiceConfig;
};

const mergeEnvOverrides = (config: ServiceConfig): ServiceConfig => {
  const merged = { ...config };
  if (process.env.PORT) merged.port = Number(process.env.PORT);
  if (process.env.OLLAMA_BASE_URL) merged.ollamaBaseUrl = process.env.OLLAMA_BASE_URL;
  if (process.env.OLLAMA_MODEL) merged.ollamaModel = process.env.OLLAMA_MODEL;
  if (process.env.OLLAMA_MODELS) {
    merged.ollamaModels = process.env.OLLAMA_MODELS.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (process.env.OLLAMA_TIMEOUT_MS) merged.ollamaTimeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS);
  if (process.env.POSTGRES_URL) merged.postgresUrl = process.env.POSTGRES_URL;
  if (process.env.REDIS_URL) merged.redisUrl = process.env.REDIS_URL;
  if (process.env.AGENT_SERVICE_URL) merged.agentServiceUrl = process.env.AGENT_SERVICE_URL;
  if (process.env.CORS_ORIGIN) merged.corsOrigin = process.env.CORS_ORIGIN;
  if (process.env.SQLITE_PATH) merged.sqlitePath = process.env.SQLITE_PATH;
  if (process.env.GROQ_API_KEY) merged.groqApiKey = process.env.GROQ_API_KEY;
  if (process.env.GROQ_MODEL) merged.groqModel = process.env.GROQ_MODEL;
  if (process.env.GROQ_TIMEOUT_MS) merged.groqTimeoutMs = Number(process.env.GROQ_TIMEOUT_MS);
  if (process.env.GROQ_MAX_REQUESTS_PER_MINUTE) merged.groqMaxRequestsPerMinute = Number(process.env.GROQ_MAX_REQUESTS_PER_MINUTE);
  if (process.env.ANTHROPIC_API_KEY) merged.anthropicApiKey = process.env.ANTHROPIC_API_KEY;
  if (process.env.ANTHROPIC_MODEL) merged.anthropicModel = process.env.ANTHROPIC_MODEL;
  if (process.env.ANTHROPIC_TIMEOUT_MS) merged.anthropicTimeoutMs = Number(process.env.ANTHROPIC_TIMEOUT_MS);
  if (process.env.OPENAI_API_KEY) merged.openaiApiKey = process.env.OPENAI_API_KEY;
  if (process.env.OPENAI_MODEL) merged.openaiModel = process.env.OPENAI_MODEL;
  if (process.env.OPENAI_TIMEOUT_MS) merged.openaiTimeoutMs = Number(process.env.OPENAI_TIMEOUT_MS);
  return merged;
};

export const createServiceConfig = (importMetaUrl: string): ServiceConfig => {
  const serviceDir = dirname(fileURLToPath(importMetaUrl));
  const configPath = join(serviceDir, "..", "config", "config.yaml");
  const base = parseConfigYaml(configPath);
  return mergeEnvOverrides(base);
};
