// Buyable credits, denominated in tokens. A user who reaches their token
// plan limit (e.g. 1,000,000 tokens a day) can buy credits and keep going:
// check() allows them while their balance is above zero, and ingest debits
// only the overflow tokens past the cap (never tokens inside the cap, and
// nothing at all when no token cap applies). 1 credit = 1,000 tokens by
// default, per app. Apps with no credit_settings row see no change.
//
// The ledger is append-only and idempotent on (app, reason, source, bucket);
// credit_balances is its materialised sum, updated in the same transaction.

import { and, eq, inArray, sql } from "drizzle-orm";
import type { MetricsDb } from "./metrics";
import * as schema from "./schema";

export type CreditBucket = schema.CreditBucket;
export type CreditReason = "topup" | "promo" | "usage" | "refund" | "adjustment";

/** Spend order: free promo credits burn before purchased ones. */
export const BUCKET_ORDER: CreditBucket[] = ["promo", "purchased"];

export interface CreditStatus {
  enabled: boolean;
  /** Total spendable now, all buckets. May be negative after a refund. */
  balance: number;
  buckets: Record<CreditBucket, number>;
  /** Tokens one credit buys in this app. */
  tokensPerCredit: number;
  /** True when credits are what keeps this user allowed past a token cap. */
  coveringOverflow: boolean;
  /** Whether credits may cover overflow in this app. */
  overflow: boolean;
}

export const DEFAULT_TOKENS_PER_CREDIT = 1000;
/** The preset the dashboard and docs lead with. */
export const DEFAULT_DAILY_TOKEN_CAP = 1_000_000;

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

export async function creditSettings(db: MetricsDb, appId: string) {
  const [row] = await db.select().from(schema.creditSettings).where(eq(schema.creditSettings.appId, appId)).limit(1);
  return row ?? null;
}

/** The canonical user id for an alias (itself when unknown). */
export async function canonicalUser(db: MetricsDb, appId: string, userId: string): Promise<string> {
  const [row] = await db
    .select({ c: schema.userAliases.canonicalUserId })
    .from(schema.userAliases)
    .where(and(eq(schema.userAliases.appId, appId), eq(schema.userAliases.alias, userId)))
    .limit(1);
  return row?.c ?? userId;
}

/**
 * Balance for a user (aliases summed, so a merge never strands credits).
 * `ids` may be passed when the caller already resolved them.
 */
export async function creditStatus(db: MetricsDb, appId: string, userId: string, ids?: string[]): Promise<CreditStatus> {
  const settings = await creditSettings(db, appId);
  const buckets: Record<CreditBucket, number> = { promo: 0, purchased: 0 };
  if (!settings) {
    return { enabled: false, balance: 0, buckets, tokensPerCredit: DEFAULT_TOKENS_PER_CREDIT, coveringOverflow: false, overflow: false };
  }
  const who = ids ?? [...new Set([userId, await canonicalUser(db, appId, userId)])];
  const rows = await db
    .select({ bucket: schema.creditBalances.bucket, balance: sql<string>`sum(${schema.creditBalances.balance})` })
    .from(schema.creditBalances)
    .where(and(eq(schema.creditBalances.appId, appId), inArray(schema.creditBalances.userId, who)))
    .groupBy(schema.creditBalances.bucket);
  for (const r of rows) buckets[r.bucket] = round4(Number(r.balance ?? 0));
  return {
    enabled: true,
    balance: round4(buckets.promo + buckets.purchased),
    buckets,
    tokensPerCredit: settings.tokensPerCredit,
    coveringOverflow: false,
    overflow: settings.overflow,
  };
}

interface LedgerWrite {
  appId: string;
  userId: string; // canonical
  bucket: CreditBucket;
  delta: number;
  reason: CreditReason;
  sourceId: string;
}

/**
 * One ledger entry + balance update. Returns false when the source id was
 * already recorded (webhook/ingest retry), so callers can skip side effects.
 * Must run inside the caller's transaction when atomicity matters.
 */
export async function writeLedger(db: MetricsDb, w: LedgerWrite): Promise<boolean> {
  const delta = round4(w.delta);
  if (delta === 0) return false;
  const inserted = await db
    .insert(schema.creditLedger)
    .values({ appId: w.appId, userId: w.userId, bucket: w.bucket, delta: String(delta), reason: w.reason, sourceId: w.sourceId })
    .onConflictDoNothing()
    .returning({ id: schema.creditLedger.id });
  if (inserted.length === 0) return false;
  await db
    .insert(schema.creditBalances)
    .values({ appId: w.appId, userId: w.userId, bucket: w.bucket, balance: String(delta) })
    .onConflictDoUpdate({
      target: [schema.creditBalances.appId, schema.creditBalances.userId, schema.creditBalances.bucket],
      set: { balance: sql`${schema.creditBalances.balance} + ${String(delta)}::numeric`, updatedAt: sql`now()` },
    });
  return true;
}

