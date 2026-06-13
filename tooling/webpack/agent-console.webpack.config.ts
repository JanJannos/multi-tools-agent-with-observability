import path from "node:path";
import { fileURLToPath } from "node:url";
import HtmlWebpackPlugin from "html-webpack-plugin";
import TerserPlugin from "terser-webpack-plugin";
import webpack from "webpack";
import type { Configuration } from "webpack";
import { singleBundleNodeOutput, singleBundleTsRule, browserNodeFallback, nodeSchemePlugin } from "./singleBundle.ts";

const root = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(root, "../..");
const appRoot = path.resolve(repoRoot, "services/frontend/agent-console");

const config: Configuration = {
  entry: path.resolve(appRoot, "src/index.tsx"),
  output: {
    path: path.resolve(appRoot, "dist"),
    filename: "bundle.js",
    clean: singleBundleNodeOutput.clean,
  },
  devtool: singleBundleNodeOutput.devtool,
  mode: "production",
  optimization: {
    minimizer: [new TerserPlugin({ extractComments: false })],
  },
  module: {
    rules: [
      singleBundleTsRule(/\.tsx?$/),
      { test: /\.css$/, use: ["style-loader", "css-loader"] },
    ],
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
    alias: {
      "@observability-agent/core/client": path.resolve(repoRoot, "core/client/index.ts"),
      "@observability-agent/frontend-core": path.resolve(repoRoot, "services/frontend/core/src/index.ts"),
    },
    ...browserNodeFallback,
  },
  plugins: [
    nodeSchemePlugin,
    new webpack.DefinePlugin({
      "process.env.API_GATEWAY_URL": JSON.stringify(
        process.env.API_GATEWAY_URL ?? "http://localhost:3000",
      ),
    }),
    new HtmlWebpackPlugin({
      title: "Observability Agent",
      favicon: path.resolve(appRoot, "public/favicon.svg"),
      templateContent: ({ htmlWebpackPlugin }) =>
        `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${htmlWebpackPlugin.options.title}</title></head><body><div id="root"></div></body></html>`,
    }),
  ],
};

export default config;
