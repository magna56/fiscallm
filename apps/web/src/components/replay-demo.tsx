"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { type ReplayDay, type ReplayRule, type ReplayUser, replayLimits } from "@fiscallm/shared/replay";

// The public dry-run demo: a sample mobile subscription app, generated in the
// browser from a fixed seed, so it is the same for every visitor. The cost of
// one AI action comes from the server's price table.

const PLAN_PRICE = 9.99;
const STORE_FEE = 0.15;
const NET = Math.round(PLAN_PRICE * (1 - STORE_FEE) * 100) / 100;
const DAYS = 30;
const dayOf = (i: number) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Story {
  userId: string;
  label: string;
  why: string;
  /** Plan used by plan-price trackers: every subscriber "pays" the list price. */
  planSays: number;
}

function sampleApp(costPerAction: number) {
  const r = rng(7);
  const users: ReplayUser[] = [];
  const days: ReplayDay[] = [];
  const add = (u: ReplayUser, perDay: (d: number) => number) => {
    users.push(u);
    for (let d = 0; d < DAYS; d++) {
      const n = Math.round(perDay(d));
      if (n > 0) days.push({ userId: u.userId, day: dayOf(d), requests: n, costUsd: n * costPerAction });
    }
  };

  // The five users in the story table, with fixed usage so their numbers are easy to follow.
  add({ userId: "regular", state: "paid", productId: "pro_monthly", netRevenueUsd: NET }, () => 8);
  add({ userId: "intro-offer", state: "paid", productId: "pro_monthly", netRevenueUsd: Math.round(0.99 * (1 - STORE_FEE) * 100) / 100 }, () => 24);
  add({ userId: "family-member", state: "paid", productId: "pro_monthly", netRevenueUsd: 0 }, () => 24);
  add({ userId: "refunded", state: "free", productId: null, netRevenueUsd: 0 }, (d) => (d < 10 ? 50 : 0));
  add({ userId: "trial-power", state: "trial", productId: "pro_monthly", netRevenueUsd: 0 }, (d) => (d >= DAYS - 7 ? 60 : 0));

  // The rest of the app: mostly light free users, some trials, ordinary subscribers, a few heavy users everywhere.
  for (let i = 0; i < 260; i++) {
    const heavy = r() < 0.04;
    const rate = heavy ? 30 + r() * 50 : [0, 1, 1, 2, 3, 5][Math.floor(r() * 6)]!;
    add({ userId: `free-${i}`, state: "free", productId: null, netRevenueUsd: 0 }, () => (r() < 0.45 ? rate * (0.5 + r()) : 0));
  }
  for (let i = 0; i < 30; i++) {
    const rate = r() < 0.1 ? 60 : 4 + r() * 20;
    add({ userId: `trial-${i}`, state: "trial", productId: "pro_monthly", netRevenueUsd: 0 }, (d) => (d >= DAYS - 7 && r() < 0.8 ? rate : 0));
  }
  for (let i = 0; i < 60; i++) {
    const rate = r() < 0.07 ? 40 + r() * 40 : 2 + r() * 14;
    add({ userId: `pro-${i}`, state: "paid", productId: "pro_monthly", netRevenueUsd: NET }, () => (r() < 0.7 ? rate * (0.5 + r()) : 0));
  }
  return { users, days };
}

const STORIES: Story[] = [
  { userId: "regular", label: "Regular monthly subscriber", why: "Paid $9.99, Apple kept 15%.", planSays: PLAN_PRICE },
  { userId: "intro-offer", label: "Heavy user on a $0.99 intro offer", why: "First month at $0.99, not $9.99.", planSays: PLAN_PRICE },
  { userId: "family-member", label: "Family member on a shared plan", why: "One purchase, several people using the AI.", planSays: PLAN_PRICE },
  { userId: "refunded", label: "Heavy week, then a refund", why: "Apple refunded the purchase.", planSays: PLAN_PRICE },
  { userId: "trial-power", label: "Power user in a free trial", why: "Has not paid anything yet.", planSays: PLAN_PRICE },
];

const money = (n: number) => `${n < 0 ? "-" : n > 0 ? "+" : ""}$${Math.abs(n).toFixed(2)}`;
const plain = (n: number) => `$${n.toFixed(2)}`;

function Slider({ label, value, onChange, max, step, unit }: { label: string; value: number; onChange: (n: number) => void; max: number; step: number; unit: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="flex justify-between gap-2">
        <span className="text-muted">{label}</span>
        <span className="font-medium">{value === 0 ? "no limit" : `${value.toLocaleString("en-US")} ${unit}`}</span>
      </span>
      <input type="range" min={0} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-indigo-600" />
    </label>
  );
}

