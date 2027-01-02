import type { ModelPrice, PriceOverride, Rates } from "@fiscallm/shared";
import { schema } from "@fiscallm/shared";
import { asc, eq } from "drizzle-orm";
import type { AnyDb } from "./db";

const num = (v: string | null) => (v === null ? undefined : Number(v));

const CACHE_MS = 5 * 60_000;
let cached: { at: number; prices: ModelPrice[] } | undefined;

// The price table changes rarely; each function instance keeps it 5 minutes.
export async function loadPrices(db: AnyDb): Promise<ModelPrice[]> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.prices;
  const rows = await db.select().from(schema.modelPrices);
  const prices = rows.map((r): ModelPrice => {
    const long =
      r.longContextThreshold !== null && r.longInputPerMtok !== null && r.longOutputPerMtok !== null
        ? {
            threshold: r.longContextThreshold,
            input: Number(r.longInputPerMtok),
            output: Number(r.longOutputPerMtok),
            cached: num(r.longCachedPerMtok),
            cacheWrite: num(r.longCacheWritePerMtok),
          }
        : undefined;
    return {
      provider: r.provider,
      model: r.model,
      effectiveFrom: r.effectiveFrom,
      input: Number(r.inputPerMtok),
      output: Number(r.outputPerMtok),
      cached: num(r.cachedPerMtok),
      cacheWrite: num(r.cacheWritePerMtok),
      long,
      units: r.unitPrices ?? undefined,
    };
  });
  cached = { at: Date.now(), prices };
  return prices;
}

export function clearPriceCache() {
  cached = undefined;
}

export async function loadOverrides(db: AnyDb, appId: string): Promise<PriceOverride[]> {
  // Sequential on purpose: Supabase's transaction pooler cannot pipeline.
  const custom = await db
    .select()
    .from(schema.modelPriceOverrides)
    .where(eq(schema.modelPriceOverrides.appId, appId))
    // Deterministic any-provider fallback when several providers price one model.
    .orderBy(asc(schema.modelPriceOverrides.provider), asc(schema.modelPriceOverrides.model));
  const rows = await db
    .select()
    .from(schema.appPriceOverrides)
    .where(eq(schema.appPriceOverrides.appId, appId));
  // Custom model prices (POST /v1/model-prices) win over the price table and
  // negotiated overrides (priority 1, no effective date). Each row is loaded
  // twice: under its own provider, and as "*" so a model priced under one
  // provider still prices events sent with another (or none).
  const customOverrides = custom.flatMap((r): PriceOverride[] => {
    const base = {
      model: r.model.trim().toLowerCase(),
      effectiveFrom: "1970-01-01",
      rates: { input: Number(r.inputPerMtok), output: Number(r.outputPerMtok) },
      priority: 1,
    };
    return [{ ...base, provider: r.provider.trim().toLowerCase() }, { ...base, provider: "*" }];
  });
  const negotiated = rows.map((r) => {
    const rates: Rates | undefined =
      r.inputPerMtok !== null && r.outputPerMtok !== null
        ? {
            input: Number(r.inputPerMtok),
            output: Number(r.outputPerMtok),
            cached: num(r.cachedPerMtok),
            cacheWrite: num(r.cacheWritePerMtok),
          }
        : undefined;
    return {
      provider: r.provider,
      model: r.model,
      effectiveFrom: r.effectiveFrom,
      discountPct: num(r.discountPct),
      rates,
    };
  });
  return [...customOverrides, ...negotiated];
}
