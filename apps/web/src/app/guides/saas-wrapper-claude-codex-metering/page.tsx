import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";

const TITLE = "Metering a SaaS wrapper around Claude or Codex: caps, credits, margin";
const PATH = "/guides/saas-wrapper-claude-codex-metering";
const DESCRIPTION =
  "Your SaaS wraps Claude or Codex/OpenAI and charges a flat price, but your best user costs more than they pay. Meter tokens per user, cap each plan, sell credits through your own checkout, and see margin per user — no RevenueCat needed.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: [
    "SaaS wrapper Claude metering",
    "AI wrapper margin per user",
    "charge users for Claude API usage",
    "per user token cap SaaS",
    "sell AI credits own checkout",
    "Codex wrapper pricing",
    "AI wrapper heavy users lose money",
    "usage limits AI SaaS",
  ],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const FAQ: [string, string][] = [
  [
    "How do I meter a wrapper around Claude or Codex per user?",
    "One line after each model call: meter.trackAnthropic(res, { userId }) for Claude, meter.trackOpenAICompatible(res, { userId }) for OpenAI/Codex and other OpenAI-compatible APIs. FiscaLLM reads only the model name and token counts, prices them at list rates (or your negotiated rates), and attributes the cost to that user.",
  ],
  [
    "Do I need RevenueCat or Stripe connected?",
    "No. If your own database knows the plan, set it with meter.setPlan(userId, \"pro\") or POST /v1/users/plan and enforce per-plan caps with meter.check(userId). Connect Stripe only if you want revenue joined automatically for margin per user; you can also send payments yourself with trackRevenue.",
  ],
  [
    "How do I sell credits with my own checkout?",
    "Take payment however you already do (your Stripe checkout, Lemon Squeezy, Paddle), then grant from the payment webhook: meter.grantCredits(userId, { credits: 500, idempotencyKey: orderId }). 1 credit = 1,000 tokens by default, spent only on overflow past the plan cap, so heavy users top up instead of hitting a hard paywall.",
  ],
  [
    "What cap should a wrapper set?",
    "Start from your cost distribution: cap a little above normal use. 1,000,000 tokens a day per user is a common starting point; price what that costs on the models you call, and make sure the plan price covers it with margin, or lower the cap on cheaper plans. Dry-run the cap against the last 30 days before enforcing it.",
  ],
  [
    "What if my users bring their own API key?",
    "Then their usage costs you nothing and needs no cap; meter only the calls on your key. Many wrappers offer both: managed key with a cap and credits for most users, BYOK for power users. See the BYOK guide linked below.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> a wrapper sells a flat price and buys tokens at a variable one. Your median user might cost $3 a month on a $20
        plan while your best user — the one who loves the product — costs $26. Meter every call per user, cap each plan in tokens, sell credits
        past the cap through your own checkout, and watch margin per user so the price, the cap and the pack stay honest. No RevenueCat required;
        your own plan names work.
      </p>

      <h2 id="track">1. Meter every call, whichever model answers</h2>
      <p>
        Wrappers usually route: Claude for the hard work, a Codex/OpenAI model for speed, maybe a self-hosted model for free users. Each call gets
        one tracking line with the user who caused it, and cost lands on that user at the model&apos;s real rates:
      </p>
      <pre>{`import { createMeter } from "fiscallm";

const meter = createMeter({ apiKey: process.env.FISCALLM_KEY });

// Claude (Anthropic Messages API)
const msg = await anthropic.messages.create({ model, max_tokens: 4096, messages });
meter.trackAnthropic(msg, { userId });

// Codex / OpenAI and any OpenAI-compatible API
const res = await openai.responses.create({ model, input });
meter.trackOpenAICompatible(res, { userId });

// A model you run yourself, or counts from your own logs
meter.trackTokens({ userId, model: "Qwen/Qwen3-32B", inputTokens, outputTokens });`}</pre>
      <p>
        Only the model name and token counts are read — never prompts or answers — and tracking is batched in the background, so it never slows the
        response. If you negotiated rates below list, set your own $/1M prices in the dashboard (Settings → Model prices) or via{" "}
        <code>POST /v1/model-prices</code>; see <Link href="/docs#any-model">the docs</Link>. Python has the same helpers:{" "}
        <code>track_anthropic</code>, <code>track_openai_compatible</code>, <code>track_tokens</code>.
      </p>

      <h2 id="margin">2. See margin per user before you set limits</h2>
      <p>
        Limits set blind either strangle normal users or fail to stop the expensive tail. First look at the distribution: cost per user per month,
        split by plan. Connect Stripe and revenue joins automatically, net of fees and refunds; bill some other way and either send payments with{" "}
        <code>trackRevenue</code> or just compare cost against plan price yourself for the first pass.
      </p>
      <p>
        The number that matters is where normal use ends. If the median paying user costs $3, the 90th percentile $11 and the top user $26 on a $20
        plan, the plan is fine and the tail is the problem — a cap plus credits fixes the tail without repricing everyone. If the median already
        costs $14, no cap saves the plan; the price or the model mix has to move. The{" "}
        <Link href="/pricing-planner">pricing planner</Link> runs this math before launch, and{" "}
        <Link href="/guides/how-to-price-an-ai-app">pricing an AI app</Link> works through the formula.
      </p>

      <h2 id="cap">3. Cap each plan in tokens</h2>
      <p>
        Your database already knows who is free, who is pro and who is on the team plan. Say so once, when it changes — no billing connection
        needed:
      </p>
      <pre>{`await meter.setPlan(userId, "pro");
// without the SDK: POST /api/v1/users/plan  { "userId": "...", "plan": "pro" }`}</pre>
      <p>
        Add a limit per plan on the <strong>Limits &amp; credits</strong> page (for example <code>free</code>: 1,000,000 tokens a day,{" "}
        <code>pro</code>: 5,000,000, or a dollar allowance if your model mix varies a lot), then ask before each call:
      </p>
      <pre>{`const { allow, limits, credits } = await meter.check(userId);
if (!allow) {
  // Cap reached and out of credits: this is the top-up moment.
  return Response.json(
    { paywall: true, resetsAt: limits[0]?.resetsAt, balance: credits?.balance ?? 0 },
    { status: 402 },
  );
}

const msg = await anthropic.messages.create({ ... });
meter.trackAnthropic(msg, { userId });

return { reply, remaining: limits[0]?.remaining };   // show "182,000 tokens left today"`}</pre>
      <p>
        Dry-run the cap against your last 30 days on the Limits page first: it shows who would have been stopped and what it would have saved, so
        you enforce a number you have already seen. More in{" "}
        <Link href="/guides/limit-ai-tokens-per-user-per-day">limiting tokens per user per day</Link> and{" "}
        <Link href="/guides/ai-usage-limits-by-plan">usage limits by plan</Link>.
      </p>

      <h2 id="credits">4. Sell credits through your own checkout</h2>
      <p>
        A hard stop at the cap turns away exactly the users most likely to pay more. Instead, sell a credit pack through the checkout you already
        have — your Stripe payment link, Lemon Squeezy, Paddle, an invoice — and grant the credits when payment confirms:
      </p>
      <pre>{`// payment webhook: order paid, user known
await meter.grantCredits(userId, { credits: 500, idempotencyKey: orderId });
// 1 credit = 1,000 tokens by default -> 500 credits = 500,000 tokens past the cap.
// Retried webhooks cannot grant twice: the order ID is the idempotency key.`}</pre>
      <p>
        Credits burn only on overflow past the cap, so a pack is never spent on usage the plan already paid for, and <code>check()</code> reports
        the balance for your top-up screen. Price the pack from your real cost per token on the models heavy users call, plus payment fees and
        margin — if 500,000 tokens cost you $4 on your expensive model, a $9 pack keeps the heavy user profitable instead of merely capped. The{" "}
        <Link href="/credits">credits page</Link> covers the flow end to end, including mapped RevenueCat/Stripe products if you later want grants
        to happen automatically.
      </p>
      <p>
        Two safety rails stay yours: a per-user budget marked <strong>Block</strong> still wins over credits, so no balance raises your hard cost
        ceiling; and a runaway loop in one user&apos;s automation stops at the cap instead of at your provider bill — see{" "}
        <Link href="/guides/stop-runaway-ai-api-costs">stopping runaway AI costs</Link>.
      </p>

      <h2 id="edges">Edges wrappers hit</h2>
      <ul>
        <li>
          <strong>One action, many calls.</strong> An agent run can make twenty model calls. That is fine — tokens are counted, not actions — but
          show the user tokens or credits, not &quot;messages left&quot;, or the numbers will not match their experience.
        </li>
        <li>
          <strong>Model routing changes cost, not the cap.</strong> A token cap bounds tokens; if you route some users to a model ten times the
          price, add a dollar limit alongside, or price credits from the expensive model. See{" "}
          <Link href="/guides/cheaper-model-for-free-users">a cheaper model for free users</Link>.
        </li>
        <li>
          <strong>BYOK users.</strong> Calls on the user&apos;s own key cost you nothing; do not cap them. Offering both is often the release valve
          for power users: <Link href="/guides/byok-vs-managed-ai-keys">BYOK vs managed keys</Link>.
        </li>
        <li>
          <strong>Failed generations.</strong> If a job fails after burning tokens, decide whether the user pays for it:{" "}
          <Link href="/guides/refund-credits-failed-ai-generation">charging credits for failed generations</Link>.
        </li>
      </ul>

      <h2 id="next">Next steps</h2>
      <p>
        Start with the <Link href="/docs#any-model">docs on metering any model</Link> and the <Link href="/credits">credits page</Link>. Running
        the model yourself instead of wrapping a hosted one? See{" "}
        <Link href="/guides/meter-self-hosted-llm-per-user">metering a self-hosted LLM per user</Link>. FiscaLLM is free, MIT and self-hostable —
        the metering layer does not need to be another subscription on top of the model bill.
      </p>
    </GuideShell>
  );
}
