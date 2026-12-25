import { describe, expect, it } from "vitest";
import { planCandidates } from "./plan-limits";
import { replayCandidates, replayLimits, type ReplayDay, type ReplayRule, type ReplayUser } from "./replay";

const day = (userId: string, d: string, requests: number, costUsd: number): ReplayDay => ({ userId, day: d, requests, costUsd });

describe("replayLimits", () => {
  it("cuts the part of a day above a daily call limit", () => {
    const rules: ReplayRule[] = [{ plan: "free", period: "day", maxRequests: 10, maxCostUsd: null }];
    const r = replayLimits([], [day("a", "2026-12-01", 40, 4), day("a", "2026-12-02", 5, 0.5)], rules);
    // Day 1 keeps 10 of 40 calls: 3/4 of $4 saved. Day 2 is under the limit.
    expect(r.total.savedUsd).toBeCloseTo(3);
    expect(r.limited[0]).toMatchObject({ userId: "a", plan: "free", blockedRequests: 30, firstLimitDay: "2026-12-01" });
  });

  it("carries a monthly limit across days and resets it next month", () => {
    const users: ReplayUser[] = [{ userId: "p", state: "paid", productId: "pro_monthly", netRevenueUsd: 8.49 }];
    const rules: ReplayRule[] = [{ plan: "paid", period: "month", maxRequests: 100, maxCostUsd: null }];
    const r = replayLimits(users, [day("p", "2026-11-30", 80, 8), day("p", "2026-12-01", 80, 8), day("p", "2026-11-29", 40, 4)], rules);
    // November: 120 calls, 20 over ($2). December starts fresh.
    expect(r.total.savedUsd).toBeCloseTo(2);
    expect(r.plans[0]).toMatchObject({ plan: "paid", users: 1, usersLimited: 1, losingBefore: 1, losingAfter: 1 });
  });

  it("stops at the first of a call or a dollar limit", () => {
    const rules: ReplayRule[] = [{ plan: "free", period: "day", maxRequests: 100, maxCostUsd: 1 }];
    const r = replayLimits([], [day("a", "2026-12-01", 50, 5)], rules);
    expect(r.total.savedUsd).toBeCloseTo(4);
  });

  it("uses the most specific plan with rules, like checkPlanAllowance", () => {
    const users: ReplayUser[] = [{ userId: "t", state: "trial", productId: "pro", netRevenueUsd: 0 }];
    const rules: ReplayRule[] = [
      { plan: "paid", period: "day", maxRequests: 1000, maxCostUsd: null },
      { plan: "pro", period: "day", maxRequests: 5, maxCostUsd: null },
    ];
    const r = replayLimits(users, [day("t", "2026-12-01", 10, 1)], rules);
    expect(r.limited[0]?.limitsFrom).toBe("pro");
    expect(r.total.savedUsd).toBeCloseTo(0.5);
  });

  it("counts users with no subscriber record as free, and no rules as no savings", () => {
    const r = replayLimits([], [day("x", "2026-12-01", 10, 1)], []);
    expect(r.plans).toEqual([expect.objectContaining({ plan: "free", users: 1, savedUsd: 0, marginBeforeUsd: -1 })]);
  });

  it("orders candidates exactly like the live check", () => {
    for (const [s, p] of [["free", null], ["trial", "pro"], ["paid", "pro"], ["paid", null], ["trial", null]] as const) {
      expect(replayCandidates(s, p)).toEqual(planCandidates(s, p));
    }
  });
});
