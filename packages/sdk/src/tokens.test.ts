import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMeter } from "./meter.js";
import { fromOpenAICompatible } from "./usage.js";

const quiet = { warn: vi.fn() };
let fetchMock: ReturnType<typeof vi.fn>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const events = () => fetchMock.mock.calls.flatMap((c) => JSON.parse((c[1] as RequestInit).body as string).events ?? []);

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue(json({}, 202));
  vi.stubGlobal("fetch", fetchMock);
  quiet.warn.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("meter.trackTokens", () => {
  it("sends a normal event for an unpriced self-hosted model, no cost needed", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    meter.trackTokens({ userId: "u1", model: "qwen3-32b", inputTokens: 1200, outputTokens: 300, cachedTokens: 200, feature: "chat" });
    await meter.flush();
    expect(fetchMock.mock.calls[0]![0]).toBe("https://fiscallm.com/api/v1/events");
    const [e] = events();
    expect(e).toMatchObject({
      userId: "u1",
      provider: "self-hosted",
      model: "qwen3-32b",
      inputTokens: 1200,
      outputTokens: 300,
      cachedTokens: 200,
      cacheWriteTokens: 0,
      feature: "chat",
    });
    expect(e).not.toHaveProperty("costUsd");
  });

  it("keeps an explicit provider, cost and jobId", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    meter.trackTokens({ userId: "u", model: "llama-3.3-70b", inputTokens: 10, outputTokens: 5, cacheWriteTokens: 2, provider: "ollama", costUsd: 0.001, jobId: "job-1" });
    await meter.flush();
    expect(events()[0]).toMatchObject({ provider: "ollama", costUsd: 0.001, cacheWriteTokens: 2, jobId: "job-1" });
  });

  it("never throws on junk input and sends nothing when disabled", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(() => meter.trackTokens(null as never)).not.toThrow();
    expect(() => meter.trackTokens({ userId: "u", model: "m", inputTokens: NaN, outputTokens: -1 })).not.toThrow();
    const off = createMeter({ apiKey: "k", disabled: true });
    off.trackTokens({ userId: "u", model: "qwen3-32b", inputTokens: 1, outputTokens: 1 });
    off.trackOpenAICompatible({ model: "qwen3-32b", usage: { prompt_tokens: 1, completion_tokens: 1 } }, { userId: "u" });
    await meter.flush();
    await off.flush();
    // Only the (cleaned-up) second call went out.
    expect(events()).toHaveLength(1);
    expect(events()[0]).toMatchObject({ inputTokens: 0, outputTokens: 0 });
  });
});

describe("meter.trackOpenAICompatible", () => {
  const vllm = {
    object: "chat.completion",
    model: "Qwen/Qwen3-32B",
    usage: { prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200, prompt_tokens_details: { cached_tokens: 300 } },
  };

  it("extracts prompt/completion/cached tokens and defaults the provider to self-hosted", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    meter.trackOpenAICompatible(vllm, { userId: "u1", feature: "chat" });
    await meter.flush();
    expect(events()[0]).toMatchObject({
      userId: "u1",
      feature: "chat",
      provider: "self-hosted",
      model: "Qwen/Qwen3-32B",
      inputTokens: 700,
      cachedTokens: 300,
      outputTokens: 200,
    });
  });

  it("names the runtime when told, and reads Responses API usage for a Codex/OpenAI wrapper", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    meter.trackOpenAICompatible({ model: "llama3.1:8b", usage: { prompt_tokens: 10, completion_tokens: 2 } }, { userId: "u", provider: "ollama" });
    meter.trackOpenAICompatible(
      { model: "gpt-5-codex", usage: { input_tokens: 500, input_tokens_details: { cached_tokens: 100 }, output_tokens: 80 } },
      { userId: "u", provider: "openai", model: "gpt-5-codex" },
    );
    await meter.flush();
    expect(events()[0]).toMatchObject({ provider: "ollama", model: "llama3.1:8b", inputTokens: 10, outputTokens: 2 });
    expect(events()[1]).toMatchObject({ provider: "openai", inputTokens: 400, cachedTokens: 100, outputTokens: 80 });
  });

  it("skips a response with no usage, warning once, and never throws", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(() => meter.trackOpenAICompatible(null, { userId: "u" })).not.toThrow();
    meter.trackOpenAICompatible({ model: "qwen3-32b" }, { userId: "u" });
    await meter.flush();
    expect(events()).toEqual([]);
    expect(quiet.warn).toHaveBeenCalledTimes(1);
  });

  it("fromOpenAICompatible is exported for direct use", () => {
    expect(fromOpenAICompatible(vllm)).toEqual({
      provider: "self-hosted",
      model: "Qwen/Qwen3-32B",
      inputTokens: 700,
      outputTokens: 200,
      cachedTokens: 300,
      cacheWriteTokens: 0,
    });
    expect(fromOpenAICompatible(vllm, "vllm")?.provider).toBe("vllm");
    expect(fromOpenAICompatible({ model: "x" })).toBeNull();
  });
});

