# fiscallm

Make sure every user of your AI app or website pays for their AI. Limit AI usage by subscription plan, and see what each user costs you in AI against what they pay. Free and open source (MIT).

Pricing a new app? The free [pricing planner](https://fiscallm.com/pricing-planner) gives the margin per plan, what a heavy user costs, a monthly AI limit per plan and the free tier you can afford, before you write any code.

## SDK

Limit AI usage by subscription plan, and track the AI cost of each user of your app against their subscription revenue from RevenueCat, Stripe or any billing system.
Zero dependencies. Runs on Node 20+, Cloudflare Workers, Vercel, Supabase Edge Functions (Deno), Bun and Firebase.

The SDK never sits in the path of your AI calls: it reports token counts in the background, never throws, and gives up after one retry. Prompts and responses are never sent.

```sh
npm install fiscallm
```

```ts
import { createMeter } from "fiscallm";

const meter = createMeter({
  apiKey: process.env.FISCALLM_KEY,
  // Optional: send after your response. Workers: ctx.waitUntil.bind(ctx)
  waitUntil,
});

// userId: the same ID your billing knows the user by (RevenueCat app user ID,
// or metadata.user_id on the Stripe subscription).
const res = await openai.chat.completions.create({ model, messages });
meter.trackOpenAI(res, { userId, feature: "chat" });

meter.trackAnthropic(message, { userId });
meter.trackGemini(result, { userId });

// Streams: chunks pass through unchanged.
const stream = meter.trackStream(
  await openai.chat.completions.create({ model, messages, stream: true, stream_options: { include_usage: true } }),
  { userId },
);

// Raw provider fetch streamed straight to the app (e.g. a Worker proxy):
return meter.trackSSE(await fetch(providerUrl, init), { userId });

// Priced per unit (FiscaLLM knows the price): minutes, seconds, characters, images
meter.track({ userId, provider: "openai", model: "whisper-1", units: 12.5, unit: "minute" });
meter.track({ userId, provider: "google", model: "veo-3.1-fast-generate-preview", units: 8, unit: "second", variant: "1080p" });

// Anything else: the exact cost
meter.track({ userId, provider: "fal", model: "flux", costUsd: 0.04 });

// Not on RevenueCat or Stripe? Report payments yourself:
meter.trackRevenue({ id: invoice.id, userId, type: "renewal", amountUsd: 9.99, feePct: 0.15 });

// Pay-per-job apps (credits held, then charged or returned): tag the job's
// calls, report the outcome, and the Jobs page shows the cost of refunded
// or never-resolved jobs per user. Track a failed job's cost too if the
// provider still billed it.
meter.trackJob({ jobId, userId, status: "pending" });
meter.track({ userId, provider: "fal", model: "veo-3", units: 15, unit: "second", jobId });
meter.trackJob({ jobId, userId, status: "captured" }); // or "refunded"

// Serverless without waitUntil (e.g. Firebase): before returning
await meter.flush();
```

## Limits by plan

Give each plan its own AI allowance on the app's Limits page (for example `free`: 10 AI calls a day; `pro_monthly`: 1,000,000 tokens a day; `paid`: $8 of AI a month). FiscaLLM knows each user's plan from RevenueCat or Stripe. Ask before each AI call:

```ts
const { allow, plan, limits } = await meter.check(userId);
if (!allow) return respond(402, { paywall: true, plan, resetsAt: limits?.[0]?.resetsAt });

const res = await openai.chat.completions.create({ model, messages });
meter.trackOpenAI(res, { userId });
return { reply, remaining: limits?.[0]?.remaining }; // "3 left today"
```

Each entry of `limits` has `period` (`"day"`, `"month"` or `"total"`), `unit` (`"requests"`, `"tokens"` or `"usd"`), `limit`, `used`, `remaining` and `resetsAt` — so a 1M tokens/day cap shows up as `{ period: "day", unit: "tokens", limit: 1000000, used: 812340, remaining: 187660, resetsAt: "…" }`. Your own plan names: `meter.check(userId, { plan: "team" })`. The answer is cached for 5 seconds, and each tracked call is counted against it at once. [Docs](https://fiscallm.com/docs#plan-limits)

## Credits

Credits let a user keep going past their plan limit: the limit is used first, and credits are spent only on the overflow, at 1 credit = 1,000 tokens by default. Sell top-ups, or give credits away as a promo:

```ts
// After a top-up purchase (or a promo): grant once, even if the webhook
// is redelivered — retries with the same idempotencyKey are ignored.
const status = await meter.grantCredits(userId, {
  credits: 500, // 500,000 overflow tokens
  bucket: "purchased", // or "promo" for credits you give away
  idempotencyKey: invoice.id,
});

// Show the balance in your app:
const balance = await meter.balance(userId);
if (balance?.enabled) show(`${balance.balance} credits left`);
```

Both answer with the credit status (`enabled`, `balance`, `tokensPerCredit`, `coveringOverflow`, and `buckets: { promo, purchased }`), and with `null` when FiscaLLM cannot be reached — retry a grant with the same `idempotencyKey` and it cannot grant twice. `balance` answers `enabled: false` when credits are not enabled for the app.

`check()` carries the same status as `credits` (`null` when credits are not enabled), so one call tells you everything before an AI call:

```ts
const { allow, limits, credits } = await meter.check(userId);
if (!allow) return respond(402, { paywall: true, topUp: true });
if (credits?.coveringOverflow) show(`Using credits: ${credits.balance} left`);
```

## Self-hosted models (vLLM, Ollama, Qwen, Llama)

Running Qwen or Llama on your own GPU? There is no list price to look up, and none is needed: the tokens still count against each user's plan limit and credits, so one user cannot burn the whole GPU. vLLM and Ollama both speak the OpenAI Chat Completions shape — check first, then report the usage from the response:

```ts
// Plan "pro_monthly" = 1,000,000 tokens/day, set on the app's Limits page.
const { allow, limits } = await meter.check(userId);
if (!allow) return respond(402, { paywall: true, topUp: true, resetsAt: limits?.[0]?.resetsAt });

// vLLM (vllm serve Qwen/Qwen3-32B)
const res = await fetch("http://localhost:8000/v1/chat/completions", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ model: "Qwen/Qwen3-32B", messages }),
});
const data = await res.json();
meter.trackOpenAICompatible(data, { userId, provider: "vllm", feature: "chat" });

// Ollama is the same call at http://localhost:11434/v1/chat/completions
// with model "qwen3:32b" and provider: "ollama".
```

`trackOpenAICompatible` reads `usage.prompt_tokens` / `completion_tokens` and `usage.prompt_tokens_details.cached_tokens`; the provider defaults to `"self-hosted"` if you do not name the runtime. The 1M tokens/day cap then shows up in `check()` as `limits: [{ period: "day", unit: "tokens", limit: 1000000, used: 812340, remaining: 187660, resetsAt: "…" }]`, and past it the user is refused — or covered by credits, if you sell them (below).

If your runtime hands you the counts some other way (its own metrics, a tokenizer), report them directly. No `costUsd` is needed; pass one only if you know your GPU cost per call:

```ts
meter.trackTokens({ userId, model: "qwen3-32b", inputTokens: 1200, outputTokens: 300, feature: "chat" });
// provider defaults to "self-hosted"; add provider: "ollama", cachedTokens, costUsd, jobId as needed
```

## Wrapping Claude or Codex in your own SaaS

Selling access to Claude or Codex under your own subscription? The same check/track pair caps each subscriber, so a $20 plan cannot quietly spend $200 of API:

```ts
const { allow, limits } = await meter.check(userId); // e.g. pro = 1,000,000 tokens/day
if (!allow) return respond(402, { paywall: true, resetsAt: limits?.[0]?.resetsAt });

// Claude:
const message = await anthropic.messages.create({ model: "claude-sonnet-4-5", max_tokens: 1024, messages });
meter.trackAnthropic(message, { userId, feature: "chat" });

// Codex / OpenAI:
const res = await openai.responses.create({ model: "gpt-5-codex", input: prompt });
meter.trackOpenAICompatible(res, { userId, provider: "openai", feature: "code" });
```

## Sell plans and credits without RevenueCat or Stripe

With your own checkout — Lemon Squeezy, Paddle, a bank transfer, a manual invoice — tell FiscaLLM the plan yourself when the user pays. Define the same plan names and limits on the app's Limits page (for example `free`: 50,000 tokens/day, `pro`: 1,000,000 tokens/day), then:

```ts
// On payment / renewal:
const ok = await meter.setPlan(userId, "pro", { expiresAt: periodEnd }); // boolean; retry if false
// On a top-up purchase: credits cover tokens past the plan limit.
await meter.grantCredits(userId, { credits: 500, bucket: "purchased", idempotencyKey: payment.id });

// On cancellation or downgrade:
await meter.setPlan(userId, "free");
```

After `expiresAt` the plan no longer applies, so renewals just call `setPlan` again with the new end date. From then on `check()` enforces that plan's cap and `balance()` shows the credits — no RevenueCat or Stripe account involved.

## Prices without a network call

The price table FiscaLLM uses (OpenAI, Anthropic and Google list prices, USD per million tokens) is in the package:

```ts
import { estimateCost, listPrices, priceOf } from "fiscallm/prices";

priceOf("gpt-4o"); // { provider: "openai", model: "gpt-4o", input: 2.5, cached: 1.25, output: 10, … }
estimateCost({ model: "claude-sonnet-4-5", inputTokens: 12_000, outputTokens: 800, cachedTokens: 10_000 })?.costUsd;
listPrices(); // every current text model, cheapest input first
```

`inputTokens` is the whole prompt, including cached tokens. `"openai/gpt-4o"` and dated snapshots match too; an unknown model returns `undefined` or `null`. The table is as current as the version you installed (`PRICES_CHECKED` is the date of the last audit); for prices that are always current, call the free [pricing API](https://fiscallm.com/llm-pricing/api).

OpenAI-compatible APIs work with `trackOpenAICompatible(res, { userId, provider: "groq" })` (see "Self-hosted models" above).

## Command line

What Claude Code and Codex CLI cost you, from the logs they already keep on your machine. No account, no key, and nothing is sent anywhere.

```sh
npx fiscallm                 # last 30 days: by tool, model, project and day
npx fiscallm --by day --days 7
npx fiscallm --by project --json
```

It reads `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) and `~/.codex/sessions` (or `$CODEX_HOME/sessions`) and prices each model call with the table in `fiscallm/prices`. Costs are at API list prices: on a Pro, Max or ChatGPT plan you pay the subscription, so read them as what the usage would cost on the API. Calls to a model that is not in the table are listed as unpriced, not guessed. For a whole team across Claude Code, Codex, Gemini CLI, Cursor and the OpenAI and Anthropic APIs, see [fiscallm.com](https://fiscallm.com).
