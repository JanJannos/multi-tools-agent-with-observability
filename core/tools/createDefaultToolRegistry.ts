import type Redis from "ioredis";
import { calculatorTool } from "./calculator.tool";
import { createDatabaseQueryTool } from "./databaseQuery.tool";
import { ToolRegistry } from "./ToolRegistry";
import { unitConverterTool } from "./unitConverter.tool";
import { weatherTool } from "./weather.tool";
import { webSearchTool } from "./webSearch.tool";

export interface ToolRegistryOptions {
  sqlitePath: string;
}

/**
 * Register all built-in tools.
 *
 * To add a new tool:
 *   1. Create core/tools/myTool.tool.ts (implement ToolDefinition, set cacheTtlSec)
 *   2. Import it here and add it to the array — done.
 */
export const createDefaultToolRegistry = (redis: Redis, options: ToolRegistryOptions): ToolRegistry =>
  ToolRegistry.fromTools(redis, [
    calculatorTool,
    weatherTool,
    webSearchTool,
    unitConverterTool,
    createDatabaseQueryTool(options.sqlitePath),
  ]);
