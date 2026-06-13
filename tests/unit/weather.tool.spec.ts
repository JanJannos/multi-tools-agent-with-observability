import { afterEach, describe, expect, it, vi } from "vitest";
import { createWeatherTool } from "@observability-agent/core";

describe("createWeatherTool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches wttr.in and returns formatted weather string", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          current_condition: [
            {
              temp_C: "17",
              humidity: "46",
              windspeedKmph: "12",
              FeelsLikeC: "16",
              weatherDesc: [{ value: "Partly cloudy" }],
            },
          ],
        }),
      }),
    );

    const tool = createWeatherTool({ baseUrl: "https://wttr.test" });
    const result = await tool.execute({ city: "Paris" });

    expect(result).toContain("17°C");
    expect(result).toContain("Partly cloudy");
    expect(result).toContain("humidity 46%");
    expect(fetch).toHaveBeenCalledWith(
      "https://wttr.test/Paris?format=j1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("throws when no current_condition in response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({}),
      }),
    );

    const tool = createWeatherTool({ baseUrl: "https://wttr.test" });
    await expect(tool.execute({ city: "Nowhereville" })).rejects.toThrow("No weather data for Nowhereville");
  });
});
