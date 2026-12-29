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
    "Not yet. Top-up credit balances are in active development; allowances and enforcement are live today. Today you can set per-plan limits in dollars or requests and enforce them before each AI call. We would rather say that plainly than sell you a roadmap item as a feature.",
  ],
  [
    "How is an allowance different from a rate limit?",
    "A rate limit counts requests per minute. An allowance counts what a user actually costs you over their billing period, in dollars or credits, against what their plan pays. A user can stay under every rate limit and still cost you $40 on a $10 plan; the allowance is what catches that.",
  ],
  [
    "What happens when a user hits their limit?",
    "Your app decides. meter.check() returns allow or deny with a reason and how much is left, so you can show a paywall, offer an upgrade, downgrade to a cheaper model, or let it through and log it. Enforcement is a check before the call, not a surprise on the invoice.",
  ],
  [
    "Does it know what each user actually paid?",
    "Yes. FiscaLLM joins per-user AI cost to actual subscription revenue from RevenueCat and Stripe webhooks, net of store cut, fees, trials and refunds, so an allowance can be set against real revenue rather than plan price. Both integrations are included free.",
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
            <strong>Check before each AI call.</strong> One <code>meter.check()</code> call returns allow or
            deny with a reason and how much allowance is left.
          </li>
          <li>
            <strong>Act on the answer.</strong> Show a paywall, offer an upgrade, or downgrade to a cheaper
            model instead of silently absorbing the cost.
          </li>
          <li>
            <strong>Backstops included.</strong> A budget Block stops runaway spend at the account level, and
            loop alerts flag users or agents stuck burning tokens in a cycle.
          </li>
        </ol>
        <pre>{`const decision = await meter.check({
  userId: user.id,
  feature: "chat",
});

if (!decision.allowed) {
  // decision.reason: "allowance_exhausted"
  // decision.remaining: 0
  return showPaywall(decision);
}

// allowed: make the AI call, cost is metered per user
const reply = await callModel(messages);`}</pre>
        <p>
          Because cost is joined to actual RevenueCat and Stripe webhook revenue, you can see margin per
          user, per plan and per trial cohort, and set allowances from your real cost distribution instead of
          a guess. See <Link href="/guides/ai-usage-limits-by-plan">AI usage limits by plan</Link> and{" "}
          <Link href="/guides/credits-vs-subscription-ai-app">credits vs subscription</Link> for the
          reasoning.
        </p>

        <h2 id="roadmap">Honest roadmap note</h2>
        <p>
          Top-up credit balances are in active development; allowances and enforcement are live today. If you
          need purchased credit packs with a balance ledger right now, that part is not shipped yet, and we
          will not pretend otherwise. What is live: per-plan allowances, pre-call enforcement, paywall and
          downgrade decisions, budget Block backstop, and loop alerts.
        </p>

        <h2 id="compare">How it compares</h2>
        <table>
          <thead>
            <tr>
              <th>Tool</th>
              <th>Price</th>
              <th>Open source</th>
              <th>Revenue included</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-medium">FiscaLLM</td>
              <td>Free</td>
              <td>Yes, MIT, self-hostable</td>
              <td>RevenueCat and Stripe included</td>
            </tr>
            <tr>
              <td className="font-medium">
                <Link href="/compare/fiscallm-vs-orlune">Orlune</Link>
              </td>
              <td>$49 a month for revenue sync</td>
              <td>No</td>
              <td>RevenueCat sync on paid plans; Stripe coming soon</td>
            </tr>
            <tr>
              <td className="font-medium">
                <Link href="/compare/fiscallm-vs-marginfuse">MarginFuse</Link>
              </td>
              <td>From $29 a month</td>
              <td>No</td>
              <td>Stripe and RevenueCat join</td>
            </tr>
          </tbody>
        </table>
        <p>
          Full comparison, checked against each vendor:{" "}
          <Link href="/compare">AI cost per user tools compared</Link>.
        </p>

        <h2 id="start">Start with your own numbers</h2>
        <p>
          Run the <Link href="/pricing-planner">pricing planner</Link> to find your break-even allowance per
          plan, open the <Link href="/demo">live demo</Link> (sample data, no sign-up) to see per-user
          margin and enforcement, or <Link href="/login">start free</Link>. If FiscaLLM saves you from one
          $40 user on a $10 plan, a star on <a href="https://github.com/magna56/fiscallm">GitHub</a> helps
          other indie developers find it.
        </p>

        <h2 id="faq">Questions</h2>
        {FAQ.map(([q, a]) => (
          <div key={q}>
            <h3>{q}</h3>
            <p>{a}</p>
          </div>
        ))}
      </Prose>
      <SiteFooter />
    </div>
  );
}
