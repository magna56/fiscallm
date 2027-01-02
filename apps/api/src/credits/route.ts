import { hashKey, schema } from "@fiscallm/shared";
import { creditSettings, creditStatus, grantCredits } from "@fiscallm/shared/credits";
import type { MetricsDb } from "@fiscallm/shared/metrics";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { forgetChecks } from "../check/route";
import type { AnyDb } from "../ingest/db";

// Buyable credits: grant them when a user buys a top-up outside RevenueCat
// or Stripe (or for a promo), and read the balance to render "412 left".
// Ingest-key auth, same as /v1/check.

const grantBody = z.object({
  userId: z.string().min(1).max(256),
  credits: z.number().positive().max(1_000_000),
  bucket: z.enum(["promo", "purchased"]).optional(),
  idempotencyKey: z.string().min(1).max(200),
});

async function appFor(db: AnyDb, header: string | undefined) {
  const key = header?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!key) return null;
  const [app] = await db
    .select({ id: schema.apps.id })
    .from(schema.apps)
    .where(eq(schema.apps.ingestKeyHash, await hashKey(key)))
    .limit(1);
  return app ?? null;
}

export function creditsRoute(getDb: () => AnyDb) {
  return new Hono()
    .post("/grant", async (c) => {
      const db = getDb();
      const app = await appFor(db, c.req.header("authorization"));
      if (!app) return c.json({ error: "invalid ingest key" }, 401);
      const parsed = grantBody.safeParse(await c.req.json().catch(() => undefined));
      if (!parsed.success) return c.json({ error: "send { userId, credits, idempotencyKey } and, optionally, { bucket }" }, 400);
      const { userId, credits, bucket, idempotencyKey } = parsed.data;
      const mdb = db as unknown as MetricsDb;
      // Granting through the API turns credits on with the defaults
      // (1 credit = 1,000 tokens, overflow allowed) if they were off.
      if (!(await creditSettings(mdb, app.id))) {
        await db.insert(schema.creditSettings).values({ appId: app.id }).onConflictDoNothing();
      }
      await grantCredits(mdb, app.id, userId, credits, {
        bucket: bucket ?? "purchased",
        reason: bucket === "promo" ? "promo" : "topup",
        sourceId: `api:${idempotencyKey}`,
      });
      forgetChecks(app.id, [userId]);
      return c.json(await creditStatus(mdb, app.id, userId));
    })
    .get("/balance", async (c) => {
      const db = getDb();
      const app = await appFor(db, c.req.header("authorization"));
      if (!app) return c.json({ error: "invalid ingest key" }, 401);
      const userId = c.req.query("userId");
      if (!userId) return c.json({ error: "send ?userId=" }, 400);
      return c.json(await creditStatus(db as unknown as MetricsDb, app.id, userId));
    });
}
