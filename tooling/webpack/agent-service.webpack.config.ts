import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Configuration } from "webpack";
import { singleBundleNodeOutput, singleBundleTsRule } from "./singleBundle.ts";

const root = path.dirname(fileURLToPath(import.meta.url));

const config: Configuration = {
  entry: path.resolve(root, "../../services/langgraph/agent-service/app/server.ts"),
  output: {
    path: path.resolve(root, "../../services/langgraph/agent-service/dist"),
    filename: "bundle.js",
    library: { type: "module" },
    chunkFormat: "module",
    clean: singleBundleNodeOutput.clean,
  },
  devtool: singleBundleNodeOutput.devtool,
  experiments: { outputModule: true },
  target: "node",
  mode: "production",
  module: {
    rules: [singleBundleTsRule(/\.ts$/)],
  },
  resolve: { extensions: [".ts", ".js"] },
  externals: [
    "express",
    "@langchain/langgraph",
    "@langchain/core",
    "@observability-agent/core",
    "pg",
    "typeorm",
    "reflect-metadata",
    "ioredis",
    "better-sqlite3",
    "dotenv",
    "yaml",
  ],
};

export default config;
