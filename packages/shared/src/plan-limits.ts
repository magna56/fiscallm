// Limits by plan: how much AI a free, trial or paying user may use in a day,
// a month or in total, and how much of it is left. The plan comes from a
// manual assignment (POST /v1/users/plan) when one is unexpired, else the
// subscriber record (RevenueCat or Stripe), unless the caller names one.

import { eq, sql } from "drizzle-orm";
import { type Allowance, checkAllowance } from "./alerts";
import { type CreditStatus, creditStatus } from "./credits";
import { monthStart, nextMonthStart } from "./limits";
import type { MetricsDb } from "./metrics";
import * as schema from "./schema";

export type PlanLimitRule = typeof schema.planLimits.$inferSelect;

/** Plan names with a meaning of their own; any other name is a product ID. */
export const PLAN_STATES = ["free", "trial", "paid"] as const;
export type PlanState = (typeof PLAN_STATES)[number];

export const PERIOD_LABELS: Record<schema.PlanPeriod, string> = {
  day: "a day",
  month: "a month",
  total: "in total",
};

export interface LimitStatus {
  period: schema.PlanPeriod;
  unit: "requests" | "usd" | "tokens";
  limit: number;
  used: number;
  /** Never below 0. */
  remaining: number;
  /** When the count starts again (UTC), or null for a total that never resets. */
  resetsAt: string | null;
}

export interface PlanAllowance extends Allowance {
  /** The caller's plan, else an unexpired manual plan, else "free"/"trial"/"paid" from the subscriber record. */
  plan: string;
  /** The user's product in RevenueCat or Stripe, if they have one. */
  productId: string | null;
  /** The plan whose limits were applied; null when none match this user. */
  limitsFrom: string | null;
  /** One entry per limit that applies, with what is left of it. */
  limits: LimitStatus[];
  /** Buyable-credit balance; null when credits are not configured for the app. */
  credits: CreditStatus | null;
}

type Row = Record<string, unknown>;
async function rows<T = Row>(db: MetricsDb, q: ReturnType<typeof sql>): Promise<T[]> {
  const res = (await db.execute(q)) as unknown;
  return (Array.isArray(res) ? res : (res as { rows: T[] }).rows) as T[];
}

// A renewal can be reported a little after the old period ends; a paying user
// must not drop to the free limits in between.
const RENEWAL_GRACE_MS = 24 * 60 * 60 * 1000;

/** The plan a subscriber record stands for; no record means a free user. */
export function planState(sub: { state: string; expiresAt: Date | null } | undefined, now = new Date()): PlanState {
  if (!sub || sub.state === "expired") return "free";
  if (sub.expiresAt && sub.expiresAt.getTime() + RENEWAL_GRACE_MS < now.getTime()) return "free";
  return sub.state === "trial" ? "trial" : "paid";
}

/**
 * Which plan's limits apply, most specific first: a trial user gets the
 * "trial" limits, else their product's, else "paid".
 */
export function planCandidates(state: PlanState, productId: string | null): string[] {
  if (state === "free") return ["free"];
  return [...(state === "trial" ? ["trial"] : []), ...(productId ? [productId] : []), "paid"];
}

const round = (n: number) => Math.round(n * 1e8) / 1e8;
const usd = (n: number) => `$${n.toFixed(n !== 0 && Math.abs(n) < 1 ? 4 : 2)}`;
const WHEN: Record<schema.PlanPeriod, string> = { day: "today", month: "this month", total: "in total" };

function describe(plan: string, l: LimitStatus): string {
  const amount =
    l.unit === "usd"
      ? `${usd(l.used)} of ${usd(l.limit)}`
      : `${l.used.toLocaleString("en-US")} of ${l.limit.toLocaleString("en-US")} ${l.unit === "tokens" ? "tokens" : "AI calls"}`;
  return `${plan} plan limit reached (${amount} ${WHEN[l.period]})`;
}

interface Who {
  canonical: string;
  state: string | null;
  product_id: string | null;
  expires_at: string | Date | null;
  aliases: string[] | null;
  manual_plan: string | null;
  manual_expires_at: string | Date | null;
}

/**
 * The user behind an id: canonical id + aliases, their subscriber record,
 * and their manual plan. The manual plan is looked up under the canonical
 * id, the id as sent, and every alias (canonical first), so a plan set
 * before an alias merge still applies.
 */
