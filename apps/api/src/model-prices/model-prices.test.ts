import { schema } from "@fiscallm/shared";
import { creditStatus } from "@fiscallm/shared/credits";
import type { MetricsDb } from "@fiscallm/shared/metrics";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { creditsRoute } from "../credits/route";
import type { AnyDb } from "../ingest/db";
import { eventsRoute } from "../ingest/route";
import { freshApp, testDb } from "../test/app";
import { modelPricesRoute } from "./route";

let db: AnyDb;
let appId: string;
let key: string;
const api = () =>
  new Hono()
    .route("/v1/events", eventsRoute(() => db))
    .route("/v1/credits", creditsRoute(() => db))
    .route("/v1/model-prices", modelPricesRoute(() => db));
const auth = () => ({ authorization: `Bearer ${key}`, "content-type": "application/json" });

beforeAll(async () => {
  db = await testDb();
});

beforeEach(async () => {
  ({ appId, key } = await freshApp(db));
});

const post = (path: string, body: unknown, method = "POST") =>
  api().request(path, { method, headers: auth(), body: JSON.stringify(body) });

const event = (over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  userId: "user-1",
  ts: new Date().toISOString(),
  model: "llama-3.1-8b",
  inputTokens: 1_000_000,
  outputTokens: 1_000_000,
  ...over,
});

describe("provider-less ingest", () => {
  it("defaults the provider, counts tokens toward the cap, and debits credit overflow", async () => {
    await db.insert(schema.planLimits).values({ appId, plan: "free", period: "day", maxTokens: 1_000_000 });
    await post("/v1/credits/grant", { userId: "user-1", credits: 500, idempotencyKey: "order-1" });

    // No provider, no custom price, no costUsd: stored unpriced, but the
    // 1.2M tokens still roll up and the 200k past the cap debit 200 credits.
    const res = await post("/v1/events", { events: [event({ inputTokens: 1_200_000, outputTokens: 0 })] });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 1, duplicates: 0, unpriced: 1 });

    const [row] = await db.select().from(schema.aiEvents);
    expect(row).toMatchObject({ provider: "self-hosted", model: "llama-3.1-8b", costUsd: null });
    const [daily] = await db.select().from(schema.dailyUserCost);
    expect(daily).toMatchObject({ tokens: 1_200_000, requests: 1 });
    expect((await creditStatus(db as unknown as MetricsDb, appId, "user-1")).balance).toBe(300);
  });

  it("treats a null or blank provider as omitted, and still requires a model", async () => {
    expect((await post("/v1/events", { events: [event({ provider: null }), event({ provider: "  " })] })).status).toBe(202);
    const rows = await db.select().from(schema.aiEvents);
    expect(rows.map((r) => r.provider)).toEqual(["self-hosted", "self-hosted"]);
    const noModel = event();
    delete (noModel as Record<string, unknown>).model;
    expect((await post("/v1/events", { events: [noModel] })).status).toBe(400);
  });
});

describe("/v1/model-prices", () => {
  it("sets, lists, reprices and deletes a custom price that ingest then uses", async () => {
    const set = await post("/v1/model-prices", { model: "llama-3.1-8b", inputPerMtok: 0.5, outputPerMtok: 1.5 });
    expect(set.status).toBe(200);
    expect(await set.json()).toMatchObject({ provider: "self-hosted", model: "llama-3.1-8b", inputPerMtok: 0.5, outputPerMtok: 1.5 });

    const list = await api().request("/v1/model-prices", { headers: auth() });
    expect(((await list.json()) as { prices: unknown[] }).prices).toHaveLength(1);

    // Provider-less event: 1M in at $0.50 + 1M out at $1.50.
    await post("/v1/events", { events: [event()] });
    // Same model under another provider: the any-provider fallback prices it.
    await post("/v1/events", { events: [event({ provider: "ollama" })] });
    let rows = await db.select().from(schema.aiEvents);
    expect(rows.map((r) => Number(r.costUsd))).toEqual([2, 2]);
    expect(rows.every((r) => r.costSource === "override")).toBe(true);

    // An exact provider+model price wins over the fallback.
    await post("/v1/model-prices", { provider: "ollama", model: "llama-3.1-8b", inputPerMtok: 10, outputPerMtok: 10 });
    await post("/v1/events", { events: [event({ provider: "ollama" }), event()] });
    rows = await db.select().from(schema.aiEvents);
    expect(rows.slice(2).map((r) => Number(r.costUsd))).toEqual([20, 2]);

    // Repricing the same provider+model updates in place.
    await post("/v1/model-prices", { model: "llama-3.1-8b", inputPerMtok: 1, outputPerMtok: 1 });
    await post("/v1/events", { events: [event()] });
    rows = await db.select().from(schema.aiEvents);
    expect(Number(rows.at(-1)!.costUsd)).toBe(2);

    // Delete by query and by body; afterwards the model is unpriced again.
    const del = await api().request("/v1/model-prices?provider=ollama&model=llama-3.1-8b", { method: "DELETE", headers: auth() });
    expect(await del.json()).toEqual({ ok: true, deleted: true });
    expect(await (await post("/v1/model-prices", { model: "llama-3.1-8b" }, "DELETE")).json()).toEqual({ ok: true, deleted: true });
    expect(await (await post("/v1/model-prices", { model: "llama-3.1-8b" }, "DELETE")).json()).toEqual({ ok: true, deleted: false });
    const res = await post("/v1/events", { events: [event()] });
    expect(await res.json()).toEqual({ accepted: 1, duplicates: 0, unpriced: 1 });
  });

  it("wins over the price table for a listed model", async () => {
    await post("/v1/model-prices", { provider: "openai", model: "gpt-4o", inputPerMtok: 1, outputPerMtok: 1 });
    await post("/v1/events", { events: [event({ provider: "openai", model: "gpt-4o", outputTokens: 0 })] });
    const [row] = await db.select().from(schema.aiEvents);
    expect(Number(row!.costUsd)).toBe(1); // table would be $2.50
    expect(row!.costSource).toBe("override");
  });

  it("rejects a bad key and invalid prices", async () => {
    expect((await api().request("/v1/model-prices")).status).toBe(401);
    expect((await post("/v1/model-prices", { model: "x", inputPerMtok: -1, outputPerMtok: 1 })).status).toBe(400);
    expect((await post("/v1/model-prices", { inputPerMtok: 1, outputPerMtok: 1 })).status).toBe(400);
  });
});
