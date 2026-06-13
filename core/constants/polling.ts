import { OLLAMA_TIMEOUT_MS } from "../llm/constants";

export const TASK_POLL_INTERVAL_MS = 250;

export const taskPollMaxAttempts = (deadlineMs: number = OLLAMA_TIMEOUT_MS): number =>
  Math.ceil(deadlineMs / TASK_POLL_INTERVAL_MS);
