import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMeter } from "./meter.js";

const quiet = { warn: vi.fn() };
let fetchMock: ReturnType<typeof vi.fn>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const status = { enabled: true, balance: 120, tokensPerCredit: 1000, coveringOverflow: false, buckets: { promo: 20, purchased: 100 } };

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  quiet.warn.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("meter.balance", () => {
  it("asks the server and returns the balance", async () => {
    fetchMock.mockResolvedValueOnce(json(status));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.balance("user 1")).toEqual(status);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://fiscallm.com/api/v1/credits/balance?userId=user%201");
    expect((init as RequestInit).method).toBeUndefined();
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer k" });
  });

  it("returns enabled: false as an answer, not a failure", async () => {
    const off = { enabled: false, balance: 0, tokensPerCredit: 1000, coveringOverflow: false, buckets: { promo: 0, purchased: 0 } };
    fetchMock.mockResolvedValueOnce(json(off));
    expect(await createMeter({ apiKey: "k", logger: quiet }).balance("u")).toEqual(off);
  });

  it("uses the endpoint's host when one is set", async () => {
    fetchMock.mockResolvedValueOnce(json(status));
    await createMeter({ apiKey: "k", endpoint: "http://localhost:8787/api/v1/events", logger: quiet }).balance("u");
    expect(fetchMock.mock.calls[0]![0]).toBe("http://localhost:8787/api/v1/credits/balance?userId=u");
  });

  it("returns null on server errors, network errors, bad bodies and malformed answers", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    fetchMock.mockResolvedValueOnce(json({ error: "boom" }, 500));
    expect(await meter.balance("a")).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("network"));
    expect(await meter.balance("b")).toBeNull();
    fetchMock.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    expect(await meter.balance("c")).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    expect(await meter.balance("d")).toBeNull();
    fetchMock.mockResolvedValueOnce(json({ enabled: true, balance: 5 }));
    expect(await meter.balance("e")).toBeNull();
  });

  it("warns once about a refused key, and still returns null", async () => {
    fetchMock.mockResolvedValue(json({ error: "invalid ingest key" }, 401));
    const meter = createMeter({ apiKey: "bad", logger: quiet });
    expect(await meter.balance("a")).toBeNull();
    expect(await meter.balance("b")).toBeNull();
    expect(quiet.warn).toHaveBeenCalledTimes(1);
  });

  it("returns null without a key, without a user, and when disabled; no network", async () => {
    expect(await createMeter({ apiKey: undefined, logger: quiet }).balance("u")).toBeNull();
    expect(await createMeter({ apiKey: "k", logger: quiet }).balance("")).toBeNull();
    expect(await createMeter({ apiKey: "k", disabled: true }).balance("u")).toBeNull();
    vi.stubEnv("FISCALLM_DISABLED", "1");
    expect(await createMeter({ apiKey: "k" }).balance("u")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("meter.grantCredits", () => {
  it("posts the grant and returns the new balance", async () => {
    fetchMock.mockResolvedValueOnce(json({ ...status, balance: 170, buckets: { promo: 70, purchased: 100 } }));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.grantCredits("u", { credits: 50, bucket: "promo", idempotencyKey: "promo-1" })).toMatchObject({ balance: 170, buckets: { promo: 70 } });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://fiscallm.com/api/v1/credits/grant");
    expect((init as RequestInit).method).toBe("POST");
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer k" });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ userId: "u", credits: 50, bucket: "promo", idempotencyKey: "promo-1" });
  });

  it("omits the bucket when none is given", async () => {
    fetchMock.mockResolvedValueOnce(json(status));
    await createMeter({ apiKey: "k", logger: quiet }).grantCredits("u", { credits: 10, idempotencyKey: "inv_1" });
    expect(JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string)).toEqual({ userId: "u", credits: 10, idempotencyKey: "inv_1" });
  });

  it("returns null on failure, so the caller can retry with the same key", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    const grant = { credits: 50, bucket: "purchased" as const, idempotencyKey: "inv_2" };
    fetchMock.mockResolvedValueOnce(json({ error: "boom" }, 500));
    expect(await meter.grantCredits("u", grant)).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("network"));
    expect(await meter.grantCredits("u", grant)).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    expect(await meter.grantCredits("u", grant)).toBeNull();
    fetchMock.mockResolvedValueOnce(json({ enabled: true }));
    expect(await meter.grantCredits("u", grant)).toBeNull();
  });

  it("skips invalid grants without a network call", async () => {
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.grantCredits("u", { credits: 0, idempotencyKey: "x" })).toBeNull();
    expect(await meter.grantCredits("u", { credits: -5, idempotencyKey: "x" })).toBeNull();
    expect(await meter.grantCredits("u", { credits: NaN, idempotencyKey: "x" })).toBeNull();
    expect(await meter.grantCredits("u", { credits: 5, idempotencyKey: "" })).toBeNull();
    expect(await meter.grantCredits("u", { credits: 5, bucket: "free" as never, idempotencyKey: "x" })).toBeNull();
    expect(await meter.grantCredits("", { credits: 5, idempotencyKey: "x" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null without a key and when disabled; no network", async () => {
    const grant = { credits: 5, idempotencyKey: "x" };
    expect(await createMeter({ apiKey: undefined, logger: quiet }).grantCredits("u", grant)).toBeNull();
    expect(await createMeter({ apiKey: "k", disabled: true }).grantCredits("u", grant)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("meter.check with credits", () => {
  it("returns the credits and a tokens limit", async () => {
    const limits = [{ period: "day", unit: "tokens", limit: 1_000_000, used: 1_000_000, remaining: 0, resetsAt: "2026-11-12T00:00:00.000Z" }];
    const credits = { ...status, coveringOverflow: true };
    fetchMock.mockResolvedValueOnce(json({ allow: true, plan: "pro_monthly", limits, credits }));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.check("u")).toEqual({ allow: true, plan: "pro_monthly", limits, credits, source: "server" });
  });

  it("keeps credits: null when credits are not enabled", async () => {
    fetchMock.mockResolvedValueOnce(json({ allow: true, limits: [], credits: null }));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    expect(await meter.check("u")).toEqual({ allow: true, limits: [], credits: null, source: "server" });
  });

  it("counts tracked tokens against the remembered answer, without refusing", async () => {
    const limits = [{ period: "day", unit: "tokens", limit: 1_000_000, used: 999_000, remaining: 1000, resetsAt: "2026-11-12T00:00:00.000Z" }];
    fetchMock.mockImplementation(async () => json({ allow: true, plan: "pro_monthly", limits, credits: { ...status, coveringOverflow: true } }));
    const meter = createMeter({ apiKey: "k", logger: quiet });
    await meter.check("u");
    meter.track({ userId: "u", provider: "openai", model: "gpt-4o-mini", inputTokens: 1500, outputTokens: 500 });
    const after = await meter.check("u");
    // Past the token limit, but credits may be covering it: the server decides.
    expect(after.allow).toBe(true);
    expect(after.limits).toMatchObject([{ used: 1_001_000, remaining: 0 }]);
    expect(after.credits).toMatchObject({ coveringOverflow: true });
  });
});
