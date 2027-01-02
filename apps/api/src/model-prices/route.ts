import { hashKey, schema } from "@fiscallm/shared";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AnyDb } from "../ingest/db";

// Custom per-model pricing for self-hosted or unlisted models: set a price
// once and ingest costs those events from it (exact provider+model first,
// then the model under any provider), ahead of the price table.
// Ingest-key auth, same as /v1/credits.

const provider = z
  .string()
  .max(64)
  .nullish()
  .transform((p) => p?.trim().toLowerCase() || "self-hosted");
const model = z.string().trim().min(1).max(128);
const rate = z.number().nonnegative().max(1_000_000);

const setBody = z.object({
  provider,
  model,
  inputPerMtok: rate,
  outputPerMtok: rate,
});
const deleteBody = z.object({ provider, model });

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

type PriceRow = typeof schema.modelPriceOverrides.$inferSelect;
const shape = (r: PriceRow) => ({
  provider: r.provider,
  model: r.model,
  inputPerMtok: Number(r.inputPerMtok),
  outputPerMtok: Number(r.outputPerMtok),
  createdAt: r.createdAt.toISOString(),
});

export function modelPricesRoute(getDb: () => AnyDb) {
  return new Hono()
    .get("/", async (c) => {
      const db = getDb();
      const app = await appFor(db, c.req.header("authorization"));
      if (!app) return c.json({ error: "invalid ingest key" }, 401);
      const rows = await db
        .select()
        .from(schema.modelPriceOverrides)
        .where(eq(schema.modelPriceOverrides.appId, app.id))
        .orderBy(asc(schema.modelPriceOverrides.provider), asc(schema.modelPriceOverrides.model));
      return c.json({ prices: rows.map(shape) });
    })
    .post("/", async (c) => {
      const db = getDb();
      const app = await appFor(db, c.req.header("authorization"));
      if (!app) return c.json({ error: "invalid ingest key" }, 401);
      const parsed = setBody.safeParse(await c.req.json().catch(() => undefined));
      if (!parsed.success) {
        return c.json({ error: "send { model, inputPerMtok, outputPerMtok } and, optionally, { provider }" }, 400);
      }
      const { provider: prov, model: mod, inputPerMtok, outputPerMtok } = parsed.data;
      const [row] = await db
        .insert(schema.modelPriceOverrides)
        .values({
          appId: app.id,
          provider: prov,
          model: mod,
          inputPerMtok: String(inputPerMtok),
          outputPerMtok: String(outputPerMtok),
        })
        .onConflictDoUpdate({
          target: [
            schema.modelPriceOverrides.appId,
            schema.modelPriceOverrides.provider,
            schema.modelPriceOverrides.model,
          ],
          set: { inputPerMtok: String(inputPerMtok), outputPerMtok: String(outputPerMtok) },
        })
        .returning();
      return c.json(shape(row!));
    })
    .delete("/", async (c) => {
      const db = getDb();
      const app = await appFor(db, c.req.header("authorization"));
      if (!app) return c.json({ error: "invalid ingest key" }, 401);
      // Body { provider?, model }, or ?provider=&model= for clients that
      // cannot send a DELETE body.
      const fromQuery = c.req.query("model")
        ? { provider: c.req.query("provider"), model: c.req.query("model") }
        : undefined;
      const parsed = deleteBody.safeParse(fromQuery ?? (await c.req.json().catch(() => undefined)));
      if (!parsed.success) return c.json({ error: "send { model } and, optionally, { provider }" }, 400);
      const deleted = await db
        .delete(schema.modelPriceOverrides)
        .where(
          and(
            eq(schema.modelPriceOverrides.appId, app.id),
            eq(schema.modelPriceOverrides.provider, parsed.data.provider),
            eq(schema.modelPriceOverrides.model, parsed.data.model),
          ),
        )
        .returning({ id: schema.modelPriceOverrides.id });
      return c.json({ ok: true, deleted: deleted.length > 0 });
    });
}