async function whoFor(db: MetricsDb, appId: string, userId: string, now: Date): Promise<Who | undefined> {
  const [who] = await rows<Who>(
    db,
    sql`WITH c AS (
          SELECT coalesce((SELECT canonical_user_id FROM user_aliases WHERE app_id = ${appId}::uuid AND alias = ${userId}), ${userId}) AS id
        )
        SELECT c.id AS canonical, s.state, s.product_id, s.expires_at,
               (SELECT array_agg(alias) FROM user_aliases WHERE app_id = ${appId}::uuid AND canonical_user_id = c.id) AS aliases,
               m.plan AS manual_plan, m.expires_at AS manual_expires_at
        FROM c
        LEFT JOIN subscribers s ON s.app_id = ${appId}::uuid AND s.user_id = c.id
        LEFT JOIN LATERAL (
          SELECT plan, expires_at FROM manual_plans
          WHERE app_id = ${appId}::uuid
            AND (user_id = c.id OR user_id = ${userId}
                 OR user_id IN (SELECT alias FROM user_aliases WHERE app_id = ${appId}::uuid AND canonical_user_id = c.id))
          ORDER BY (expires_at IS NULL OR expires_at > ${now.toISOString()}::timestamptz) DESC, (user_id = c.id) DESC, updated_at DESC
          LIMIT 1
        ) m ON true`,
  );
  return who;
}

/** The unexpired manual plan, or null. No renewal grace: expiry is expiry. */
export function manualPlan(who: Pick<Who, "manual_plan" | "manual_expires_at"> | undefined, now = new Date()): string | null {
  if (!who?.manual_plan) return null;
  if (who.manual_expires_at && new Date(who.manual_expires_at).getTime() <= now.getTime()) return null;
  return who.manual_plan;
}

/**
 * Plan candidates for a user, most specific first: an unexpired manual plan
 * ahead of the subscriber-derived candidates, so its limits win and the
 * subscriber's still apply when the manual plan has no limits of its own.
 */
function candidatesFor(who: Who | undefined, now: Date): { state: PlanState; productId: string | null; manual: string | null; candidates: string[] } {
  const state = planState(who?.state ? { state: who.state, expiresAt: who.expires_at ? new Date(who.expires_at) : null } : undefined, now);
  const productId = state === "free" ? null : (who?.product_id ?? null);
  const manual = manualPlan(who, now);
  const candidates = [...(manual ? [manual] : []), ...planCandidates(state, productId)].filter(
    (name, i, all) => all.indexOf(name) === i,
  );
  return { state, productId, manual, candidates };
}

/**
 * May this user make another AI call, and how much of their plan is left?
 * Refuses at a plan limit or at a budget marked "Block". `plan` overrides the
 * subscriber record, for apps that keep plans in their own database.
 */
