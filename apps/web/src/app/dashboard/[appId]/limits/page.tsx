import { schema } from "@fiscallm/shared";
import { type LimitHit, PERIOD_LABELS, PLAN_STATES, usersAtLimit } from "@fiscallm/shared/plan-limits";
import { PLAN_PERIODS } from "@fiscallm/shared/schema";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { Table } from "@/components/table";
import { Button, Card, Code, Input, Notice, PageHeader, usd } from "@/components/ui";
import { requireApp } from "@/lib/auth";
import { getDb, metricsDb } from "@/lib/db";
import { deleteCreditProduct, deleteManualPlan, deletePlanLimit, grantPromoCredits, saveCreditProduct, saveCreditSettings, saveManualPlan, savePlanLimit } from "../../actions";
import { DryRun } from "./dry-run";

export default function LimitsPage(props: PageProps<"/dashboard/[appId]/limits">) {
  return (
    <Suspense fallback={<p className="text-foreground/60">Loading…</p>}>
      <Limits {...props} />
    </Suspense>
  );
}

type Rule = typeof schema.planLimits.$inferSelect;

const amount = (r: Rule) =>
  [
    r.maxRequests !== null && `${r.maxRequests.toLocaleString("en-US")} AI calls`,
    r.maxCostUsd !== null && `${usd(Number(r.maxCostUsd))} of AI`,
    r.maxTokens !== null && `${r.maxTokens.toLocaleString("en-US")} tokens`,
  ]
    .filter(Boolean)
    .join(" or ");

const WHEN: Record<LimitHit["period"], string> = { day: "today", month: "this month", total: "in total" };

