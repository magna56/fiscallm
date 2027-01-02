import { hashKey, schema } from "@fiscallm/shared";
import { canonicalUser } from "@fiscallm/shared/credits";
import type { MetricsDb } from "@fiscallm/shared/metrics";
import { and, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { forgetChecks } from "../check/route";
import type { AnyDb } from "../ingest/db";

// Assign a user a plan directly, for subscriptions kept outside RevenueCat
// and Stripe. An unexpired manual plan takes precedence over the subscriber
// record in /v1/check (its limits first, then the subscriber's). Stored
// under the canonical user id, so aliases share one plan.
// Ingest-key auth, same as /v1/credits.

const planBody = z.object({
  userId: z.string().min(1).max(256),
  // Null, omitted or blank clears the manual plan.
  plan: z.string().trim().max(128).nullish(),
  expiresAt: z.iso
    .datetime({ offset: true })
    .transform((s) => new Date(s))
    .nullish(),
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

export function usersRoute(getDb: () => AnyDb) {
  return new Hono().post("/plan", async (c) => {
    const db = getDb();
    const app = await appFor(db, c.req.header("authorization"));
    if (!app) return c.json({ error: "invalid ingest key" }, 401);
    const parsed = planBody.safeParse(await c.req.json().catch(() => undefined));
    if (!parsed.success) {
      return c.json({ error: "send { userId, plan } and, optionally, { expiresAt }; plan null clears" }, 400);
    }
    const { userId, plan, expiresAt } = parsed.data;
    const canonical = await canonicalUser(db as unknown as MetricsDb, app.id, userId);

    if (!plan) {
      // Clear under both the id as sent and the canonical id, so a row set
      // before an alias merge cannot survive the clear.
      await db
        .delete(schema.manualPlans)
        .where(
          and(
            eq(schema.manualPlans.appId, app.id),
            inArray(schema.manualPlans.userId, [...new Set([userId, canonical])]),
          ),
        );
      forgetChecks(app.id, [userId, canonical]);
      return c.json({ userId: canonical, plan: null, expiresAt: null });
    }

    const [row] = await db
      .insert(schema.manualPlans)
      .values({ appId: app.id, userId: canonical, plan, expiresAt: expiresAt ?? null })
      .onConflictDoUpdate({
        target: [schema.manualPlans.appId, schema.manualPlans.userId],
        set: { plan, expiresAt: expiresAt ?? null, updatedAt: new Date() },
      })
      .returning();
    forgetChecks(app.id, [userId, canonical]);
    return c.json({
      userId: canonical,
      plan: row!.plan,
      expiresAt: row!.expiresAt?.toISOString() ?? null,
    });
  });
}
