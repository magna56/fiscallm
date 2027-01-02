import { schema } from "@fiscallm/shared";
import { lastDays, replayInputs } from "@fiscallm/shared/metrics";
import { PERIOD_LABELS, PLAN_STATES, planState } from "@fiscallm/shared/plan-limits";
import { type ReplayRule, type ReplayUserResult, replayLimits } from "@fiscallm/shared/replay";
import { PLAN_PERIODS } from "@fiscallm/shared/schema";
import { Table } from "@/components/table";
import { Button, Card, Input, usd } from "@/components/ui";
import { metricsDb } from "@/lib/db";

type Rule = typeof schema.planLimits.$inferSelect;
type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const pos = (v: string) => (v.trim() !== "" && Number(v) >= 0 && Number.isFinite(Number(v)) ? Number(v) : null);

/** A limit typed into the "try" form, applied on top of the saved ones without saving it. */
function tryRule(p: Params): ReplayRule | null {
  const plan = one(p.try_plan).trim().slice(0, 100);
  const period = one(p.try_period) as ReplayRule["period"];
  const maxRequests = pos(one(p.try_calls));
  const maxCostUsd = pos(one(p.try_usd));
  const maxTokens = pos(one(p.try_tokens));
  if (!plan || !PLAN_PERIODS.includes(period) || (maxRequests === null && maxCostUsd === null && maxTokens === null)) return null;
  return {
    plan,
    period,
    maxRequests: maxRequests === null ? null : Math.floor(maxRequests),
    maxCostUsd,
    maxTokens: maxTokens === null ? null : Math.floor(maxTokens),
  };
}

/** "What would these limits have saved?": replays past daily usage against the limits. */
export async function DryRun({ appId, rules, params }: { appId: string; rules: Rule[]; params: Params }) {
  const days = one(params.days) === "90" ? 90 : 30;
  const extra = tryRule(params);
  const saved: ReplayRule[] = rules.map((r) => ({ plan: r.plan, period: r.period, maxRequests: r.maxRequests, maxCostUsd: r.maxCostUsd === null ? null : Number(r.maxCostUsd), maxTokens: r.maxTokens }));
  const applied = extra ? [...saved.filter((r) => !(r.plan === extra.plan && r.period === extra.period)), extra] : saved;

  const input = await replayInputs(metricsDb(), appId, lastDays(days));
  const now = new Date();
  const users = input.users.map((u) => ({
    userId: u.userId,
    state: planState(u.state ? { state: u.state, expiresAt: u.expiresAt } : undefined, now),
    productId: u.productId,
    netRevenueUsd: u.netRevenueUsd,
  }));
  const r = replayLimits(users, input.days, applied);
  const t = r.total;

  return (
    <Card title={`Dry run: what these limits would have saved in the last ${days} days`}>
      <div className="flex flex-col gap-4 text-sm">
        <form className="flex flex-col gap-2 rounded border border-dashed border-foreground/15 p-3">
          <p className="text-foreground/70">Try a limit without saving it. It replaces a saved limit for the same plan and period in this dry run only.</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_120px_110px_110px_130px_100px_auto]">
            <Input name="try_plan" list="plan-names" placeholder="Plan" defaultValue={extra?.plan ?? "free"} />
            <select name="try_period" className="rounded-xl border border-black/10 bg-white px-2 py-1.5 text-sm" defaultValue={extra?.period ?? "day"}>
              {PLAN_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABELS[p]}
                </option>
              ))}
            </select>
            <Input name="try_calls" inputMode="numeric" placeholder="AI calls" defaultValue={extra?.maxRequests ?? ""} />
            <Input name="try_usd" inputMode="decimal" placeholder="or USD" defaultValue={extra?.maxCostUsd ?? ""} />
            <Input name="try_tokens" inputMode="numeric" placeholder="or tokens" defaultValue={extra?.maxTokens ?? ""} />
            <select name="days" className="rounded-xl border border-black/10 bg-white px-2 py-1.5 text-sm" defaultValue={String(days)}>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </select>
            <Button type="submit">Replay</Button>
          </div>
          <p className="text-xs text-foreground/60">Plans: {PLAN_STATES.join(", ")} or a product ID.</p>
        </form>

        {applied.length === 0 ? (
          <p className="text-foreground/60">Save a limit above, or try one here, to see what it would have changed.</p>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-4">
              <Stat label="AI cost saved" value={usd(t.savedUsd)} sub={`of ${usd(t.costUsd)} spent`} />
              <Stat label="Users stopped" value={t.usersLimited.toLocaleString("en-US")} sub={`of ${t.users.toLocaleString("en-US")} with usage or revenue`} />
              <Stat label="Margin" value={usd(t.marginAfterUsd)} sub={`was ${usd(t.marginBeforeUsd)}`} />
              <Stat label="Paying users costing more than they paid" value={t.losingAfter.toLocaleString("en-US")} sub={`was ${t.losingBefore.toLocaleString("en-US")}`} />
            </dl>
            <Table
              rows={r.plans}
              rowKey={(p) => p.plan}
              empty="No usage in this period."
              columns={[
                { label: "Plan", cell: (p) => p.plan },
                { label: "Users", cell: (p) => p.users.toLocaleString("en-US"), align: "right" },
                { label: "Stopped", cell: (p) => p.usersLimited.toLocaleString("en-US"), align: "right" },
                { label: "AI cost", cell: (p) => usd(p.costUsd), align: "right" },
                { label: "Saved", cell: (p) => usd(p.savedUsd), align: "right" },
                { label: "Margin before → after", cell: (p) => `${usd(p.marginBeforeUsd)} → ${usd(p.marginAfterUsd)}`, align: "right" },
              ]}
            />
            {r.limited.length > 0 && (
              <Table<ReplayUserResult>
                rows={r.limited.slice(0, 10)}
                rowKey={(u) => u.userId}
                empty=""
                columns={[
                  { label: "Biggest savings", cell: (u) => <span className="font-mono text-xs">{u.userId}</span> },
                  { label: "Plan", cell: (u) => u.limitsFrom ?? u.plan },
                  { label: "Paid", cell: (u) => usd(u.revenueUsd), align: "right" },
                  { label: "AI cost", cell: (u) => usd(u.costUsd), align: "right" },
                  { label: "Saved", cell: (u) => usd(u.savedUsd), align: "right" },
                  { label: "First stopped", cell: (u) => u.firstLimitDay ?? "", align: "right" },
                ]}
              />
            )}
            <p className="text-xs text-foreground/60">
              An estimate from daily totals: within a day, usage is treated as evenly spread. Each user is counted on the plan they are on now.
              Revenue is net of store and payment fees, with refunds.
            </p>
          </>
        )}
      </div>
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-black/5 bg-white p-3">
      <dt className="text-xs text-foreground/60">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
      <dd className="text-xs text-foreground/50">{sub}</dd>
    </div>
  );
}
