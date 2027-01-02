import { hashKey, schema } from "@fiscallm/shared";
import { grantTopUp, refundTopUp } from "@fiscallm/shared/credits";
import type { MetricsDb } from "@fiscallm/shared/metrics";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import type { AnyDb } from "../ingest/db";
import { recompute, setAlias } from "../revenuecat/store";
import { revenueBatchSchema, type RevenueEvent, type RowSource, toRcEvent } from "./convert";

/** POST /api/v1/revenue: purchases from any billing system, by ingest key. */
export function revenueRoute(getDb: () => AnyDb) {
  return new Hono().post("/", async (c) => {
    const key = c.req.header("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!key) return c.json({ error: "missing ingest key" }, 401);
    const db = getDb();
    const [app] = await db
      .select({ id: schema.apps.id, testMode: schema.apps.testMode })
      .from(schema.apps)
      .where(eq(schema.apps.ingestKeyHash, await hashKey(key)))
      .limit(1);
    if (!app) return c.json({ error: "invalid ingest key" }, 401);

    const parsed = revenueBatchSchema.safeParse(await c.req.json().catch(() => undefined));
    if (!parsed.success) {
      const issues = parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message }));
      return c.json({ error: "invalid events", issues }, 400);
    }

    const result = await storeRevenueEvents(db, app, parsed.data.events);
    return c.json(result, 202);
  });
}

/**
 * Stores revenue events as the same rows RevenueCat webhooks produce and
 * recomputes each user's subscription state. Events already stored (same id)
 * are skipped, so retries are safe.
 */
export async function storeRevenueEvents(
  db: AnyDb,
  app: { id: string; testMode: boolean },
  events: RevenueEvent[],
  src?: RowSource | ((e: RevenueEvent) => RowSource),
): Promise<{ accepted: number; duplicates: number }> {
  const rows = events.map((e) => toRcEvent(app.id, e, typeof src === "function" ? src(e) : src));
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(schema.rcEvents).values(rows).onConflictDoNothing().returning({ id: schema.rcEvents.id });
    const insertedIds = new Set(inserted.map((r) => r.id));
    // Users may already be known under a RevenueCat alias; keep that canonical id.
    const users = [...new Set(events.map((e) => e.userId))];
    for (const user of users) {
      const [known] = await tx
        .select({ c: schema.userAliases.canonicalUserId })
        .from(schema.userAliases)
        .where(and(eq(schema.userAliases.appId, app.id), eq(schema.userAliases.alias, user)));
      const canonical = known?.c ?? user;
      await setAlias(tx, app.id, [user], canonical);
      await recompute(tx, app, canonical, new Date());
    }
    // One-time purchases of a mapped top-up product grant credits (Stripe
    // one-time invoices and trackRevenue({ oneTime: true }) alike); a refund
    // of that product reverses the grant. Retries insert nothing, so they
    // grant nothing; the ledger source id is a second guard.
    const mdb = tx as unknown as MetricsDb;
    for (const [i, e] of events.entries()) {
      const rowId = rows[i]!.id;
      if (!insertedIds.has(rowId) || (!app.testMode && e.environment === "sandbox")) continue;
      if (e.type === "purchase" && e.oneTime) await grantTopUp(mdb, app.id, e.userId, e.productId ?? null, rowId);
      else if (e.type === "refund") await refundTopUp(mdb, app.id, e.userId, e.productId ?? null, rowId);
    }
    return { accepted: inserted.length, duplicates: rows.length - inserted.length };
  });
}
