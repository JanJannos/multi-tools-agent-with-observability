import type { ServiceConfig } from "../framework/configLoader";
import { connCfg, nested, str as cfgStr } from "../framework/globalConfig";
import {
  ANTHROPIC_DEFAULT_MODEL,
  ANTHROPIC_DEFAULT_TIMEOUT_MS,
  GROQ_DEFAULT_MODEL,
  GROQ_DEFAULT_RPM,
  GROQ_DEFAULT_TIMEOUT_MS,
  OLLAMA_TIMEOUT_MS,
  OPENAI_DEFAULT_MODEL,
  OPENAI_DEFAULT_TIMEOUT_MS,
} from "./constants";

const connServices = nested(connCfg, "services");
const OLLAMA_DOCKER_URL = cfgStr(connServices, "ollamaDockerUrl", "http://ollama:11434");
import { AnthropicClient } from "./AnthropicClient";
import { FallbackChainLlmClient } from "./FallbackChainLlmClient";
import { GroqClient } from "./GroqClient";
import { MultiModelLlmClient } from "./MultiModelLlmClient";
import { OpenAIClient } from "./OpenAIClient";
import { resolveOllamaModels } from "./resolveOllamaModels";
import type { ILlmClient } from "./types";

const s = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const n = (v: unknown, fallback: number): number => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export const createLlmClient = (config: ServiceConfig): ILlmClient => {
  const clients: ILlmClient[] = [];

  const groqKey = s(config.groqApiKey);
  if (groqKey) {
    clients.push(
      new GroqClient(
        groqKey,
        s(config.groqModel) || GROQ_DEFAULT_MODEL,
        n(config.groqTimeoutMs, GROQ_DEFAULT_TIMEOUT_MS),
        n(config.groqMaxRequestsPerMinute, GROQ_DEFAULT_RPM),
      ),
    );
  }

  const anthropicKey = s(config.anthropicApiKey);
  if (anthropicKey) {
    clients.push(
      new AnthropicClient(
        anthropicKey,
        s(config.anthropicModel) || ANTHROPIC_DEFAULT_MODEL,
        n(config.anthropicTimeoutMs, ANTHROPIC_DEFAULT_TIMEOUT_MS),
      ),
    );
  }

  const openaiKey = s(config.openaiApiKey);
  if (openaiKey) {
    clients.push(
      new OpenAIClient(
        openaiKey,
        s(config.openaiModel) || OPENAI_DEFAULT_MODEL,
        n(config.openaiTimeoutMs, OPENAI_DEFAULT_TIMEOUT_MS),
      ),
    );
  }

  const ollamaModels = resolveOllamaModels(config);
  clients.push(
    new MultiModelLlmClient(
      s(config.ollamaBaseUrl) || OLLAMA_DOCKER_URL,
      ollamaModels,
      n(config.ollamaTimeoutMs, OLLAMA_TIMEOUT_MS),
    ),
  );

  return clients.length === 1 ? clients[0] : new FallbackChainLlmClient(clients);
};
