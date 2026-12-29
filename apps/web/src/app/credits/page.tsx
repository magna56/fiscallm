import type { Metadata } from "next";
import Link from "next/link";
import { Prose, SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "AI credits, allowances and paywalls for subscription apps · FiscaLLM",
  description:
    "Give every plan an AI allowance in dollars or credits, cap heavy users before they lose you money, and paywall at the limit. Free, MIT, self-hostable. RevenueCat and Stripe revenue included.",
  alternates: { canonical: "/credits" },
};

const FAQ: [string, string][] = [
  [
    "Are top-up credit balances live?",
    "Not yet. Top-up credit balances are in active development; allowances and enforcement are live today. Today you can set per-plan limits in dollars or requests and enforce them before each AI call. We would rather say that plainly than sell a balance system that does not exist yet.",
  ],
  [
    "How is an allowance different from a rate limit?",
    "A rate limit counts requests per minute. An allowance counts what a user actually costs you over their billing period, in dollars or credits, against what their plan pays. A user can stay under every rate limit and still cost four times their subscription.",
  ],
  [
    "What happens when a user hits their limit?",
    "Your app decides. meter.check() returns { allow, limits } — whether the call may proceed and how much of each limit is left — so you can show a paywall, offer an upgrade, downgrade to a cheaper model, or let it through and log it. Enforcement is a decision point in your code, not a hard block imposed on you.",
  ],
  [
    "Does it know what each user actually paid?",
    "Yes. FiscaLLM joins per-user AI cost to actual subscription revenue from RevenueCat and Stripe webhooks, net of store cut, fees, trials and refunds, so an allowance can be set against real revenue rather than plan price.",
  ],
];

export default function CreditsPage() {
  return (
    <div>
      <SiteHeader />
      <Prose>
        <h1>Credits and allowances that protect your margin</h1>
        <p>
          Give every plan an AI allowance in dollars or credits, check it before each call, and paywall or
          downgrade at the limit. Free, MIT and self-hostable, with RevenueCat and Stripe revenue included.
        </p>

        <h2 id="problem">The problem: unlimited AI on a $10 plan</h2>
        <p>
          Flat pricing plus variable AI cost is a trap. Your median user might cost $2 a month and look
          comfortably profitable, while your p95 user burns $40 of tokens on the same $10 plan. Priced on the
          average, the plan looks fine; priced on the heavy tail, your best users are your most expensive
          ones, and they lose you money every month they stay subscribed.
        </p>
        <p>
          It gets worse once revenue is real: after the app-store cut, payment fees, a trial month and the
          occasional refund, a $10 plan can net less than half its sticker price. Plan-price math says +$6;
          webhook truth says -$4. An allowance set against plan price is set against a number nobody paid.
        </p>

        <h2 id="how">How it works today</h2>
        <ol>
          <li>
            <strong>Set per-plan limits.</strong> Free, trial and paid plans each get their own allowance, in
            dollars of AI cost or in requests, per billing period.
          </li>
          <li>
            <strong>Check before each AI call.</strong> One <code>meter.check()</code> call returns
            <code> allow</code> plus each limit&apos;s used, remaining and reset time, so the decision and
            the paywall copy come from the same call.
          </li>
          <li>
            <strong>Act at the limit.</strong> Paywall, upsell, downgrade the model, or let the call through
            and log it — your app chooses, per plan.
          </li>
        </ol>
        <pre>{`const { allow, limits } = await meter.check(userId);
if (!allow) return paywall();

// → { allow: true, plan: "free",
//     limits: [{ period: "day", limit: 10,
//                used: 7, remaining: 3,
//                resetsAt: "…T00:00:00Z" }] }

// allowed: make the AI call, cost is metered per user
const reply = await callModel(messages);`}</pre>
        <p>
          Every metered call is priced from the model&apos;s real token rates and attributed to the user who
          made it, so the allowance is enforced against dollars you actually spent, not request counts that
          hide a 100x cost spread between models.
        </p>

        <h2 id="roadmap">Where credits are going</h2>
        <p>
          Top-up credit balances — buy more AI when the allowance runs out, instead of hitting a hard
          paywall — are in active development. If that is the piece you need, allowances today are the same
          enforcement point a balance will spend from, so nothing you integrate now gets thrown away.
        </p>

        <h2 id="faq">Questions</h2>
        {FAQ.map(([q, a]) => (
          <div key={q}>
            <h3>{q}</h3>
            <p>{a}</p>
          </div>
        ))}

        <p>
          <Link href="/login">Start free</Link> · <Link href="/demo">See the demo</Link> ·
          <Link href="/docs"> Read the docs</Link>
        </p>
      </Prose>
      <SiteFooter />
    </div>
  );
}