async function Limits({ params, searchParams }: PageProps<"/dashboard/[appId]/limits">) {
  const app = await requireApp((await params).appId);
  const sp = await searchParams;
  const { error, done } = sp;
  const rules = await getDb()
    .select()
    .from(schema.planLimits)
    .where(eq(schema.planLimits.appId, app.id))
    .orderBy(asc(schema.planLimits.plan), asc(schema.planLimits.period));
  const products = await getDb()
    .selectDistinct({ id: schema.subscribers.productId })
    .from(schema.subscribers)
    .where(and(eq(schema.subscribers.appId, app.id), isNotNull(schema.subscribers.productId)))
    .limit(50);
  const hits = rules.length ? await usersAtLimit(metricsDb(), app.id) : [];
  const [creditCfg] = await getDb().select().from(schema.creditSettings).where(eq(schema.creditSettings.appId, app.id));
  const creditProducts = await getDb()
    .select()
    .from(schema.creditProducts)
    .where(eq(schema.creditProducts.appId, app.id))
    .orderBy(asc(schema.creditProducts.productId));
  const balances = creditCfg
    ? await getDb()
        .select()
        .from(schema.creditBalances)
        .where(eq(schema.creditBalances.appId, app.id))
        .limit(200)
    : [];
  const balanceByUser = new Map<string, number>();
  for (const b of balances) balanceByUser.set(b.userId, (balanceByUser.get(b.userId) ?? 0) + Number(b.balance));
  const balanceRows = [...balanceByUser.entries()]
    .map(([userId, balance]) => ({ userId, balance }))
    .sort((a, b) => a.balance - b.balance);
  const manualPlans = await getDb()
    .select()
    .from(schema.manualPlans)
    .where(eq(schema.manualPlans.appId, app.id))
    .orderBy(asc(schema.manualPlans.userId))
    .limit(200);
  const freeHits = hits.filter((h) => h.plan === "free").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Limits & credits" subtitle="How much AI each plan gets, what is left, and who has run out." />
      {typeof error === "string" && <Notice tone="error">{error}</Notice>}
      {typeof done === "string" && <Notice tone="ok">{done}</Notice>}

      <Card title="Limits by plan">
        <div className="flex flex-col gap-4 text-sm">
          <p className="text-foreground/70">
            Give free, trial and paying users their own AI allowance. FiscaLLM knows each user&apos;s plan from RevenueCat or Stripe — or from
            you, with <Code>meter.setPlan(userId, &quot;pro&quot;)</Code> / <Code>POST /api/v1/users/plan</Code>, no billing integration
            needed — counts their AI calls, cost and tokens, and tells your backend whether to allow the next call and how much is left.
          </p>

          {rules.length > 0 && (
            <ul className="divide-y divide-foreground/10 rounded border border-foreground/10">
              {rules.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="flex-1">
                    <Code>{r.plan}</Code> <strong>{amount(r)}</strong> {PERIOD_LABELS[r.period]}
                  </span>
                  <form action={deletePlanLimit.bind(null, app.id, r.id)}>
                    <button className="text-xs text-red-600 underline">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <form action={savePlanLimit.bind(null, app.id)} className="flex flex-col gap-2 rounded border border-dashed border-foreground/15 p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_120px_110px_110px_130px_auto]">
              <Input name="plan" required list="plan-names" placeholder="Plan: free, trial, paid or a product ID" defaultValue="free" />
              <datalist id="plan-names">
                {PLAN_STATES.map((p) => (
                  <option key={p} value={p} />
                ))}
                {products.map((p) => (
                  <option key={p.id} value={p.id ?? ""} />
                ))}
              </datalist>
              <select name="period" className="rounded-xl border border-black/10 bg-white px-2 py-1.5 text-sm" defaultValue="day">
                {PLAN_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {PERIOD_LABELS[p]}
                  </option>
                ))}
              </select>
              <Input name="maxRequests" inputMode="numeric" placeholder="AI calls" />
              <Input name="maxCostUsd" inputMode="decimal" placeholder="or USD of AI" />
              <Input name="maxTokens" inputMode="numeric" placeholder="or tokens (e.g. 1000000)" />
              <Button type="submit">Save limit</Button>
            </div>
            <p className="text-xs text-foreground/60">
              <strong>free</strong> is anyone without an active purchase. <strong>trial</strong> is a free trial. <strong>paid</strong> covers every
              paying user; a limit on a product ID (for example <code>pro_yearly</code>) overrides it for that product. A day and a month are UTC;
              &quot;in total&quot; never resets, for &quot;5 free tries, then subscribe&quot;. A common token cap is <strong>1,000,000 tokens a day</strong>:
              past it, users buy credits below to keep going. Fill in AI calls, USD, tokens, or a mix; saving the same plan and
              period again replaces the limit.
            </p>
          </form>
        </div>
      </Card>


      <Card title="Credits users can buy">
        <div className="flex flex-col gap-4 text-sm">
          <p className="text-foreground/70">
            When a user reaches their token cap, offer a top-up instead of a hard stop: they buy credits, <Code>check()</Code> lets them keep
            going, and only the overflow tokens past the cap are debited. Default: <strong>1 credit = 1,000 tokens</strong>.
          </p>
          <form action={saveCreditSettings.bind(null, app.id)} className="flex flex-wrap items-center gap-3 rounded border border-dashed border-foreground/15 p-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="enabled" defaultChecked={Boolean(creditCfg)} /> Credits on
            </label>
            <label className="flex items-center gap-2">
              Tokens per credit
              <Input name="tokensPerCredit" inputMode="numeric" defaultValue={creditCfg?.tokensPerCredit ?? 1000} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="overflow" defaultChecked={creditCfg?.overflow ?? true} /> Cover token-cap overflow
            </label>
            <Button type="submit">Save credits</Button>
          </form>

          {creditProducts.length > 0 && (
            <ul className="divide-y divide-foreground/10 rounded border border-foreground/10">
              {creditProducts.map((cp) => (
                <li key={cp.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="flex-1">
                    Buying <Code>{cp.productId}</Code> grants <strong>{Number(cp.credits).toLocaleString("en-US")} credits</strong>
                  </span>
                  <form action={deleteCreditProduct.bind(null, app.id, cp.id)}>
                    <button className="text-xs text-red-600 underline">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={saveCreditProduct.bind(null, app.id)} className="grid gap-2 sm:grid-cols-[1fr_160px_auto]">
            <Input name="productId" required placeholder="Top-up product ID (e.g. credits_500)" />
            <Input name="credits" inputMode="decimal" required placeholder="Credits granted" />
            <Button type="submit">Map top-up</Button>
          </form>
          <p className="text-xs text-foreground/60">
            Map your RevenueCat consumable or Stripe one-time product: purchases grant credits automatically, refunds reverse them. Selling
            elsewhere? Grant with <Code>meter.grantCredits()</Code> or <Code>POST /v1/credits/grant</Code>.
          </p>

          <form action={grantPromoCredits.bind(null, app.id)} className="grid gap-2 sm:grid-cols-[1fr_160px_auto]">
            <Input name="userId" required placeholder="User ID for a promo grant" />
            <Input name="credits" inputMode="decimal" required placeholder="Promo credits" />
            <Button type="submit">Grant promo</Button>
          </form>

          {creditCfg && (
            <Table
              rows={balanceRows.slice(0, 50)}
              rowKey={(b) => b.userId}
              empty="No credit balances yet."
              columns={[
                { label: "User", cell: (b) => <span className="font-mono text-xs">{b.userId}</span> },
                {
                  label: "Credits left",
                  cell: (b) => (b.balance <= 0 ? `${b.balance.toLocaleString("en-US")} — out of credits` : b.balance.toLocaleString("en-US")),
                  align: "right",
                },
              ]}
            />
          )}
        </div>
      </Card>

      <Card title="Manual plans (no RevenueCat or Stripe)">
        <div id="manual-plans" className="flex flex-col gap-4 text-sm">
          <p className="text-foreground/70">
            Put a user on a plan you sold yourself — a self-hosted-model product, a Claude/Codex wrapper, a comp.{" "}
            <Code>check()</Code> enforces that plan&apos;s limits above until the expiry (none = no expiry). Same thing from your backend:{" "}
            <Code>meter.setPlan(userId, &quot;pro&quot;)</Code> or <Code>POST /api/v1/users/plan</Code>; leave the plan blank here to clear
            it. Use the user ID exactly as your backend sends it with usage.
          </p>
          {manualPlans.length > 0 && (
            <ul className="divide-y divide-foreground/10 rounded border border-foreground/10">
              {manualPlans.map((r) => (
                <li key={r.userId} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="flex-1">
                    <span className="font-mono text-xs">{r.userId}</span> is on <Code>{r.plan}</Code>
                    {r.expiresAt ? ` until ${r.expiresAt.toISOString().slice(0, 10)}` : ""}
                  </span>
                  <form action={deleteManualPlan.bind(null, app.id, r.userId)}>
                    <button className="text-xs text-red-600 underline">Clear</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={saveManualPlan.bind(null, app.id)} className="grid gap-2 sm:grid-cols-[1fr_160px_160px_auto]">
            <Input name="userId" required placeholder="User ID" />
            <Input name="plan" placeholder="Plan, e.g. pro (blank clears)" />
            <Input name="expiresAt" placeholder="Expires YYYY-MM-DD (optional)" />
            <Button type="submit">Set plan</Button>
          </form>
        </div>
      </Card>

      <DryRun appId={app.id} rules={rules} params={sp} />

      <Card title="Use it in your backend">
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-foreground/70">
            Ask before each AI call. Send <Code>remaining</Code> to your app to show &quot;3 left today&quot;, and show your paywall when{" "}
            <Code>allow</Code> is false.
          </p>
          <pre className="overflow-x-auto rounded-xl bg-[#0f0f1a] p-4 text-xs leading-relaxed text-white/90">
            <code>{`const { allow, plan, limits } = await meter.check(userId);
if (!allow) return paywall({ plan, resetsAt: limits[0]?.resetsAt });   // HTTP 402 in an API

const reply = await openai.chat.completions.create({ ... });
meter.trackOpenAI(reply, { userId });                                   // counts against the limit

return { reply, remaining: limits[0]?.remaining };                      // "3 left today"`}</code>
          </pre>
          <p className="text-foreground/70">
            No RevenueCat or Stripe connected? Set the plan yourself once with <Code>meter.setPlan(userId, &quot;pro&quot;)</Code> (or{" "}
            <Code>POST /api/v1/users/plan</Code>), or pass it per check: <Code>meter.check(userId, {"{ plan: \"pro\" }"})</Code> — and set a
            limit for <Code>pro</Code> above. Metering a self-hosted model or a Claude/Codex wrapper? Track with{" "}
            <Code>meter.trackTokens({"{"} userId, model, inputTokens, outputTokens {"}"})</Code>,{" "}
            <Code>meter.trackOpenAICompatible(res, {"{ userId }"})</Code> (vLLM/Ollama/OpenAI/Codex) or{" "}
            <Code>meter.trackAnthropic(msg, {"{ userId }"})</Code> (Claude), price your own model in Settings → Model prices, and grant
            credits from your own checkout with <Code>meter.grantCredits(userId, {"{ credits, idempotencyKey: orderId }"})</Code>. More in
            the{" "}
            <Link href="/docs#plan-limits" className="underline">
              docs
            </Link>
            .
          </p>
        </div>
      </Card>

      <Card title="At a limit now">
        {rules.length === 0 ? (
          <p className="text-sm text-foreground/60">Set a limit above to see who reaches it.</p>
        ) : (
          <>
            {freeHits > 0 && (
              <p className="mb-3 text-sm text-foreground/70">
                {freeHits} free {freeHits === 1 ? "user has" : "users have"} used everything the free plan gives. They are the ones most likely to pay
                for more.
              </p>
            )}
            <Table<LimitHit>
              rows={hits}
              rowKey={(h) => `${h.userId}/${h.period}`}
              empty="Nobody is at a limit right now."
              columns={[
                { label: "User", cell: (h) => <span className="font-mono text-xs">{h.userId}</span> },
                { label: "Plan", cell: (h) => (h.plan === "free" ? "free" : `${h.plan}${h.productId ? ` · ${h.productId}` : ""}`) },
                {
                  label: "Used",
                  cell: (h) => (h.unit === "usd" ? usd(h.used) : `${h.used.toLocaleString("en-US")} ${h.unit === "tokens" ? "tokens" : "calls"}`),
                  align: "right",
                },
                { label: "Limit", cell: (h) => `${h.unit === "usd" ? usd(h.limit) : h.limit.toLocaleString("en-US")} ${WHEN[h.period]}`, align: "right" },
              ]}
            />
          </>
        )}
      </Card>
    </div>
  );
}
