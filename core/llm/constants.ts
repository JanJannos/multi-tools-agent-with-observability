import { llmCfg, nested, num, str } from "../framework/globalConfig";

const ollama = nested(llmCfg, "ollama");
const ollamaDefaults = nested(ollama, "defaults");
const ollamaRoute = nested(ollama, "route");
const ollamaReply = nested(ollama, "reply");
const ollamaReact = nested(ollama, "react");
const ollamaSynth = nested(ollama, "synthesize");
const cloud = nested(llmCfg, "cloud");
const groq = nested(cloud, "groq");
const anthropic = nested(cloud, "anthropic");
const openai = nested(cloud, "openai");
const synthesis = nested(llmCfg, "synthesis");

export const OLLAMA_CHAT_PATH = str(ollama, "chatPath", "/api/chat");
export const OLLAMA_KEEP_ALIVE = num(ollama, "keepAlive", -1);
export const OLLAMA_TIMEOUT_MS = num(ollama, "timeoutMs", 40_000);
export const OLLAMA_PRIME_TIMEOUT_MS = num(ollama, "primeTimeoutMs", 120_000);
export const DEFAULT_OLLAMA_MODELS = (ollama.defaultModels as string[]) ?? ["qwen2.5:3b"];

export const OLLAMA_DEFAULT_NUM_PREDICT = num(ollamaDefaults, "numPredict", 24);
export const OLLAMA_DEFAULT_NUM_CTX = num(ollamaDefaults, "numCtx", 256);
export const OLLAMA_DEFAULT_TEMPERATURE = num(ollamaDefaults, "temperature", 0);

export const OLLAMA_ROUTE_NUM_PREDICT = num(ollamaRoute, "numPredict", 64);
export const OLLAMA_ROUTE_NUM_CTX = num(ollamaRoute, "numCtx", 320);
export const OLLAMA_ROUTE_TOP_K = num(ollamaRoute, "topK", 1);
export const OLLAMA_ROUTE_TOP_P = num(ollamaRoute, "topP", 0.1);

export const OLLAMA_REPLY_NUM_PREDICT = num(ollamaReply, "numPredict", 64);
export const OLLAMA_REPLY_NUM_CTX = num(ollamaReply, "numCtx", 512);
export const OLLAMA_REPLY_TOP_K = num(ollamaReply, "topK", 5);
export const OLLAMA_REPLY_TOP_P = num(ollamaReply, "topP", 0.8);

export const OLLAMA_REACT_NUM_PREDICT = num(ollamaReact, "numPredict", 96);

export const OLLAMA_SYNTHESIZE_NUM_PREDICT = num(ollamaSynth, "numPredict", 48);
export const OLLAMA_SYNTHESIZE_NUM_CTX = num(ollamaSynth, "numCtx", 256);

export const TOOL_REQUEST_TIMEOUT_MS = num(cloud, "timeoutMs", 15_000);
export const CLOUD_HEALTH_TIMEOUT_MS = num(cloud, "healthTimeoutMs", 5_000);

export const GROQ_API_URL = str(groq, "apiUrl", "https://api.groq.com/openai/v1/chat/completions");
export const GROQ_HEALTH_URL = str(groq, "healthUrl", "https://api.groq.com/openai/v1/models");
export const GROQ_DEFAULT_MODEL = str(groq, "defaultModel", "llama-3.3-70b-versatile");
export const GROQ_DEFAULT_TIMEOUT_MS = num(groq, "timeoutMs", 15_000);
export const GROQ_DEFAULT_RPM = num(groq, "maxRequestsPerMinute", 50);
export const GROQ_DEFAULT_MAX_TOKENS = num(groq, "defaultMaxTokens", 64);
export const GROQ_TEMPERATURE = num(groq, "temperature", 0);
export const GROQ_RETRY_AFTER_MAX_S = num(groq, "retryAfterMaxS", 10);

export const ANTHROPIC_API_URL = str(anthropic, "apiUrl", "https://api.anthropic.com/v1/messages");
export const ANTHROPIC_HEALTH_URL = str(anthropic, "healthUrl", "https://api.anthropic.com/v1/models");
export const ANTHROPIC_VERSION = str(anthropic, "version", "2023-06-01");
export const ANTHROPIC_DEFAULT_MODEL = str(anthropic, "defaultModel", "claude-haiku-4-5-20251001");
export const ANTHROPIC_DEFAULT_TIMEOUT_MS = num(anthropic, "timeoutMs", 15_000);
export const ANTHROPIC_DEFAULT_MAX_TOKENS = num(anthropic, "defaultMaxTokens", 1024);

export const OPENAI_API_URL = str(openai, "apiUrl", "https://api.openai.com/v1/chat/completions");
export const OPENAI_HEALTH_URL = str(openai, "healthUrl", "https://api.openai.com/v1/models");
export const OPENAI_DEFAULT_MODEL = str(openai, "defaultModel", "gpt-4o-mini");
export const OPENAI_DEFAULT_TIMEOUT_MS = num(openai, "timeoutMs", 15_000);
export const OPENAI_DEFAULT_MAX_TOKENS = num(openai, "defaultMaxTokens", 1024);
export const OPENAI_TEMPERATURE = num(openai, "temperature", 0);

export const SYNTHESIS_MAX_OBSERVATION_CHARS = num(synthesis, "maxObservationChars", 800);

export const DEFAULT_OLLAMA_REQUEST_TIMEOUT_MS = OLLAMA_TIMEOUT_MS;
export const OLLAMA_ROUTE_TIMEOUT_MS = OLLAMA_TIMEOUT_MS;
export const OLLAMA_REPLY_TIMEOUT_MS = OLLAMA_TIMEOUT_MS;
export const TASK_DEADLINE_MS = OLLAMA_TIMEOUT_MS;
