import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";

const TITLE = "How to meter a self-hosted LLM per user (Qwen on vLLM or Ollama)";
const PATH = "/guides/meter-self-hosted-llm-per-user";
const DESCRIPTION =
  "Running Qwen or another open model on your own GPU? Meter tokens per user, price the model from your GPU cost in $/1M tokens, cap each plan (for example 1M tokens a day) and sell credits past the cap. No RevenueCat or Stripe needed.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: [
    "meter self-hosted LLM per user",
    "Qwen vLLM per user token limit",
    "Ollama usage per user",
    "self-hosted LLM cost per user",
    "GPU cost per million tokens",
    "per user quota vLLM",
    "charge users for self-hosted LLM",
    "open model usage metering",
  ],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const FAQ: [string, string][] = [
  [
    "How do I meter a self-hosted Qwen model per user?",
    "Report the token counts from each response with the user who made the call: meter.trackTokens({ userId, model, inputTokens, outputTokens }) if you read usage yourself, or meter.trackOpenAICompatible(res, { userId }) for an OpenAI-compatible endpoint such as vLLM or Ollama. The provider defaults to self-hosted. Only the model name and counts are sent, never prompts or answers.",
  ],
  [
    "What does a self-hosted model cost per million tokens?",
    "Divide what the box costs per hour (rental, or purchase amortised plus power and hosting) by the tokens it sustains per hour at realistic load. A box that costs $1.80 an hour all-in and sustains 1,800 tokens a second serves about 6.5M tokens an hour, so roughly $0.28 per 1M tokens. Set that as the model's price in FiscaLLM (dashboard Settings → Model prices, or POST /v1/model-prices) and every user's cost is priced from it.",
  ],
  [
    "Do I need RevenueCat or Stripe to cap users?",
    "No. Set each user's plan yourself with meter.setPlan(userId, \"pro\") or POST /v1/users/plan, add a limit per plan (for example 1,000,000 tokens a day on free), and call meter.check(userId) before each request. RevenueCat and Stripe are only needed if you want margin against subscription revenue joined automatically.",
  ],
  [
    "How do users buy more when they hit the cap?",
    "Sell credits through whatever checkout you already have and grant them with meter.grantCredits(userId, { credits, idempotencyKey }) using your order ID as the key. 1 credit = 1,000 tokens by default, credits are spent only on overflow past the cap, and check() lets the user through while the balance is above zero.",
  ],
  [
    "Does metering slow down or sit in front of my model?",
    "No proxy and no extra hop: your backend calls vLLM or Ollama exactly as before, and reports counts afterwards in the background. check() is one cached call before the request, and it fails open if FiscaLLM is unreachable, so metering never takes your model down.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> a self-hosted model has no per-token invoice, but it is not free — one user can keep your GPU busy all day
        while everyone else queues. Meter tokens per user, price the model from your GPU cost, give each plan a cap (1,000,000 tokens a day is a
        sane start), and sell credits past it. No RevenueCat, no Stripe, no proxy in front of vLLM or Ollama. This guide uses Qwen as the example;
        any open model works the same way.
      </p>

      <h2 id="track">1. Report tokens per user</h2>
      <p>
        vLLM and Ollama both speak the OpenAI API, so if your backend already gets an OpenAI-shaped response, one line after the call is the whole
        integration. FiscaLLM reads only the model name and the token counts from it:
      </p>
      <pre>{`import OpenAI from "openai";
import { createMeter } from "fiscallm";

const meter = createMeter({ apiKey: process.env.FISCALLM_KEY });
const qwen = new OpenAI({ baseURL: "http://localhost:8000/v1", apiKey: "not-needed" }); // vLLM
// Ollama: baseURL "http://localhost:11434/v1"

const res = await qwen.chat.completions.create({
  model: "Qwen/Qwen3-32B",
  messages,
});
meter.trackOpenAICompatible(res, { userId });   // provider defaults to "self-hosted"`}</pre>
      <p>
        Not using an OpenAI-shaped client — raw HTTP, a queue worker, your own serving code? Report the counts directly. This is also the shape to
        use when the numbers come from your server&apos;s own logs rather than a response object:
      </p>
      <pre>{`meter.trackTokens({
  userId,
  model: "Qwen/Qwen3-32B",
  inputTokens: usage.prompt_tokens,
  outputTokens: usage.completion_tokens,
});   // provider defaults to "self-hosted"; pass provider: "vllm" if you run several stacks

# Python (pip install fiscallm)
meter.track_tokens(user_id=user_id, model="Qwen/Qwen3-32B",
                   input_tokens=usage.prompt_tokens, output_tokens=usage.completion_tokens)
# or, with an OpenAI-shaped response:
meter.track_openai_compatible(res, user_id=user_id)`}</pre>
      <p>
        Streaming works too: ask for usage in the stream (<code>stream_options: {"{ include_usage: true }"}</code> on vLLM) and wrap it with{" "}
        <code>meter.trackStream(...)</code>, or read the final usage chunk yourself and call <code>trackTokens</code>. Full reference in the{" "}
        <Link href="/docs#any-model">docs</Link>.
      </p>

      <h2 id="price">2. Price the model from your GPU cost</h2>
      <p>
        A hosted API gives you a price per million tokens. Self-hosting, you derive it: what the box costs per hour, divided by the tokens it
        actually sustains per hour under your real load (not the benchmark peak — measure at the concurrency and context lengths your users
        produce).
      </p>
      <pre>{`$/1M tokens = hourly cost / (sustained tokens per second x 3600 / 1,000,000)

Example: $1.80/hour all-in (rental, or card amortised + power + hosting),
         1,800 tokens/second sustained
         = 6.48M tokens/hour
         = about $0.28 per 1M tokens`}</pre>
      <p>
        Set that price once, in the dashboard under <strong>Settings → Model prices</strong> (provider <code>self-hosted</code>, your model name,
        input and output $/1M), or through the API:
      </p>
      <pre>{`POST https://fiscallm.com/api/v1/model-prices
Authorization: Bearer <FISCALLM_KEY>
{ "provider": "self-hosted", "model": "Qwen/Qwen3-32B",
  "inputPerMtok": 0.28, "outputPerMtok": 0.28 }`}</pre>
      <p>
        Start with the same blended rate for input and output. Split them only if you have evidence output is scarcer — decode is usually the
        bottleneck, so an output-heavy price (say $0.10 in / $0.60 out at the same blended cost) discourages the calls that actually fill the GPU.
        From then on, every user&apos;s usage is priced in dollars as well as tokens, so &quot;who costs me the GPU?&quot; has an answer, and a
        dollar budget marked Block works as a hard ceiling. Revisit the number when you change hardware or batching; prices apply to events
        received from then on.
      </p>

      <h2 id="cap">3. Cap each plan, without a billing system</h2>
      <p>
        You know who your users are and what they are on — tell FiscaLLM the plan yourself, whenever it changes (signup, upgrade, a comp for a
        friend). No RevenueCat or Stripe connection is involved:
      </p>
      <pre>{`await meter.setPlan(userId, "pro");        // or "free", "team", your own names
// without the SDK: POST /api/v1/users/plan  { "userId": "...", "plan": "pro" }`}</pre>
      <p>
        Then add a limit per plan on the <strong>Limits &amp; credits</strong> page — for example <code>free</code>: 1,000,000 tokens a day,{" "}
        <code>pro</code>: 10,000,000 — and ask before each request:
      </p>
      <pre>{`const { allow, limits, credits } = await meter.check(userId);
if (!allow) {
  // At the cap and out of credits: show the top-up offer, not a dead end.
  return Response.json(
    { paywall: true, resetsAt: limits[0]?.resetsAt, balance: credits?.balance ?? 0 },
    { status: 402 },
  );
}

const res = await qwen.chat.completions.create({ model: "Qwen/Qwen3-32B", messages });
meter.trackOpenAICompatible(res, { userId });

return { reply: res.choices[0].message, remaining: limits[0]?.remaining };`}</pre>
      <p>
        At $0.28 per 1M tokens, a 1M-token daily cap bounds one free user to about $0.28 of GPU a day — and, more importantly, bounds how much of
        the queue they can occupy. Pick your cap from your own usage distribution, as in{" "}
        <Link href="/guides/limit-ai-tokens-per-user-per-day">limiting tokens per user per day</Link>, and dry-run it against the last 30 days on
        the Limits page before enforcing.
      </p>

      <h2 id="credits">4. Sell credits past the cap, with your own checkout</h2>
      <p>
        The users at the cap are the ones who value the model most. Sell them a top-up through whatever you already use to take money — your own
        Stripe payment link, Lemon Squeezy, Paddle, even a manual invoice — and grant the credits from your payment webhook:
      </p>
      <pre>{`// in your checkout webhook, once payment is confirmed:
await meter.grantCredits(userId, { credits: 500, idempotencyKey: orderId });
// 1 credit = 1,000 tokens by default, so 500 credits = 500,000 extra tokens.
// The idempotency key (your order ID) makes webhook retries safe.`}</pre>
      <p>
        Credits are spent only on overflow past the cap, so a top-up is never burned on usage the plan already covered, and{" "}
        <code>check()</code> keeps allowing the user while the balance is above zero. Price the pack from your derived cost: 500,000 tokens at
        $0.28/1M costs you about $0.14 of GPU, so even a $2 pack is comfortably profitable — the constraint is what users will pay, not your cost.
        Details on the <Link href="/credits">credits page</Link>.
      </p>

      <h2 id="edges">Edges worth deciding</h2>
      <ul>
        <li>
          <strong>Queue fairness is not the same as a cap.</strong> A daily token cap stops one user eating the day; it does not stop fifty users
          arriving at once. Keep your server&apos;s concurrency limits, and use the cap for the economics.
        </li>
        <li>
          <strong>Many accounts, one person.</strong> A per-user cap does not stop account farming. Pair it with a small free allowance and
          verification: <Link href="/guides/stop-free-tier-abuse-ai-app">stopping free-tier abuse</Link>.
        </li>
        <li>
          <strong>Idle GPU.</strong> The derived $/1M rises when the box sits idle overnight. That is real cost, but pricing users on it can make
          the free tier look worse than it is; many people price on busy-hour throughput and treat idle time as fixed cost.
        </li>
        <li>
          <strong>Mixing hosted and self-hosted.</strong> Route free users to Qwen and paid users to a hosted model, or fall back to a hosted API
          when the GPU is saturated: both are tracked the same way, and cost per user stays comparable. See{" "}
          <Link href="/guides/cheaper-model-for-free-users">a cheaper model for free users</Link>.
        </li>
      </ul>

      <h2 id="next">Next steps</h2>
      <p>
        The <Link href="/docs#any-model">docs section on metering any model</Link> covers <code>trackTokens</code>, custom model prices and manual
        plans in full. If you also sell subscriptions through RevenueCat or Stripe, connect them and the same numbers become margin per user; if
        your product wraps a hosted model instead, see{" "}
        <Link href="/guides/saas-wrapper-claude-codex-metering">metering a SaaS wrapper around Claude or Codex</Link>. FiscaLLM itself is free, MIT
        and self-hostable, so the metering can run next to the model.
      </p>
    </GuideShell>
  );
}
