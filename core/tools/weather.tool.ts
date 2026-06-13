import { toolsCfg, str } from "../framework/globalConfig";
import { TOOL_REQUEST_TIMEOUT_MS } from "../llm/constants";
import { type ToolDefinition, readCacheTtl } from "./BaseTool";

const wxCfg = (toolsCfg.weather as Record<string, unknown>) ?? {};

export const WTTR_BASE_URL = str(wxCfg, "baseUrl", "https://wttr.in");

interface WttrCondition {
  temp_C: string;
  humidity: string;
  windspeedKmph: string;
  FeelsLikeC: string;
  weatherDesc: Array<{ value: string }>;
}

interface WttrResponse {
  current_condition?: WttrCondition[];
}

export interface WeatherToolOptions {
  baseUrl?: string;
}

export const createWeatherTool = (options: WeatherToolOptions = {}): ToolDefinition => {
  const baseUrl = options.baseUrl ?? WTTR_BASE_URL;

  return {
    name: "weather",
    description: "Get current weather for a city via wttr.in (free, no API key).",
    parameters: '{ "city": "string — city name e.g. Dubai" }',
    cacheTtlSec: readCacheTtl("weather", 600),
    execute: async ({ city }) => {
      const name = encodeURIComponent(String(city).trim());
      const res = await fetch(`${baseUrl}/${name}?format=j1`, {
        signal: AbortSignal.timeout(TOOL_REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Weather fetch failed: ${res.status}`);

      const data = (await res.json()) as WttrResponse;
      const c = data.current_condition?.[0];
      if (!c) throw new Error(`No weather data for ${city}`);

      const desc = c.weatherDesc[0]?.value ?? "unknown";
      return `${c.temp_C}°C, ${desc}, humidity ${c.humidity}%, wind ${c.windspeedKmph} km/h, feels like ${c.FeelsLikeC}°C`;
    },
  };
};

export const weatherTool = createWeatherTool();
