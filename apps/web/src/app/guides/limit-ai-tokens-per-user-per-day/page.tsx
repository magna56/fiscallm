import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";

const TITLE = "How to limit AI tokens per user per day (and sell credits past the cap)";
const PATH = "/guides/limit-ai-tokens-per-user-per-day";
const DESCRIPTION =
  "Stop users using more than 1M tokens a day: set a per-user token cap by plan, check it before each AI call, and let heavy users buy credit top-ups (RevenueCat, Stripe or API) instead of hitting a hard paywall.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: [
    "limit AI tokens per user per day",
    "stop users using too many tokens",
    "per user token limit AI app",
    "1 million tokens per day limit",
    "sell AI credits top-ups RevenueCat",
    "AI credit top-up consumable",
    "token quota per user",
    "AI usage cap with credits",
  ],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const FAQ: [string, string][] = [
  [
    "How do I stop a user from using more than 1M tokens a day?",
    "Count tokens per user per UTC day on your backend (input + output + cached + cache-write), and check the count before each AI call. At 1,000,000 tokens, refuse the call or offer a top-up. With FiscaLLM you set the cap per plan on the Limits & credits page and call meter.check(userId) before the call; it returns allow, the tokens limit with used/remaining, and the credit balance.",
  ],
  [
    "Should the cap be tokens, requests, or dollars?",
    "Tokens if your users understand tokens or your cost is roughly proportional to them; dollars if model prices vary a lot between calls; requests if every action costs about the same. FiscaLLM supports all three per plan, per day, month or in total, and refuses at the first one reached.",
  ],
  [
    "How do credit top-ups work with a token cap?",
    "The cap covers normal use. Past it, the user buys credits (1 credit = 1,000 tokens by default, configurable) and keeps going: check() allows them while the balance is above zero, and only the overflow tokens past the cap are debited. Tokens inside the cap never touch the balance, so a top-up is not spent on usage the plan already paid for.",
  ],
  [
    "How do I sell the credits?",
    "Sell a consumable in RevenueCat or a one-time payment in Stripe, and map that product to the credits it grants (for example credits_500 grants 500). Purchases grant automatically and refunds reverse the grant. Selling elsewhere, grant with meter.grantCredits(userId, { credits, idempotencyKey }) or POST /v1/credits/grant.",
  ],
  [
    "Can a user blow past the cap with parallel calls?",
    "Slightly. Checks are cached for a few seconds and usage counts once the call is tracked, so calls made at the same moment can pass the cap by a little, and the credit balance can go slightly negative from in-flight calls. That is the right trade for a fast check; a per-user budget marked Block still wins over credits as a hard ceiling.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> give each plan a token allowance — 1,000,000 tokens a day is a sane starting cap — check it on your backend
        before every AI call, and when a user reaches it, sell them credits instead of showing a dead end. Credits cover only the overflow past
        the cap (1 credit = 1,000 tokens by default), so heavy users pay for heavy use and nobody is hard-blocked mid-task. This guide shows the
        setup with <Link href="/credits">FiscaLLM credits</Link>, and what building it yourself involves.
      </p>

      <h2 id="why">Why a token cap, and why 1M a day</h2>
      <p>
        A request limit treats a 200-token reply and a 200,000-token document job as the same thing. A dollar limit is exact but hard to explain
        to users. A token cap sits in between: it bounds your cost, users who build with AI already think in tokens, and &quot;1M tokens a
        day&quot; is a number you can put on a pricing page.
      </p>
      <p>
        Pick the cap from your own usage, not from a blog post: look at tokens per user per day, find where normal use ends and the expensive
        tail starts, and cap a little above normal. If you have no data yet, start at 1M tokens a day on free, more on paid, and watch who hits
        it. The users at the cap are your best top-up buyers — they are telling you the product is worth more to them.
      </p>

      <h2 id="setup">Set it up: cap, credits, top-up product</h2>
      <ol>
        <li>
          <strong>Set the cap per plan.</strong> In FiscaLLM, open your app&apos;s <strong>Limits &amp; credits</strong> page and add a limit:
          plan <code>free</code> (or <code>trial</code>, <code>paid</code>, or a product ID), period <code>a day</code>, tokens{" "}
          <code>1000000</code>. FiscaLLM knows each user&apos;s plan from RevenueCat or Stripe; a user with no purchase is free. Days are UTC.
        </li>
        <li>
          <strong>Turn credits on.</strong> Same page: credits on, tokens per credit (default 1,000, so 500 credits = 500,000 extra tokens),
          overflow cover on.
        </li>
        <li>
          <strong>Map the top-up product.</strong> Create a consumable in RevenueCat (for example <code>credits_500</code>) or a one-time price
          in Stripe, and map it to the credits it grants. A purchase grants the credits automatically; a refund reverses them.
        </li>
        <li>
          <strong>Check before each AI call</strong> in your backend, and keep tracking usage after it. That is the whole integration:
        </li>
      </ol>
      <pre>{`const { allow, limits, credits } = await meter.check(userId);
if (!allow) {
  // At the 1M-token cap and out of credits: show the top-up offer.
  return Response.json(
    { paywall: true, resetsAt: limits[0]?.resetsAt, credits: credits?.balance ?? 0 },
    { status: 402 },
  );
}

const reply = await openai.chat.completions.create({ ... });
meter.trackOpenAI(reply, { userId });   // counts tokens; overflow debits credits

return { reply, remaining: limits[0]?.remaining, credits: credits?.balance };`}</pre>
      <p>
        <code>limits</code> carries one entry per limit that applies — for a token cap, <code>unit: &quot;tokens&quot;</code> with{" "}
        <code>limit</code>, <code>used</code>, <code>remaining</code> and <code>resetsAt</code>, so your app can show &quot;182,000 tokens left
        today&quot;. <code>credits</code> carries <code>balance</code>, <code>tokensPerCredit</code> and <code>coveringOverflow</code> (true
        when credits are what is letting this user through past the cap), or <code>null</code> when credits are off. Python is the same shape:{" "}
        <code>r = meter.check(user_id)</code>, then <code>r.allow</code>, <code>r.limits[0].remaining</code>, <code>r.credits.balance</code>.
      </p>
      <p>
        Selling top-ups outside RevenueCat or Stripe, or running a promo? Grant directly, with an idempotency key so a retry cannot grant
        twice:
      </p>
      <pre>{`await meter.grantCredits(userId, { credits: 500, idempotencyKey: orderId });
const status = await meter.balance(userId);   // { enabled, balance, tokensPerCredit, ... }`}</pre>

      <h2 id="pricing">Pricing the top-up</h2>
      <p>
        Price credits from your cost per token, not from vibes. Work out what 1,000 tokens cost you on the models heavy users actually call,
        add the store fee (15–30% on mobile) and your margin, and set the pack price above that. A 500-credit pack at 1 credit = 1,000 tokens
        is 500,000 tokens — half a day at the cap — which is a natural &quot;keep going today&quot; purchase. If your models differ wildly in
        price, either set tokens per credit from the expensive model or cap in dollars instead; see{" "}
        <Link href="/guides/credits-vs-subscription-ai-app">credits or subscription</Link> and the{" "}
        <Link href="/pricing-planner">free pricing planner</Link>.
      </p>

      <h2 id="diy">Building it yourself vs using FiscaLLM</h2>
      <p>The pieces are simple; the edges are where the time goes:</p>
      <table>
        <thead>
          <tr>
            <th>Piece</th>
            <th>Yourself</th>
            <th>FiscaLLM</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Token counting per user/day</td>
            <td>Rollup table, UTC boundaries, alias IDs</td>
            <td>Counted from tracked calls (input + output + cached + cache-write)</td>
          </tr>
          <tr>
            <td>Plan from billing</td>
            <td>RevenueCat/Stripe webhooks, trials, renewals, grace</td>
            <td>Known from your RevenueCat or Stripe connection</td>
          </tr>
          <tr>
            <td>Credit ledger</td>
            <td>Append-only ledger, idempotent grants, refund reversal</td>
            <td>Built in; promo credits burn before purchased</td>
          </tr>
          <tr>
            <td>Overflow debit</td>
            <td>Debit only past the cap, batch retries, parallel calls</td>
            <td>Debited at ingest; retries cannot double-debit</td>
          </tr>
          <tr>
            <td>Hard ceiling</td>
            <td>Separate budget check that credits cannot override</td>
            <td>A budget marked Block still wins over credits</td>
          </tr>
        </tbody>
      </table>
      <p>
        Hosted tools in this space exist too — Orlune, for example, sells RevenueCat allowances and credit top-ups as a hosted service, with
        revenue sync on a paid plan. FiscaLLM is free, MIT-licensed and self-hostable, covers Stripe as well as RevenueCat, and the same check
        call also reports margin per user, so you can see whether the cap and the pack price are actually making money. Details on the{" "}
        <Link href="/credits">credits page</Link> and the <Link href="/compare">comparison</Link>.
      </p>

      <h2 id="edges">Edges to decide before you ship</h2>
      <ul>
        <li>
          <strong>What the limit screen says.</strong> Show tokens left, when the cap resets, the credit balance, and one button to buy more.
          See <Link href="/guides/ai-app-user-hits-limit">what should happen when a user hits their AI limit</Link>.
        </li>
        <li>
          <strong>Failed generations.</strong> If a job fails after burning tokens, decide whether those tokens count. See{" "}
          <Link href="/guides/refund-credits-failed-ai-generation">charging credits for failed generations</Link>.
        </li>
        <li>
          <strong>Free-tier abuse.</strong> A per-user cap does not stop one person with fifty accounts. Pair it with a small free allowance
          and a spending ceiling: <Link href="/guides/stop-free-tier-abuse-ai-app">stopping free-tier abuse</Link>.
        </li>
        <li>
          <strong>Runaway loops.</strong> A cap checked before each call stops a loop at 1M tokens; a budget marked Block stops it in dollars
          even if the user has credits. See <Link href="/guides/stop-runaway-ai-api-costs">stopping runaway AI costs</Link>.
        </li>
      </ul>

      <h2 id="next">Next steps</h2>
      <p>
        Set the cap and credits on the <Link href="/credits">credits page</Link> walkthrough, read the{" "}
        <Link href="/docs#credits">credits docs</Link>, and dry-run the cap against your last 30 days of real usage on the Limits page before
        you enforce it — it shows who would have been stopped and what it would have saved. More on allowances in{" "}
        <Link href="/guides/ai-usage-limits-by-plan">AI usage limits by plan</Link>.
      </p>
    </GuideShell>
  );
}
