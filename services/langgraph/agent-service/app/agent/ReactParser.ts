import type { ParsedStep } from "../types/agent";

const safeJsonParse = (raw?: string): Record<string, unknown> | undefined => {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return undefined;
  }
};

export const parseReAct = (text: string): ParsedStep => ({
  thought: text.match(/Thought:\s*(.+?)(?=Action:|Final Answer:|$)/s)?.[1]?.trim(),
  action: text.match(/Action:\s*(\w+)/)?.[1],
  actionInput: safeJsonParse(text.match(/Action Input:\s*(\{[\s\S]*?\})/)?.[1]),
  finalAnswer: text.match(/Final Answer:\s*([\s\S]+)/)?.[1]?.trim(),
});
