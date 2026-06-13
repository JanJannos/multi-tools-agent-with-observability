import { toolsCfg } from "../framework/globalConfig";

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: string;
  /**
   * Cache TTL in seconds. `null` = cache forever, `undefined` = no cache.
   * Read once at startup from the tool's own config section — colocated with the tool.
   */
  cacheTtlSec?: number | null;
  execute: (args: Record<string, unknown>) => Promise<string>;
}

/** Read cacheTtlSec from a tool's YAML config section, with a fallback default. */
export const readCacheTtl = (toolConfigKey: string, fallback: number | null): number | null => {
  const cfg = (toolsCfg[toolConfigKey] as Record<string, unknown>) ?? {};
  const v = cfg.cacheTtlSec;
  if (v === null || v === undefined || String(v) === "~") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
