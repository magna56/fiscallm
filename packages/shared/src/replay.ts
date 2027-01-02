// Dry-run replay: what a set of plan limits would have done to past usage.
// Pure, no database: the dashboard feeds it daily_user_cost rows, the public
// demo feeds it sample data in the browser.
//
// Usage is stored per user per UTC day, so within a day it is treated as
// evenly spread: a limit reached halfway through a day keeps half of that
// day's calls and cost. A user's plan is the one they are on now.

export type ReplayPlanState = "free" | "trial" | "paid";
export type ReplayPeriod = "day" | "month" | "total";

export interface ReplayRule {
  /** "free", "trial", "paid" or a product ID, as on the Limits page. */
  plan: string;
  period: ReplayPeriod;
  maxRequests: number | null;
  maxCostUsd: number | null;
  maxTokens?: number | null;
}

export interface ReplayUser {
  userId: string;
  state: ReplayPlanState;
  productId: string | null;
  /** Net revenue in the window, after store or payment fees, refunds included. */
  netRevenueUsd: number;
}

export interface ReplayDay {
  userId: string;
  /** YYYY-MM-DD, UTC. */
  day: string;
  costUsd: number;
  requests: number;
  tokens?: number;
}

export interface ReplayUserResult {
  userId: string;
  plan: ReplayPlanState;
  limitsFrom: string | null;
  costUsd: number;
  savedUsd: number;
  blockedRequests: number;
  revenueUsd: number;
  /** First day a limit was reached, or null. */
  firstLimitDay: string | null;
}

export interface ReplayPlanResult {
  plan: ReplayPlanState;
  users: number;
  usersLimited: number;
  costUsd: number;
  savedUsd: number;
  revenueUsd: number;
  marginBeforeUsd: number;
  marginAfterUsd: number;
  /** Paying users whose AI cost was above their revenue, before and after. */
  losingBefore: number;
  losingAfter: number;
}

export interface ReplayResult {
  plans: ReplayPlanResult[];
  total: Omit<ReplayPlanResult, "plan">;
  /** Users a limit stopped, most money saved first. */
  limited: ReplayUserResult[];
}

/** Same order as checkPlanAllowance: trial limits, then the product's, then "paid". */
export function replayCandidates(state: ReplayPlanState, productId: string | null): string[] {
  if (state === "free") return ["free"];
  return [...(state === "trial" ? ["trial"] : []), ...(productId ? [productId] : []), "paid"];
}

const periodKey = (period: ReplayPeriod, day: string) => (period === "day" ? day : period === "month" ? day.slice(0, 7) : "all");

export function replayLimits(users: ReplayUser[], days: ReplayDay[], rules: ReplayRule[]): ReplayResult {
  const byUser = new Map<string, ReplayDay[]>();
  for (const d of days) {
    const list = byUser.get(d.userId);
    if (list) list.push(d);
    else byUser.set(d.userId, [d]);
  }
  const known = new Map(users.map((u) => [u.userId, u]));
  // Usage from IDs with no subscriber record counts as free users.
  for (const id of byUser.keys()) if (!known.has(id)) known.set(id, { userId: id, state: "free", productId: null, netRevenueUsd: 0 });

  const results: ReplayUserResult[] = [];
  for (const u of known.values()) {
    const limitsFrom = replayCandidates(u.state, u.productId).find((p) => rules.some((r) => r.plan === p)) ?? null;
    const applied = rules.filter((r) => r.plan === limitsFrom);
    const used = applied.map(() => ({ key: "", n: 0, usd: 0, tok: 0 }));
    const history = (byUser.get(u.userId) ?? []).slice().sort((a, b) => a.day.localeCompare(b.day));
    let cost = 0;
    let saved = 0;
    let blocked = 0;
    let firstLimitDay: string | null = null;
    for (const d of history) {
      cost += d.costUsd;
      let keep = 1;
      applied.forEach((r, i) => {
        const k = periodKey(r.period, d.day);
        if (used[i]!.key !== k) used[i] = { key: k, n: 0, usd: 0, tok: 0 };
        if (r.maxRequests !== null && d.requests > 0) keep = Math.min(keep, Math.max(0, r.maxRequests - used[i]!.n) / d.requests);
        if (r.maxCostUsd !== null && d.costUsd > 0) keep = Math.min(keep, Math.max(0, r.maxCostUsd - used[i]!.usd) / d.costUsd);
        if (r.maxTokens != null && (d.tokens ?? 0) > 0) keep = Math.min(keep, Math.max(0, r.maxTokens - used[i]!.tok) / (d.tokens ?? 0));
      });
      keep = Math.max(0, Math.min(1, keep));
      used.forEach((c) => {
        c.n += d.requests * keep;
        c.usd += d.costUsd * keep;
        c.tok += (d.tokens ?? 0) * keep;
      });
      if (keep < 1) {
        saved += d.costUsd * (1 - keep);
        blocked += d.requests * (1 - keep);
        firstLimitDay ??= d.day;
      }
    }
    results.push({ userId: u.userId, plan: u.state, limitsFrom, costUsd: cost, savedUsd: saved, blockedRequests: Math.round(blocked), revenueUsd: u.netRevenueUsd, firstLimitDay });
  }

  const empty = () => ({ users: 0, usersLimited: 0, costUsd: 0, savedUsd: 0, revenueUsd: 0, marginBeforeUsd: 0, marginAfterUsd: 0, losingBefore: 0, losingAfter: 0 });
  const total = empty();
  const per = new Map<ReplayPlanState, ReturnType<typeof empty>>();
  for (const r of results) {
    const p = per.get(r.plan) ?? empty();
    per.set(r.plan, p);
    for (const t of [p, total]) {
      t.users += 1;
      if (r.savedUsd > 0) t.usersLimited += 1;
      t.costUsd += r.costUsd;
      t.savedUsd += r.savedUsd;
      t.revenueUsd += r.revenueUsd;
      t.marginBeforeUsd += r.revenueUsd - r.costUsd;
      t.marginAfterUsd += r.revenueUsd - (r.costUsd - r.savedUsd);
      if (r.plan === "paid" && r.costUsd > r.revenueUsd) t.losingBefore += 1;
      if (r.plan === "paid" && r.costUsd - r.savedUsd > r.revenueUsd) t.losingAfter += 1;
    }
  }
  const order: ReplayPlanState[] = ["free", "trial", "paid"];
  return {
    plans: order.filter((p) => per.has(p)).map((plan) => ({ plan, ...per.get(plan)! })),
    total,
    limited: results.filter((r) => r.savedUsd > 0).sort((a, b) => b.savedUsd - a.savedUsd),
  };
}
