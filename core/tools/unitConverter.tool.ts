import { toolsCfg, str } from "../framework/globalConfig";
import { TOOL_REQUEST_TIMEOUT_MS } from "../llm/constants";
import { type ToolDefinition, readCacheTtl } from "./BaseTool";

const ucCfg = (toolsCfg.unitConverter as Record<string, unknown>) ?? {};

export const UNITFYI_API_URL = str(ucCfg, "apiUrl", "https://unitfyi.com/api/convert/");

const UNIT_TO_API_SLUG: Record<string, string> = {
  mi: "mile", mile: "mile", miles: "mile",
  km: "kilometer", kilometer: "kilometer", kilometers: "kilometer",
  f: "fahrenheit", fahrenheit: "fahrenheit",
  c: "celsius", celsius: "celsius",
  gal: "gallon-us", gallon: "gallon-us", gallons: "gallon-us",
  l: "liter", liter: "liter", liters: "liter", litre: "liter", litres: "liter",
  ft: "foot", foot: "foot", feet: "foot",
  cm: "centimeter", centimeter: "centimeter", centimeters: "centimeter",
  lb: "pound", lbs: "pound", pound: "pound", pounds: "pound",
  kg: "kilogram", kilogram: "kilogram", kilograms: "kilogram",
  m: "meter", meter: "meter", meters: "meter",
  g: "gram", gram: "gram", grams: "gram",
  oz: "ounce", ounce: "ounce", ounces: "ounce",
};

interface UnitFyiResponse {
  result?: string;
  error?: string;
}

export const normalizeUnit = (unit: string): string => {
  const key = unit.toLowerCase().trim();
  return UNIT_TO_API_SLUG[key] ?? key;
};

export const createUnitConverterTool = (apiUrl = UNITFYI_API_URL): ToolDefinition => ({
  name: "unit_converter",
  description: "Convert between units of measure via UnitFYI (free, no API key).",
  parameters: '{ "value": number, "from": "string unit", "to": "string unit" }',
  cacheTtlSec: readCacheTtl("unitConverter", null),
  execute: async ({ value, from, to }) => {
    const fromSlug = normalizeUnit(String(from));
    const toSlug = normalizeUnit(String(to));
    const params = new URLSearchParams({
      from: fromSlug,
      to: toSlug,
      value: String(Number(value)),
    });

    const res = await fetch(`${apiUrl}?${params}`, {
      signal: AbortSignal.timeout(TOOL_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Unit conversion API failed: ${res.status}`);
    }

    const data = (await res.json()) as UnitFyiResponse;
    if (data.error || !data.result) {
      throw new Error(data.error ?? "Unit conversion returned no result");
    }

    return `${value} ${from} = ${data.result} ${to}`;
  },
});

export const unitConverterTool = createUnitConverterTool();
