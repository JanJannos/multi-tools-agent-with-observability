import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@observability-agent/core": path.resolve(__dirname, "core/index.ts"),
      "@observability-agent/core/client": path.resolve(__dirname, "core/client/index.ts"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.spec.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    poolOptions: { threads: { maxWorkers: 1 } },
    sequence: { concurrent: false },
  },
});
