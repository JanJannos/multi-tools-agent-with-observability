import webpack from "webpack";
import type { Configuration, RuleSetRule } from "webpack";

export const singleBundleTsRule = (test: RegExp): RuleSetRule => ({
  test,
  use: {
    loader: "ts-loader",
    options: {
      transpileOnly: true,
      compilerOptions: {
        declaration: false,
        declarationMap: false,
        sourceMap: false,
        outDir: undefined,
      },
    },
  },
  exclude: /node_modules/,
});

export const singleBundleNodeOutput = {
  clean: true,
  devtool: false,
} satisfies Pick<Configuration, "devtool"> & { clean: boolean };

export const browserNodeFallback: Configuration["resolve"] = {
  fallback: { fs: false, path: false, os: false, crypto: false },
};

export const nodeSchemePlugin = new webpack.NormalModuleReplacementPlugin(
  /^node:/,
  (resource: { request: string }) => {
    resource.request = resource.request.replace(/^node:/, "");
  },
);
