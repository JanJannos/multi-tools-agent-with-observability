export const DEFAULT_API_GATEWAY_URL = process.env.API_GATEWAY_URL ?? "http://localhost:3000";

export const resolveApiGatewayUrl = (): string =>
  process.env.API_GATEWAY_URL ?? DEFAULT_API_GATEWAY_URL;
