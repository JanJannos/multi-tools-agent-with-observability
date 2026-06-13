import { isLiveStackReady, resolveApiGatewayUrl } from "@observability-agent/core";

export const requireLiveStack = async (message?: string): Promise<void> => {
  const ready = await isLiveStackReady();
  if (!ready) {
    throw new Error(
      message ??
        [
          "Live stack required for e2e tests.",
          "Run: docker compose up -d",
          "Wait for ollama log: ollama ready",
          `Then: API_GATEWAY_URL=${resolveApiGatewayUrl()} npm test`,
        ].join("\n"),
    );
  }
};
