import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { aiConfig, aiConfigStatus } from "@/lib/ai/config";
import { aiJson, discoverOpenRouterModels } from "@/lib/ai/providers";

const fetchMock = vi.fn<typeof fetch>();
const completion = (content: string, model = "fixture/model:free") =>
  Response.json({ model, choices: [{ message: { content } }], usage: { total_tokens: 8 } });
const parser = z.object({ ok: z.literal(true) });

beforeEach(() => {
  vi.stubEnv("NEWS_AI_ENABLED", "true");
  vi.stubEnv("NEWS_AI_PROVIDER", "auto");
  vi.stubEnv("FIRECRAWL_API_KEY", "fixture");
  vi.stubEnv("NEWS_AI_SEARCH_PROVIDER", "firecrawl");
  vi.stubEnv("GROQ_API_KEY", undefined);
  vi.stubEnv("OPENROUTER_API_KEY", undefined);
  vi.stubEnv("OPENROUTER_FREE_ONLY", undefined);
  vi.stubEnv("OPENROUTER_MODEL", undefined);
  fetchMock.mockReset().mockRejectedValue(new Error("Unexpected provider request"));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("AI provider routing", () => {
  it("defaults to the free router and requires explicit paid opt-in", () => {
    expect(aiConfig().openrouterModel).toBe("openrouter/free");
    expect(aiConfig().openrouterFreeOnly).toBe(true);
    vi.stubEnv("OPENROUTER_FREE_ONLY", "typo");
    expect(aiConfig().openrouterFreeOnly).toBe(true);
    vi.stubEnv("OPENROUTER_FREE_ONLY", "false");
    expect(aiConfig().openrouterFreeOnly).toBe(false);
  });

  it("reports readiness for OpenRouter-only mode without key material", () => {
    vi.stubEnv("NEWS_AI_PROVIDER", "openrouter");
    expect(aiConfigStatus().ready).toBe(false);
    vi.stubEnv("OPENROUTER_API_KEY", "fixture-openrouter-key");
    expect(aiConfigStatus()).toMatchObject({ ready: true, hasOpenRouterKey: true, hasGroqKey: false });
    expect(JSON.stringify(aiConfigStatus())).not.toContain("fixture-openrouter-key");
  });

  it("accepts numeric and string catalog prices and rejects a paid entry with a free-looking ID", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({
      data: [
        { id: "fixture/zero", pricing: { prompt: "0", completion: "0.0", request: 0 }, architecture: { input_modalities: ["text", "image"] }, supported_parameters: ["tools"] },
        { id: "fixture/paid:free", pricing: { prompt: "0", completion: "0", request: "1" } },
        { id: "fixture/unknown", pricing: { prompt: "", completion: 0 } },
      ],
    }));
    const catalog = await discoverOpenRouterModels(true);
    expect(catalog).toMatchObject([
      { id: "fixture/zero", free: true, vision: true, toolCalling: true, structuredOutput: false },
      { id: "fixture/paid:free", free: false },
      { id: "fixture/unknown", free: false },
    ]);
  });

  it("uses openrouter/free with a zero-price provider limit and records the actual model", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "fixture");
    fetchMock.mockResolvedValueOnce(completion('{"ok":true}'));

    const result = await aiJson("system", "user", { parse: (value) => parser.parse(value) });
    expect(result).toMatchObject({ provider: "openrouter", model: "fixture/model:free", totalTokens: 8, data: { ok: true } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      model: "openrouter/free",
      provider: { require_parameters: true, max_price: { prompt: 0, completion: 0, request: 0 } },
    });
  });

  it("refuses a paid custom model without making an inference request", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "fixture");
    vi.stubEnv("OPENROUTER_MODEL", "fixture/paid:free");
    fetchMock.mockResolvedValueOnce(Response.json({
      data: [{ id: "fixture/paid:free", pricing: { prompt: "0.01", completion: "0" } }],
    }));
    await discoverOpenRouterModels(true);
    await expect(aiJson("system", "user")).rejects.toThrow("could not be verified as free");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a working Groq deployment ahead of OpenRouter in auto mode", async () => {
    vi.stubEnv("GROQ_API_KEY", "fixture");
    vi.stubEnv("OPENROUTER_API_KEY", "fixture");
    fetchMock.mockResolvedValueOnce(completion('{"ok":true}'));
    expect((await aiJson("system", "user")).provider).toBe("groq");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("api.groq.com");
  });

  it("falls back when Groq returns a JSON object that fails schema validation", async () => {
    vi.stubEnv("GROQ_API_KEY", "fixture");
    vi.stubEnv("OPENROUTER_API_KEY", "fixture");
    fetchMock.mockResolvedValueOnce(completion('{"ok":false}')).mockResolvedValueOnce(completion('{"ok":true}'));
    const result = await aiJson("system", "user", { parse: (value) => parser.parse(value) });
    expect(result.provider).toBe("openrouter");
    expect(result.data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries rate-limited requests within the shared request limit before fallback", async () => {
    vi.useFakeTimers();
    vi.stubEnv("GROQ_API_KEY", "fixture");
    vi.stubEnv("OPENROUTER_API_KEY", "fixture");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 }));
    }
    fetchMock.mockResolvedValueOnce(completion('{"ok":true}'));
    const result = aiJson("system", "user");
    await vi.runAllTimersAsync();
    expect((await result).provider).toBe("openrouter");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
