import { createHash } from "node:crypto";
import type Redis from "ioredis";
import type { ToolDefinition } from "./BaseTool";

export interface ToolExecutionResult {
  output: string;
  cached: boolean;
  durationMs: number;
}

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition>();

  constructor(private readonly redis: Redis) {}

  /** Build a registry from a plain array of tool definitions — the preferred factory. */
  static fromTools = (redis: Redis, tools: ToolDefinition[]): ToolRegistry => {
    const registry = new ToolRegistry(redis);
    tools.forEach((t) => registry.register(t));
    return registry;
  };

  register = (tool: ToolDefinition): void => {
    this.tools.set(tool.name, tool);
  };

  list = (): ToolDefinition[] => Array.from(this.tools.values());

  private cacheKey = (name: string, args: Record<string, unknown>): string => {
    const hash = createHash("sha256").update(JSON.stringify(args)).digest("hex");
    return `tool:${name}:${hash}`;
  };

  execute = async (name: string, args: Record<string, unknown> = {}): Promise<ToolExecutionResult> => {
    const tool = this.tools.get(name);
    if (!tool) throw new Error(`Unknown tool: ${name}`);

    // cacheTtlSec is colocated on the tool itself:
    //   undefined  → no cache
    //   null       → cache forever
    //   number     → cache for N seconds
    const ttl = tool.cacheTtlSec;
    const key = this.cacheKey(name, args);
    const start = Date.now();

    if (ttl !== undefined) {
      const cached = await this.redis.get(key);
      if (cached !== null) {
        return { output: cached, cached: true, durationMs: Date.now() - start };
      }
    }

    const output = await tool.execute(args);
    const durationMs = Date.now() - start;

    const shouldCache =
      ttl !== undefined && output.trim().length > 0 && output !== "No results found.";

    if (shouldCache) {
      if (ttl === null) {
        await this.redis.set(key, output);
      } else {
        await this.redis.set(key, output, "EX", ttl as number);
      }
    }

    return { output, cached: false, durationMs };
  };
}
