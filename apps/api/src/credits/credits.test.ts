import { PGlite } from "@electric-sql/pglite";
import { generateIngestKey, hashKey, schema } from "@fiscallm/shared";
import { creditStatus } from "@fiscallm/shared/credits";
import type { MetricsDb } from "@fiscallm/shared/metrics";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Hono } from "hono";
import { fileURLToPath } from "node:url";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AnyDb } from "../ingest/db";
import { storeEvents } from "../ingest/store";
import { creditsRoute } from "./route";

const migrationsFolder = fileURLToPath(new URL("../../../../packages/shared/drizzle", import.meta.url));

let db: AnyDb;
let appId: string;
let key: string;
const api = () => new Hono().route("/v1/credits", creditsRoute(() => db));
const auth = () => ({ authorization: `Bearer ${key}`, "content-type": "application/json" });

beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder });
  db = pg as unknown as AnyDb;
});

beforeEach(async () => {
  await db.delete(schema.apps);
  key = generateIngestKey();
  const [app] = await db
    .insert(schema.apps)
    .values({ name: "test", ownerId: crypto.randomUUID(), ingestKeyHash: await hashKey(key), rcWebhookSecret: "x" })
    .returning();
  appId = app!.id;
});

describe("/v1/credits", () => {
  it("grants idempotently and reports the balance", async () => {
    const grant = () =>
      api().request("/v1/credits/grant", {
        method: "POST",
        headers: auth(),
        body: JSON.stringify({ userId: "u", credits: 500, idempotencyKey: "order-1" }),
      });
    expect(await (await grant()).json()).toMatchObject({ enabled: true, balance: 500, tokensPerCredit: 1000 });
    expect(await (await grant()).json()).toMatchObject({ balance: 500 });
    const balance = await api().request("/v1/credits/balance?userId=u", { headers: auth() });
    expect(await balance.json()).toMatchObject({ enabled: true, balance: 500, buckets: { promo: 0, purchased: 500 } });
  });

  it("rejects a bad key and a missing userId", async () => {
    expect((await api().request("/v1/credits/balance?userId=u")).status).toBe(401);
    expect((await api().request("/v1/credits/balance", { headers: auth() })).status).toBe(400);
  });
});

describe("ingest debit", () => {
  const event = (id: string, tokens: number) => ({
    appId,
    id,
    userId: "u",
    ts: new Date(),
    provider: "openai",
    model: "gpt-5",
    inputTokens: tokens,
    outputTokens: 0,
    cachedTokens: 0,
    cacheWriteTokens: 0,
    costUsd: "1",
    costSource: "client" as const,
  });

  it("rolls tokens up and debits only overflow past the 1M/day cap", async () => {
    await db.insert(schema.planLimits).values({ appId, plan: "free", period: "day", maxTokens: 1_000_000 });
    await db.insert(schema.creditSettings).values({ appId });
    await api().request("/v1/credits/grant", {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ userId: "u", credits: 500, idempotencyKey: "order-1" }),
    });

    // 900k tokens: inside the cap, no debit.
    await storeEvents(db, [event(crypto.randomUUID(), 900_000)]);
    expect((await creditStatus(db as unknown as MetricsDb, appId, "u")).balance).toBe(500);

    // +200k crosses the cap: only 100k overflow = 100 credits debited.
    const crossing = event(crypto.randomUUID(), 200_000);
    await storeEvents(db, [crossing]);
    expect((await creditStatus(db as unknown as MetricsDb, appId, "u")).balance).toBe(400);

    // A retry of the same event inserts nothing and debits nothing.
    await storeEvents(db, [crossing]);
    expect((await creditStatus(db as unknown as MetricsDb, appId, "u")).balance).toBe(400);

    const [daily] = await db.select().from(schema.dailyUserCost);
    expect(daily).toMatchObject({ tokens: 1_100_000, requests: 2 });
  });

  it("debits nothing when credits are disabled", async () => {
    await db.insert(schema.planLimits).values({ appId, plan: "free", period: "day", maxTokens: 1_000_000 });
    await storeEvents(db, [event(crypto.randomUUID(), 2_000_000)]);
    expect(await db.select().from(schema.creditLedger)).toEqual([]);
  });
});