describe("meter.setPlan", () => {
  it("posts the plan and returns true", async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: true }));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.setPlan("u1", "pro")).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://fiscallm.com/api/v1/users/plan");
    expect((init as RequestInit).method).toBe("POST");
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer k" });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ userId: "u1", plan: "pro" });
  });

  it("sends expiresAt as ISO time, from a Date or a string, and trims the plan", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.setPlan("u", " pro ", { expiresAt: new Date("2027-02-01T00:00:00Z") })).toBe(true);
    expect(await meter.setPlan("u", "pro", { expiresAt: "2027-03-01T00:00:00.000Z" })).toBe(true);
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string));
    expect(bodies[0]).toEqual({ userId: "u", plan: "pro", expiresAt: "2027-02-01T00:00:00.000Z" });
    expect(bodies[1]).toEqual({ userId: "u", plan: "pro", expiresAt: "2027-03-01T00:00:00.000Z" });
  });

  it("uses the endpoint's host when one is set", async () => {
    await createMeter({ apiKey: "k", endpoint: "http://localhost:8787/api/v1/events", logger: quiet }).setPlan("u", "pro");
    expect(fetchMock.mock.calls[0]![0]).toBe("http://localhost:8787/api/v1/users/plan");
  });

  it("returns false on server and network errors, so the caller can retry", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    fetchMock.mockResolvedValueOnce(json({ error: "boom" }, 500));
    expect(await meter.setPlan("u", "pro")).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error("network"));
    expect(await meter.setPlan("u", "pro")).toBe(false);
    fetchMock.mockResolvedValueOnce(json({ error: "invalid ingest key" }, 401));
    expect(await meter.setPlan("u", "pro")).toBe(false);
    expect(quiet.warn).toHaveBeenCalledTimes(1);
  });

  it("skips invalid plans without a network call", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.setPlan("u", "")).toBe(false);
    expect(await meter.setPlan("u", "  ")).toBe(false);
    expect(await meter.setPlan("u", "pro", { expiresAt: "not a date" })).toBe(false);
    expect(await meter.setPlan("", "pro")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns false without a key and when disabled; no network", async () => {
    expect(await createMeter({ apiKey: undefined, logger: quiet }).setPlan("u", "pro")).toBe(false);
    expect(await createMeter({ apiKey: "k", disabled: true }).setPlan("u", "pro")).toBe(false);
    vi.stubEnv("FISCALLM_DISABLED", "1");
    expect(await createMeter({ apiKey: "k" }).setPlan("u", "pro")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("drops the remembered check() answer, so the new plan applies at once", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ allow: false, plan: "free", reason: "free plan limit reached", limits: [] }))
      .mockResolvedValueOnce(json({ ok: true }))
      .mockResolvedValueOnce(json({ allow: true, plan: "pro", limits: [{ period: "day", unit: "tokens", limit: 1_000_000, used: 0, remaining: 1_000_000, resetsAt: null }] }));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect((await meter.check("u")).allow).toBe(false);
    expect(await meter.setPlan("u", "pro")).toBe(true);
    const after = await meter.check("u");
    expect(after).toMatchObject({ allow: true, plan: "pro" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