export function ReplayDemo({ costPerAction, modelName }: { costPerAction: number; modelName: string }) {
  const app = useMemo(() => sampleApp(costPerAction), [costPerAction]);
  const [freeDay, setFreeDay] = useState(10);
  const [trialDay, setTrialDay] = useState(30);
  const [paidMonth, setPaidMonth] = useState(600);

  const base = useMemo(() => replayLimits(app.users, app.days, []), [app]);
  const cost = (id: string) => app.days.filter((d) => d.userId === id).reduce((a, d) => a + d.costUsd, 0);
  const rows = STORIES.map((s) => {
    const c = cost(s.userId);
    const paid = app.users.find((u) => u.userId === s.userId)!.netRevenueUsd;
    return { ...s, cost: c, plan: s.planSays - c, truth: paid - c };
  });
  const headline = rows.filter((x) => x.plan > 0 && x.truth < 0).sort((a, b) => a.truth - b.truth)[0] ?? rows[0]!;

  const rules: ReplayRule[] = [
    ...(freeDay ? [{ plan: "free", period: "day" as const, maxRequests: freeDay, maxCostUsd: null }] : []),
    ...(trialDay ? [{ plan: "trial", period: "day" as const, maxRequests: trialDay, maxCostUsd: null }] : []),
    ...(paidMonth ? [{ plan: "paid", period: "month" as const, maxRequests: paidMonth, maxCostUsd: null }] : []),
  ];
  const res = useMemo(() => replayLimits(app.users, app.days, rules), [app, freeDay, trialDay, paidMonth]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = res.total;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6">
      <section className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-medium text-accent">1. Who is really losing you money</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
          Plan price says {money(headline.plan)}. Webhook truth says {money(headline.truth)}.
        </h2>
        <p className="mt-2 text-muted">
          A sample mobile app on {modelName}, last 30 days. Trackers that use your plan price assume everyone on Pro paid {plain(PLAN_PRICE)}.
          FiscaLLM uses what the store actually paid you, from RevenueCat or Stripe webhooks.
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">User</th>
                <th className="py-2 pr-3 font-medium">AI cost</th>
                <th className="py-2 pr-3 font-medium">Plan price says</th>
                <th className="py-2 pr-3 font-medium">Webhook truth</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.userId} className="border-t border-black/5">
                  <td className="py-2 pr-3">
                    <span className="font-medium">{x.label}</span>
                    <span className="block text-xs text-muted">{x.why}</span>
                  </td>
                  <td className="py-2 pr-3">{plain(x.cost)}</td>
                  <td className="py-2 pr-3 text-green-700">{money(x.plan)}</td>
                  <td className={`py-2 pr-3 font-medium ${x.truth < 0 ? "text-red-600" : "text-green-700"}`}>{money(x.truth)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-medium text-accent">2. Dry run</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">What would a usage cap have saved last month?</h2>
        <p className="mt-2 text-muted">
          Move the limits. The last 30 days of this app replay against them: {base.total.users} users, {plain(base.total.costUsd)} of AI.
        </p>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <Slider label="Free users, per day" value={freeDay} onChange={setFreeDay} max={50} step={1} unit="AI calls" />
          <Slider label="Trial users, per day" value={trialDay} onChange={setTrialDay} max={100} step={5} unit="AI calls" />
          <Slider label="Paying users, per month" value={paidMonth} onChange={setPaidMonth} max={3000} step={50} unit="AI calls" />
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Out label="AI cost saved" value={plain(t.savedUsd)} sub={`${Math.round((t.savedUsd / Math.max(t.costUsd, 1e-9)) * 100)}% of the bill`} />
          <Out label="Users who hit a limit" value={t.usersLimited.toLocaleString("en-US")} sub={`of ${t.users}`} />
          <Out label="Margin" value={money(t.marginAfterUsd)} sub={`was ${money(t.marginBeforeUsd)}`} />
          <Out label="Paying users losing you money" value={String(t.losingAfter)} sub={`was ${t.losingBefore}`} />
        </dl>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">Plan</th>
                <th className="py-2 pr-3 font-medium">Users</th>
                <th className="py-2 pr-3 font-medium">Hit a limit</th>
                <th className="py-2 pr-3 font-medium">Saved</th>
                <th className="py-2 pr-3 font-medium">Margin before → after</th>
              </tr>
            </thead>
            <tbody>
              {res.plans.map((p) => (
                <tr key={p.plan} className="border-t border-black/5">
                  <td className="py-2 pr-3 font-medium">{p.plan}</td>
                  <td className="py-2 pr-3">{p.users}</td>
                  <td className="py-2 pr-3">{p.usersLimited}</td>
                  <td className="py-2 pr-3">{plain(p.savedUsd)}</td>
                  <td className="py-2 pr-3">
                    {money(p.marginBeforeUsd)} → {money(p.marginAfterUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-muted">
          Sample data, generated the same way for everyone. On your own app, the Limits page runs this dry run on your real users before you
          turn a limit on, free. Then one <code>meter.check(userId)</code> before each AI call enforces it.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/login?utm_source=demo&utm_medium=replay" className="rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-white hover:opacity-85">
            Run it on your app, free
          </Link>
          <a href="https://github.com/magna56/fiscallm" className="rounded-full border border-black/10 px-5 py-2.5 text-sm font-medium hover:bg-black/[0.03]">
            Star on GitHub
          </a>
        </div>
      </section>
    </div>
  );
}

function Out({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-black/5 bg-[#fafafc] p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
      <dd className="text-xs text-muted">{sub}</dd>
    </div>
  );
}