export async function checkPlanAllowance(db: MetricsDb, appId: string, userId: string, plan?: string, now = new Date()): Promise<PlanAllowance> {
  // Sequential on purpose: Supabase's transaction pooler cannot pipeline.
  const rules = await db.select().from(schema.planLimits).where(eq(schema.planLimits.appId, appId));
  const who = await whoFor(db, appId, userId, now);
  // Usage is stored under the ID each event was sent with.
  const ids = [...new Set([userId, who?.canonical ?? userId, ...(who?.aliases ?? [])])];
  const { state, productId, manual, candidates: derived } = candidatesFor(who, now);

  // A caller-named plan still wins over the manual assignment.
  const candidates = plan ? [plan] : derived;
  const limitsFrom = candidates.find((name) => rules.some((r) => r.plan === name)) ?? null;
  const applied = rules.filter((r) => r.plan === limitsFrom);

  const budget = await checkAllowance(db, appId, ids, now);
  const status = await creditStatus(db, appId, who?.canonical ?? userId, ids);
  const out: PlanAllowance = {
    ...budget,
    plan: plan ?? manual ?? state,
    productId,
    limitsFrom,
    limits: [],
    credits: status.enabled ? status : null,
  };
  if (applied.length === 0) return out;

  const today = now.toISOString().slice(0, 10);
  const month = monthStart(now);
  const idList = sql.join(
    ids.map((u) => sql`${u}`),
    sql`, `,
  );
  // Only a "total" limit needs the user's whole history.
  const since = applied.some((r) => r.period === "total") ? sql`` : sql`AND day >= ${month}::date`;
  const [u] = await rows<Record<string, string | null>>(
    db,
    sql`SELECT sum(requests) FILTER (WHERE day = ${today}::date) AS day_n, sum(cost_usd) FILTER (WHERE day = ${today}::date) AS day_usd, sum(tokens) FILTER (WHERE day = ${today}::date) AS day_tok,
               sum(requests) FILTER (WHERE day >= ${month}::date) AS month_n, sum(cost_usd) FILTER (WHERE day >= ${month}::date) AS month_usd, sum(tokens) FILTER (WHERE day >= ${month}::date) AS month_tok,
               sum(requests) AS total_n, sum(cost_usd) AS total_usd, sum(tokens) AS total_tok
        FROM daily_user_cost WHERE app_id = ${appId}::uuid AND user_id IN (${idList}) ${since}`,
  );
  const resetsAt: Record<schema.PlanPeriod, string | null> = {
    day: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString(),
    month: `${nextMonthStart(now)}T00:00:00.000Z`,
    total: null,
  };
  for (const period of schema.PLAN_PERIODS) {
    const rule = applied.find((r) => r.period === period);
    if (!rule) continue;
    const add = (unit: LimitStatus["unit"], limit: number, used: number) =>
      out.limits.push({ period, unit, limit, used, remaining: Math.max(0, round(limit - used)), resetsAt: resetsAt[period] });
    if (rule.maxRequests !== null) add("requests", rule.maxRequests, Number(u?.[`${period}_n`] ?? 0));
    if (rule.maxCostUsd !== null) add("usd", Number(rule.maxCostUsd), round(Number(u?.[`${period}_usd`] ?? 0)));
    if (rule.maxTokens !== null) add("tokens", rule.maxTokens, Number(u?.[`${period}_tok`] ?? 0));
  }
  const reached = out.limits.filter((l) => l.remaining <= 0);
  // A budget marked "Block" already refused; keep its reason. Credits never
  // override a Block budget, a request limit, or a USD limit.
  if (!out.allow || reached.length === 0) return out;
  const hard = reached.find((l) => l.unit !== "tokens");
  if (hard) return { ...out, allow: false, reason: describe(limitsFrom ?? out.plan, hard) };
  // Only a token cap is reached: bought credits cover the overflow.
  const tokenCap = reached[0]!;
  if (out.credits && out.credits.overflow && out.credits.balance > 0) {
    return { ...out, allow: true, credits: { ...out.credits, coveringOverflow: true } };
  }
  const base = describe(limitsFrom ?? out.plan, tokenCap);
  return {
    ...out,
    allow: false,
    reason: out.credits ? `${base} — out of credits (${out.credits.balance} left), buy credits to continue` : base,
  };
}

export interface LimitHit {
  userId: string;
  plan: PlanState;
  productId: string | null;
  /** The plan whose limit was reached. */
  limitsFrom: string;
  period: schema.PlanPeriod;
  unit: LimitStatus["unit"];
  used: number;
  limit: number;
}

/**
 * Users who are at a limit of their plan right now, heaviest first. On a free
 * plan these are the people most likely to upgrade.
 */
