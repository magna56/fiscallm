import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { creditStatus, debitCredits, grantCredits, grantTopUp, refundTopUp } from "./credits";
import type { MetricsDb } from "./metrics";
import { checkPlanAllowance, overflowTokens } from "./plan-limits";
import * as schema from "./schema";

const NOW = new Date("2026-10-17T12:00:00Z");
let db: MetricsDb;
let appId: string;

beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema });
  await migrate(pg, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  db = pg as unknown as MetricsDb;
});

beforeEach(async () => {
  await db.delete(schema.apps);
  const [a] = await db
    .insert(schema.apps)
    .values({ name: "Acme", ownerId: crypto.randomUUID(), ingestKeyHash: crypto.randomUUID(), rcWebhookSecret: "x" })
    .returning();
  appId = a!.id;
  // Free plan: 1M tokens a day.
  await db.insert(schema.planLimits).values({ appId, plan: "free", period: "day", maxTokens: 1_000_000 });
});

const useTokens = (userId: string, tokens: number) =>
  db.insert(schema.dailyUserCost).values({ appId, userId, day: "2026-10-17", costUsd: "1", requests: 10, tokens });
const enableCredits = () => db.insert(schema.creditSettings).values({ appId });

describe("token cap", () => {
  it("allows under 1M tokens and reports what is left", async () => {
    await useTokens("u", 999_000);
    const a = await checkPlanAllowance(db, appId, "u", undefined, NOW);
    expect(a.allow).toBe(true);
    expect(a.credits).toBeNull();
    expect(a.limits).toEqual([
      { period: "day", unit: "tokens", limit: 1_000_000, used: 999_000, remaining: 1_000, resetsAt: "2026-10-18T00:00:00.000Z" },
    ]);
  });

  it("refuses at 1M tokens when credits are disabled", async () => {
    await useTokens("u", 1_000_000);
    const a = await checkPlanAllowance(db, appId, "u", undefined, NOW);
    expect(a).toMatchObject({ allow: false, reason: "free plan limit reached (1,000,000 of 1,000,000 tokens today)", credits: null });
  });
});

describe("credits cover overflow", () => {
  it("allows past the cap while balance is above zero, then refuses out of credits", async () => {
    await enableCredits();
    await useTokens("u", 1_200_000);
    await grantCredits(db, appId, "u", 500, { sourceId: "grant-1" });
    const covered = await checkPlanAllowance(db, appId, "u", undefined, NOW);
    expect(covered.allow).toBe(true);
    expect(covered.credits).toMatchObject({ enabled: true, balance: 500, tokensPerCredit: 1000, coveringOverflow: true });

    await debitCredits(db, appId, "u", 500, "usage-1");
    const empty = await checkPlanAllowance(db, appId, "u", undefined, NOW);
    expect(empty.allow).toBe(false);
    expect(empty.reason).toContain("out of credits (0 left)");
    expect(empty.credits).toMatchObject({ balance: 0, coveringOverflow: false });
  });

  it("never overrides a Block budget or a request limit", async () => {
    await enableCredits();
    await useTokens("u", 1_200_000);
    await grantCredits(db, appId, "u", 500, { sourceId: "grant-1" });
    await db.insert(schema.alertRules).values({ appId, kind: "user_daily_cost", threshold: "0.50", enforce: true });
    const blocked = await checkPlanAllowance(db, appId, "u", undefined, NOW);
    expect(blocked.allow).toBe(false);
    expect(blocked.reason).toContain("daily AI budget reached");
  });

  it("grant is idempotent on its source id", async () => {
    await enableCredits();
    expect(await grantCredits(db, appId, "u", 500, { sourceId: "grant-1" })).toBe(true);
    expect(await grantCredits(db, appId, "u", 500, { sourceId: "grant-1" })).toBe(false);
    expect((await creditStatus(db, appId, "u")).balance).toBe(500);
  });

  it("debits promo before purchased, and a retry debits nothing more", async () => {
    await enableCredits();
    await grantCredits(db, appId, "u", 100, { bucket: "promo", reason: "promo", sourceId: "promo-1" });
    await grantCredits(db, appId, "u", 500, { sourceId: "grant-1" });
    expect(await debitCredits(db, appId, "u", 150, "usage-1")).toBe(150);
    expect(await debitCredits(db, appId, "u", 150, "usage-1")).toBe(0);
    const status = await creditStatus(db, appId, "u");
    expect(status.buckets).toEqual({ promo: 0, purchased: 450 });
    expect(status.balance).toBe(450);
  });

  it("top-up product grants once; refund reverses it", async () => {
    await enableCredits();
    await db.insert(schema.creditProducts).values({ appId, productId: "credits_500", credits: "500" });
    expect(await grantTopUp(db, appId, "u", "credits_500", "rc:event-1")).toBe(500);
    expect(await grantTopUp(db, appId, "u", "credits_500", "rc:event-1")).toBe(0);
    expect(await grantTopUp(db, appId, "u", "pro_monthly", "rc:event-2")).toBe(0);
    expect(await refundTopUp(db, appId, "u", "credits_500", "rc:event-3")).toBe(500);
    expect(await refundTopUp(db, appId, "u", "credits_500", "rc:event-3")).toBe(0);
    expect((await creditStatus(db, appId, "u")).balance).toBe(0);
  });
});

describe("overflowTokens", () => {
  it("debits only the part of a batch above the cap", () => {
    // Batch took usage 900k -> 1.1M against a 1M cap: 100k overflow.
    expect(overflowTokens([{ period: "day", cap: 1_000_000, used: 1_100_000 }], 200_000)).toBe(100_000);
    // Already over the cap: the whole batch is overflow.
    expect(overflowTokens([{ period: "day", cap: 1_000_000, used: 1_300_000 }], 50_000)).toBe(50_000);
    // Inside the cap, and no cap at all: nothing.
    expect(overflowTokens([{ period: "day", cap: 1_000_000, used: 900_000 }], 50_000)).toBe(0);
    expect(overflowTokens([], 50_000)).toBe(0);
    // Tightest cap wins.
    expect(
      overflowTokens(
        [
          { period: "day", cap: 1_000_000, used: 1_100_000 },
          { period: "month", cap: 5_000_000, used: 5_050_000 },
        ],
        200_000,
      ),
    ).toBe(100_000);
  });
});
