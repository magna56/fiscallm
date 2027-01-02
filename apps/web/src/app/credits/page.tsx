import type { Metadata } from "next";
import Link from "next/link";
import { Prose, SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "AI credits, allowances and paywalls for subscription apps · FiscaLLM",
  description:
    "Give every plan a token allowance (for example 1,000,000 tokens a day per user), sell buyable credits for overflow past the cap, and paywall when both run out. Free, MIT, self-hostable. RevenueCat and Stripe revenue included.",
  alternates: { canonical: "/credits" },
};

const FAQ: [string, string][] = [
  [
    "Are top-up credit balances live?",
    "Yes. Set a per-plan token cap (for example 1,000,000 tokens a day per user), map a consumable purchase to a credit pack, and users who hit the cap can buy credits to keep going. Credits are denominated in tokens — 1 credit = 1,000 tokens by default, configurable — and are spent only on overflow past the cap.",
  ],
  [
    "How is an allowance different from a rate limit?",
    "A rate limit counts requests per minute. An allowance counts what a user actually costs you over their billing period, in dollars or credits, against what their plan pays. A user can stay under every rate limit and still cost four times their subscription.",
  ],
  [
    "What happens when a user hits their limit?",
    "Your app decides. meter.check() returns { allow, limits, credits } — whether the call may proceed, how much of each limit is left, and the credit balance — so you can show a paywall or top-up offer, offer an upgrade, downgrade to a cheaper model, or let it through and log it. If the user has credits, overflow past the token cap is covered by their balance instead of a hard stop.",
  ],
  [
    "Does it know what each user actually paid?",
    "Yes. FiscaLLM joins per-user AI cost to actual subscription revenue from RevenueCat and Stripe webhooks, net of store cut, fees, trials and refunds, so an allowance can be set against real revenue rather than plan price.",
  ],
  [
    "How do credits get into a user's balance?",
    "Map a purchase to a credit pack: a RevenueCat NON_RENEWING_PURCHASE (consumable), a Stripe one-time payment, trackRevenue with oneTime, or grant directly with POST /v1/credits/grant. The balance is credited when the purchase lands; no separate ledger to run.",
  ],
  [
    "Can I sell credits without RevenueCat or Stripe?",
    "Yes. Take payment through your own checkout and grant from your payment webhook with meter.grantCredits(userId, { credits, idempotencyKey: orderId }), or POST /v1/credits/grant. Set each user's plan yourself with meter.setPlan(userId, \"pro\") or POST /v1/users/plan. This is how self-hosted-model products (Qwen on vLLM/Ollama) and Claude/Codex wrappers sell top-ups without a billing integration.",
  ],
  [
    "Do credits override a budget Block?",
    "No. Credits cover overflow past the token cap only. A per-user budget marked Block still wins over credits, so your hard cost ceiling stays a hard ceiling.",
  ],
];

export default function CreditsPage() {
  return (
    <div>
      <SiteHeader />
      <Prose>
        <h1>Credits and allowances that protect your margin</h1>
        <p>
          Give every plan a token allowance — for example 1,000,000 tokens a day per user — check it
          before each call, and let users who hit the cap buy credits to keep going instead of hitting a
          hard paywall. Free, MIT and self-hostable, with RevenueCat and Stripe revenue included.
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

        <h2 id="how">How it works</h2>
        <ol>
          <li>
            <strong>Set per-plan limits.</strong> Free, trial and paid plans each get their own allowance, in
            tokens (for example 1,000,000 tokens a day per user), dollars of AI cost, or requests, per
            period.
          </li>
          <li>
            <strong>Check before each AI call.</strong> One <code>meter.check()</code> call returns
            <code> allow</code> plus each limit&apos;s used, remaining and reset time, so the decision and
            the paywall copy come from the same call.
          </li>
          <li>
            <strong>Act at the limit.</strong> Offer a top-up, paywall, upsell, downgrade the model, or let
            the call through and log it — your app chooses, per plan. A user with a credit balance keeps
            going: only the tokens past the cap debit their credits.
          </li>
        </ol>
        <pre>{`const { allow, limits, credits } = await meter.check(userId);
if (!allow) return paywall({ balance: credits.balance }); // offer a top-up

// → { allow: true, plan: "paid",
//     limits: [{ period: "day", unit: "tokens", limit: 1_000_000,
//                used: 1_000_000, remaining: 0,
//                resetsAt: "…T00:00:00Z" }],
//     credits: { enabled: true, balance: 250,
//                tokensPerCredit: 1_000, coveringOverflow: true } }

// cap reached, but credits cover the overflow:
// make the call; tokens past the cap debit the balance at ingest
const reply = await callModel(messages);`}</pre>
        <p>
          Every metered call is priced from the model&apos;s real token rates and attributed to the user who
          made it, so the allowance is enforced against dollars you actually spent, not request counts that
          hide a 100x cost spread between models.
        </p>

        <h2 id="top-ups">Top-ups: buy credits, keep going</h2>
        <p>
          A hard paywall at the cap turns your heaviest — often happiest — users away. With credits, the
          flow is cap → top-up offer → keep going: map a consumable to a credit pack (a RevenueCat{" "}
          <code>NON_RENEWING_PURCHASE</code>, a Stripe one-time payment, <code>trackRevenue</code> with{" "}
          <code>oneTime</code>, or grant directly via <code>POST /v1/credits/grant</code>), and the
          purchase lands in the user&apos;s balance. Credits are denominated in tokens — 1 credit = 1,000
          tokens by default, configurable — so a pack is easy to price against your real cost per token.
        </p>
        <p>
          Two honest limits. Credits cover <strong>overflow past the token cap only</strong>: usage inside
          the allowance never touches the balance, and overflow tokens are debited when the call is
          metered, so the balance in <code>check()</code> is the one your paywall can quote. And a
          per-user budget marked <strong>Block still wins over credits</strong> — credits soften the plan
          cap, they do not raise your hard cost ceiling.
        </p>

        <h2 id="own-checkout">No RevenueCat or Stripe? Your own checkout works</h2>
        <p>
          Credits do not need a billing integration. If you run a self-hosted model (Qwen on vLLM or Ollama) or a SaaS wrapper around Claude
          or Codex, set each user&apos;s plan yourself and grant credits from your own payment webhook:
        </p>
        <pre>{`await meter.setPlan(userId, "pro");   // your own plan names, no RevenueCat/Stripe
meter.trackTokens({ userId, model, inputTokens, outputTokens });  // self-hosted
meter.trackAnthropic(msg, { userId });                            // Claude wrapper

// in your checkout webhook, once payment is confirmed:
await meter.grantCredits(userId, { credits: 500, idempotencyKey: orderId });`}</pre>
        <p>
          Guides: <Link href="/guides/meter-self-hosted-llm-per-user">meter a self-hosted LLM per user</Link> (including pricing the model
          from your GPU cost) and{" "}
          <Link href="/guides/saas-wrapper-claude-codex-metering">metering a SaaS wrapper around Claude or Codex</Link>.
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