export async function usersAtLimit(db: MetricsDb, appId: string, now = new Date(), max = 200): Promise<LimitHit[]> {
  const rules = await db.select().from(schema.planLimits).where(eq(schema.planLimits.appId, appId));
  const from: Record<schema.PlanPeriod, string | null> = { day: now.toISOString().slice(0, 10), month: monthStart(now), total: null };
  const hits: LimitHit[] = [];
  for (const period of schema.PLAN_PERIODS) {
    const inPeriod = rules.filter((r) => r.period === period);
    if (inPeriod.length === 0) continue;
    // Nobody below the lowest limit of this period can have reached one.
    const lowest = (pick: (r: PlanLimitRule) => number | null) => {
      const ns = inPeriod.map(pick).filter((n): n is number => n !== null);
      return ns.length ? Math.min(...ns) : null;
    };
    const minCalls = lowest((r) => r.maxRequests);
    const minUsd = lowest((r) => (r.maxCostUsd === null ? null : Number(r.maxCostUsd)));
    const minTok = lowest((r) => r.maxTokens);
    const having = sql.join(
      [
        ...(minCalls === null ? [] : [sql`sum(d.requests) >= ${minCalls}`]),
        ...(minUsd === null ? [] : [sql`sum(d.cost_usd) >= ${minUsd}`]),
        ...(minTok === null ? [] : [sql`sum(d.tokens) >= ${minTok}`]),
      ],
      sql` OR `,
    );
    const since = from[period] === null ? sql`` : sql`AND d.day >= ${from[period]}::date`;
    const found = await rows<{ user_id: string; n: string; usd: string; tok: string; state: string | null; product_id: string | null; expires_at: string | Date | null }>(
      db,
      sql`SELECT coalesce(a.canonical_user_id, d.user_id) AS user_id, sum(d.requests) AS n, sum(d.cost_usd) AS usd, sum(d.tokens) AS tok,
                 s.state, s.product_id, s.expires_at
          FROM daily_user_cost d
          LEFT JOIN user_aliases a ON a.app_id = d.app_id AND a.alias = d.user_id
          LEFT JOIN subscribers s ON s.app_id = d.app_id AND s.user_id = coalesce(a.canonical_user_id, d.user_id)
          WHERE d.app_id = ${appId}::uuid ${since}
          GROUP BY 1, s.state, s.product_id, s.expires_at
          HAVING ${having}
          ORDER BY sum(d.requests) DESC, 1
          LIMIT ${max}`,
    );
    for (const u of found) {
      const plan = planState(u.state ? { state: u.state, expiresAt: u.expires_at ? new Date(u.expires_at) : null } : undefined, now);
      const productId = plan === "free" ? null : u.product_id;
      const limitsFrom = planCandidates(plan, productId).find((name) => rules.some((r) => r.plan === name));
      const rule = inPeriod.find((r) => r.plan === limitsFrom);
      if (!rule || !limitsFrom) continue;
      const base = { userId: u.user_id, plan, productId, limitsFrom, period };
      const calls = Number(u.n);
      const cost = round(Number(u.usd));
      if (rule.maxRequests !== null && calls >= rule.maxRequests) hits.push({ ...base, unit: "requests", used: calls, limit: rule.maxRequests });
      else if (rule.maxCostUsd !== null && cost >= Number(rule.maxCostUsd)) hits.push({ ...base, unit: "usd", used: cost, limit: Number(rule.maxCostUsd) });
      else if (rule.maxTokens !== null && Number(u.tok) >= rule.maxTokens) hits.push({ ...base, unit: "tokens", used: Number(u.tok), limit: rule.maxTokens });
    }
  }
  return hits;
}

export interface TokenCap {
  period: schema.PlanPeriod;
  cap: number;
  /** Tokens used in the current period, from the daily rollup. */
  used: number;
}

/**
 * The token caps that apply to this user right now, with current usage.
 * Ingest uses it to debit credits for overflow tokens only: a batch that
 * takes usage from below the cap to above it debits just the part above.
 */
export async function tokenCapsFor(db: MetricsDb, appId: string, userId: string, now = new Date()): Promise<TokenCap[]> {
  const rules = await db.select().from(schema.planLimits).where(eq(schema.planLimits.appId, appId));
  if (!rules.some((r) => r.maxTokens !== null)) return [];
  const who = await whoFor(db, appId, userId, now);
  const ids = [...new Set([userId, who?.canonical ?? userId, ...(who?.aliases ?? [])])];
  // Same candidates as checkPlanAllowance (manual plan first), so credits
  // debit overflow past the cap check() actually enforces.
  const { candidates } = candidatesFor(who, now);
  const limitsFrom = candidates.find((name) => rules.some((r) => r.plan === name)) ?? null;
  const applied = rules.filter((r) => r.plan === limitsFrom && r.maxTokens !== null);
  if (applied.length === 0) return [];
  const today = now.toISOString().slice(0, 10);
  const month = monthStart(now);
  const idList = sql.join(ids.map((u) => sql`${u}`), sql`, `);
  const since = applied.some((r) => r.period === "total") ? sql`` : sql`AND day >= ${month}::date`;
  const [u] = await rows<Record<string, string | null>>(
    db,
    sql`SELECT sum(tokens) FILTER (WHERE day = ${today}::date) AS day_tok,
               sum(tokens) FILTER (WHERE day >= ${month}::date) AS month_tok,
               sum(tokens) AS total_tok
        FROM daily_user_cost WHERE app_id = ${appId}::uuid AND user_id IN (${idList}) ${since}`,
  );
  return applied.map((r) => ({ period: r.period, cap: r.maxTokens!, used: Number(u?.[`${r.period}_tok`] ?? 0) }));
}

/**
 * Overflow tokens in a batch: for each cap, the part of the batch that sits
 * above the cap given usage after the batch; the tightest cap wins. Zero
 * when no cap applies or the batch stays inside every cap.
 */
export function overflowTokens(caps: TokenCap[], batchTokens: number): number {
  let overflow = 0;
  for (const c of caps) overflow = Math.max(overflow, Math.min(batchTokens, Math.max(0, c.used - c.cap)));
  return overflow;
}