/** Grant credits (top-up, promo, adjustment). Idempotent on sourceId. */
export async function grantCredits(
  db: MetricsDb,
  appId: string,
  userId: string,
  credits: number,
  opts: { bucket?: CreditBucket; reason?: CreditReason; sourceId: string },
): Promise<boolean> {
  const canonical = await canonicalUser(db, appId, userId);
  return writeLedger(db, {
    appId,
    userId: canonical,
    bucket: opts.bucket ?? "purchased",
    delta: Math.abs(credits),
    reason: opts.reason ?? "topup",
    sourceId: opts.sourceId,
  });
}

/**
 * If this product is a mapped top-up, grant its credits. Used by the
 * RevenueCat / Stripe / revenue-API paths on one-time purchases. Returns
 * the credits granted (0 = not a top-up, or already granted).
 */
export async function grantTopUp(
  db: MetricsDb,
  appId: string,
  userId: string,
  productId: string | null,
  sourceId: string,
): Promise<number> {
  if (!productId) return 0;
  if (!(await creditSettings(db, appId))) return 0;
  const [product] = await db
    .select()
    .from(schema.creditProducts)
    .where(and(eq(schema.creditProducts.appId, appId), eq(schema.creditProducts.productId, productId)))
    .limit(1);
  if (!product) return 0;
  const credits = Number(product.credits);
  const granted = await grantCredits(db, appId, userId, credits, { bucket: "purchased", reason: "topup", sourceId });
  return granted ? credits : 0;
}

/**
 * Reverse a top-up grant on refund. Looks up what the original purchase
 * granted (by product mapping at refund time); may drive the balance
 * negative. Idempotent on the refund's source id.
 */
export async function refundTopUp(
  db: MetricsDb,
  appId: string,
  userId: string,
  productId: string | null,
  sourceId: string,
): Promise<number> {
  if (!productId) return 0;
  if (!(await creditSettings(db, appId))) return 0;
  const [product] = await db
    .select()
    .from(schema.creditProducts)
    .where(and(eq(schema.creditProducts.appId, appId), eq(schema.creditProducts.productId, productId)))
    .limit(1);
  if (!product) return 0;
  const canonical = await canonicalUser(db, appId, userId);
  const credits = Number(product.credits);
  const done = await writeLedger(db, {
    appId,
    userId: canonical,
    bucket: "purchased",
    delta: -credits,
    reason: "refund",
    sourceId,
  });
  return done ? credits : 0;
}

/**
 * Debit credits for overflow tokens, promo bucket first. `credits` is the
 * amount to debit (overflowTokens / tokensPerCredit, fractional). The last
 * bucket touched may go negative by the in-flight overshoot; check() then
 * refuses until the user tops up. Idempotent on sourceId per bucket.
 */
export async function debitCredits(
  db: MetricsDb,
  appId: string,
  userId: string,
  credits: number,
  sourceId: string,
): Promise<number> {
  if (credits <= 0) return 0;
  // A retry of the same batch must not debit again, even though balances
  // (and therefore the bucket split) have moved since the first attempt.
  const [seen] = await db
    .select({ id: schema.creditLedger.id })
    .from(schema.creditLedger)
    .where(and(eq(schema.creditLedger.appId, appId), eq(schema.creditLedger.reason, "usage"), eq(schema.creditLedger.sourceId, sourceId)))
    .limit(1);
  if (seen) return 0;
  const canonical = await canonicalUser(db, appId, userId);
  const status = await creditStatus(db, appId, canonical, [canonical]);
  let left = round4(credits);
  let debited = 0;
  for (const bucket of BUCKET_ORDER) {
    if (left <= 0) break;
    const available = Math.max(0, status.buckets[bucket]);
    // Spend this bucket down to zero, except the final bucket absorbs any
    // remainder so the debit always lands in full.
    const take = bucket === BUCKET_ORDER[BUCKET_ORDER.length - 1] ? left : Math.min(left, available);
    if (take <= 0) continue;
    const done = await writeLedger(db, { appId, userId: canonical, bucket, delta: -take, reason: "usage", sourceId });
    if (done) {
      debited = round4(debited + take);
      left = round4(left - take);
    }
  }
  return debited;
}
