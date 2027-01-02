# Changelog

All notable changes. Newest first. Dates are when the change went live on fiscallm.com.

## Unreleased
- **Quick setup recipes + skill highlights**: docs gain four 5-minute recipes (1M tokens/day cap + buy credits; self-hosted Qwen/vLLM/Ollama; Claude/Codex SaaS wrapper; no RevenueCat/Stripe own checkout) with TS+Python code, dashboard steps, verify checklist and common errors; skill.md opens with the same recipe table so a coding agent needs only your FISCALLM_KEY; MCP setup guide and llms.txt point at them.
- **Meter your users, whatever model you run**: self-hosted models (Qwen on vLLM/Ollama) and SaaS wrappers around Claude or Codex now meter per user with no RevenueCat or Stripe needed. TypeScript SDK 0.11.0 / Python 0.9.0 add `meter.trackTokens({ userId, model, inputTokens, outputTokens })` (provider defaults to `self-hosted`), `meter.trackOpenAICompatible(res, { userId })` for vLLM/Ollama/OpenAI/Codex, and `meter.setPlan(userId, "pro")`; `trackAnthropic` covers Claude wrappers. Custom model prices in $/1M tokens (price a self-hosted model from your GPU cost) via dashboard Settings → Model prices or `POST /v1/model-prices`; manual plans via `POST /v1/users/plan`. The existing 1,000,000-tokens-a-day cap and buyable credits (1 credit = 1,000 tokens, overflow only) work unchanged, with credits grantable from your own checkout via `meter.grantCredits`. New guides: [meter a self-hosted LLM per user](https://fiscallm.com/guides/meter-self-hosted-llm-per-user) and [metering a SaaS wrapper around Claude or Codex](https://fiscallm.com/guides/saas-wrapper-claude-codex-metering); homepage, /credits, docs, compare, llms.txt, skill.md and openapi.json updated.
- **New guide**: [How to limit AI tokens per user per day (and sell credits past the cap)](https://fiscallm.com/guides/limit-ai-tokens-per-user-per-day) Cap each plan at 1M tokens a day, check before each call, and sell credit top-ups via RevenueCat, Stripe or API.
- **Token limits and buyable credits**: cap a plan in tokens (for example 1,000,000 tokens a day per user) and sell credits — 1 credit = 1,000 tokens by default, configurable — that cover overflow past the cap, so users buy more instead of hitting a hard paywall. Grant via a mapped RevenueCat `NON_RENEWING_PURCHASE`, a Stripe one-time payment, `trackRevenue` with `oneTime`, or `POST /v1/credits/grant`; overflow tokens debit the balance at ingest and `meter.check()` returns `credits` (`enabled`, `balance`, `tokensPerCredit`, `coveringOverflow`). Credits cover overflow only, and a budget marked Block still wins. Free, MIT, self-hostable. [Details](https://fiscallm.com/credits)

## 2026-12-28
- **New guide**: [Should an AI app charge credits for failed generations?](https://fiscallm.com/guides/refund-credits-failed-ai-generation) Hold, capture and refund credits by job outcome, what failed jobs cost when the provider still bills them, and how to track them.

## 2026-12-25
- **Dry run of limits** on the Limits page: replay the last 30 or 90 days of real usage against your limits, saved or just typed in, and see the AI cost saved, who would have been stopped and when, and margin per plan before and after. Free, like everything else.
- **New demo** at [/demo](https://fiscallm.com/demo): plan price against what the store actually paid you for five typical users, and sliders that replay limits on a sample mobile app.
- **`npx fiscallm` 0.9.0**: prices Claude Opus 5.6 and Sonnet 5.6 (same list prices as 5.5), so their calls are no longer shown as unpriced; ends with a short "measured with fiscallm" line and a link to the repo.
- **Homepage and README**: the first screen leads with the live demo and a Star on GitHub button, with things you can check (MIT, no paid plans, npm downloads, MCP registry listing) instead of claims. The README starts with a 30-second try.
- **Sign-up source**: a first-party cookie remembers where a visitor first came from (campaign tags or referring site) and adds it to our own sign-up notice. See the privacy policy.

## 2026-12-21
- **New guide**: [What should happen when a user hits their AI limit?](https://fiscallm.com/guides/ai-app-user-hits-limit) What the limit screen should show, upgrade or top-up pack, and the lowest pack price that keeps your margin.

## 2026-12-14
- **New guide**: [How to stop people abusing your AI app's free tier with many accounts](https://fiscallm.com/guides/stop-free-tier-abuse-ai-app) What fake accounts cost, a small one-time grant, verification, backend limits and a spending ceiling for the free tier.

## 2026-12-07
- **New guide**: [Should an AI app sell a lifetime plan?](https://fiscallm.com/guides/lifetime-deal-ai-app) The lowest lifetime price from AI cost, years of use and the store fee, and the monthly limit that keeps it safe.

## 2026-11-30
- **New guide**: [Should free users get a cheaper AI model than paid users?](https://fiscallm.com/guides/cheaper-model-for-free-users) What a smaller model saves on the free tier, the quality tradeoff, and choosing the model by plan.

## 2026-11-27
- **New guide**: [Should your AI app let users bring their own API key?](https://fiscallm.com/guides/byok-vs-managed-ai-keys) Managed keys against BYOK, the price floor by usage, and offering both.
- **New guide**: [Should an AI app offer an annual plan?](https://fiscallm.com/guides/ai-app-annual-plan) The discount you can afford, margin per month at the store fee, why to keep a monthly AI limit, and what a refund costs.

## 2026-11-26
- **Five more guides**: [cost to run an AI chatbot app per user](https://fiscallm.com/guides/cost-to-run-ai-chatbot-app), [credits or subscription](https://fiscallm.com/guides/credits-vs-subscription-ai-app), [stopping one user from running up your bill](https://fiscallm.com/guides/stop-runaway-ai-api-costs), [what a free trial costs](https://fiscallm.com/guides/ai-app-free-trial-cost) and [7 ways to cut LLM cost per user](https://fiscallm.com/guides/cut-llm-cost-per-user).
- **Pages on pricing an AI app**: [How to price an AI app](https://fiscallm.com/guides/how-to-price-an-ai-app), [How many free AI messages you can afford](https://fiscallm.com/guides/ai-free-tier-limits), [Why unlimited AI plans lose money on heavy users](https://fiscallm.com/guides/unlimited-ai-plan-heavy-users), and a "how much to charge" page for each popular model at /pricing-planner/<model>.
- **SDKs** (npm 0.8.1, PyPI 0.7.1): descriptions and READMEs lead with apps that call AI and link the pricing planner. No code changes.
- **Pricing planner** ([/pricing-planner](https://fiscallm.com/pricing-planner)), free with no sign-up: pick a model, enter your plans and a free tier, and see the margin on each plan, what a heavy user costs, the lowest price for your target margin, a monthly AI limit per plan and the largest free tier you can afford. Runs in the browser; a shared link keeps the plan after the #.
- **The homepage is about apps that call AI again**: plan pricing before launch, then limits by plan and cost per user after. The AI coding cost page moved to [/for-teams](https://fiscallm.com/for-teams); /for-apps now redirects to the homepage.

## 2026-11-14
- **`npx fiscallm`** (package 0.8.0): what Claude Code and Codex CLI cost you, from the logs they already keep on your machine, by tool, model, project and day. No account and no network request. `--days N`, `--by day|model|project|tool`, `--json`. Priced with the SDK's price table at API list prices; models not in the table are shown as unpriced.
- **One message on the homepage**: free, open-source tools to know what your AI costs, in four parts: the command line tool, the team dashboard, cost per user for apps, and LLM prices. Cost per user and limits by plan moved to [/for-apps](https://fiscallm.com/for-apps).
- **Free, with no paid plans**: the roadmap no longer has a paid hosted tier.

## 2026-11-12
- **Sources: every AI tool on one page** (beta). The new Sources page lists each tool with its status and its settings, key filled in. **Codex CLI** (`[otel.exporter.otlp-http]` in `~/.codex/config.toml`) and **Gemini CLI** (`telemetry` in `~/.gemini/settings.json`) send their usage to `/api/v1/otel/v1/logs` like Claude Code, priced at API list prices. **Cursor** (team Admin API key), the **OpenAI API** (admin key: chat, embeddings, Whisper, text to speech) and the **Anthropic API** (Admin API key) are read once a day and on Sync now, the last 30 days on connect; keys are stored encrypted. **ElevenLabs**, **Perplexity** and other AI APIs work with one `meter.track` call. Events carry a `source`, and the overview shows cost by tool. The new sources are tested against each tool's published format, not yet against live accounts. Prices added for the Codex models and OpenAI embeddings. Each source is one file in `apps/api/src/sources`; see CONTRIBUTING.md to add one.

## 2026-11-11
- **Hosted limit raised** from 100,000 to 1,000,000 events per app per month, so a team's Claude Code usage fits. Self-hosted copies still have no limit.
- **Spend-only dashboard**: an app with no revenue connected, such as a team's Claude Code usage, now shows spend only: total cost, users, cost per user and cost per request on the Overview, and users by biggest spend. Revenue, margin and plan columns appear once revenue arrives. The Setup page shows the Claude Code settings with the app's key filled in.
- **The site now leads with Claude Code spend per developer and team.** Limits by plan and cost per user for AI products are unchanged and one section further down. The [Claude Code page](https://fiscallm.com/integrations/claude-code#anthropic) says plainly what Anthropic already gives each kind of team, and when FiscaLLM is not needed.
- **Limits by plan** (SDKs 0.7.0): give `free`, `trial` and `paid` plans, or a single product ID, their own AI allowance in AI calls or dollars, per day, per month (UTC) or in total. `meter.check(userId)` and `POST /api/v1/check` now also return `plan`, `productId`, `limitsFrom` and `limits` (`period`, `unit`, `limit`, `used`, `remaining`, `resetsAt`), so an app can show "3 left today" and open the paywall at zero. The plan comes from RevenueCat or Stripe (no record is `free`; a subscription counts as paid for a day past its end date so a late renewal does not drop a paying user), or pass `{ plan }` yourself. The SDKs count each tracked call against the remembered answer at once. The new **Limits** page sets the limits and lists users who are at one. Existing `check` callers are unaffected: with no limits set, the answer is as before. [Docs](https://fiscallm.com/docs#plan-limits), [guide](https://fiscallm.com/guides/ai-usage-limits-by-plan).
- **Claude Code spend per developer and team** (beta): point Claude Code's built-in OpenTelemetry logs export at `https://fiscallm.com/api/v1/otel/v1/logs` and each model call is stored with the developer (their email when signed in, or `fiscallm.user_id`), the model, the tokens and Claude Code's own cost figure. A team set with `OTEL_RESOURCE_ATTRIBUTES="team.id=..."` shows under "Cost by feature". Only `claude_code.api_request` events are read; every other event is dropped, and prompts are never stored. On subscription seats the cost is what the usage would cost at API prices, not your invoice. Claude Code only; checked against a real export from Claude Code 2.1. [Guide](https://fiscallm.com/integrations/claude-code).
- **Price table in the SDK** (TypeScript 0.7.0): `import { priceOf, estimateCost, listPrices } from "fiscallm/prices"` gives the list prices FiscaLLM uses and the cost of a call with no network request and no dependencies. It is as current as the installed version; the [pricing API](https://fiscallm.com/llm-pricing/api) is always current. Not in the Python package yet.

## 2026-11-10
- **OpenTelemetry**: point an OTLP/HTTP trace exporter at `https://fiscallm.com/api/v1/otel` with the ingest key in the `Authorization` header, and AI call spans that follow the GenAI semantic conventions (Vercel AI SDK, OpenLLMetry, OpenInference) become cost per user. No FiscaLLM SDK needed. JSON or protobuf, with or without gzip. The user comes from `user.id` on the span, a parent span or the resource. Tested end to end with AI SDK 7 and the official OTLP exporters. [Guide](https://fiscallm.com/integrations/opentelemetry), [Vercel AI SDK guide](https://fiscallm.com/integrations/vercel-ai-sdk).
- **LiteLLM**: a `generic_api` callback in the proxy config posts to `https://fiscallm.com/api/v1/litellm`. LiteLLM's own cost is stored as is; the user is the request's `user`. Tested with the open-source proxy 1.83.9. [Guide](https://fiscallm.com/integrations/litellm).
- **MCP server** at `https://fiscallm.com/api/mcp` (remote, Streamable HTTP, read-only). No key: `list_llm_prices`, `get_llm_price`, `estimate_llm_cost`, `compare_llm_costs`, `subscription_break_even`, `fiscallm_setup_guide`. With the app's key: `get_margin_overview`, `list_users_by_margin`, `get_plan_margins`, `get_cost_breakdown`. [Details](https://fiscallm.com/mcp).
- **LLM pricing API**, free and with no key: `GET /api/v1/prices`, `/api/v1/prices/<model>` and `/api/v1/estimate`. [Details](https://fiscallm.com/llm-pricing/api).
- **Read API**: `GET /api/v1/metrics/overview`, `/users`, `/plans` and `/breakdown` return the dashboard's numbers as JSON with the app's key. The HTTP API is described in [openapi.json](https://fiscallm.com/openapi.json).
- The `Authorization` header may carry the key with or without `Bearer`.

## 2026-11-07
- **SDKs 0.6.1**: README and package descriptions cover Stripe and other billing, not only RevenueCat. No code changes.
- **Vercel AI SDK example**: `examples/vercel-ai-sdk` reports usage from `generateText` and `streamText`. Thanks to [@virginiamwega2-svg](https://github.com/virginiamwega2-svg).

## 2026-11-02
- **Stripe is out of beta**: tested end to end against Stripe test clocks (trial, conversion, renewal, partial refund, lost disputes, cancellation). Saving a read-only key now gives Stripe's exact fee and counts payments in any currency your account settles in USD; lost disputes are subtracted like refunds. Fixed: tax on Stripe's newest API version (it moved to `total_taxes`) and test-clock payments dated in the simulated future.
- **Stripe history import**: paste a read-only Stripe restricted key on the Setup page to import the last 12 months of paid invoices, refunds, current trials and ended subscriptions. The key is used for the import only and never stored. An invoice is counted once whether it arrives by webhook or import, so re-running is safe.
- **Revenue CSV upload**: upload payments, renewals, refunds and trials from any billing system (Stripe, Paddle, Lemon Squeezy, a spreadsheet) as a CSV on the Setup page. Bad rows are reported by line number; re-uploading skips rows already stored.

## 2026-10-23
- **Connect RevenueCat**: one click on the Setup page. Approve access in RevenueCat and FiscaLLM adds its webhook to your project and imports your past subscribers, with nothing to copy or paste. Read-only for customer data; Disconnect removes the webhook and the tokens. Thanks to the RevenueCat team for the OAuth client. Self-hosted copies keep the manual setup unless they register their own client.
- **Caps that hold during an outage** (SDKs 0.6.0): if FiscaLLM is slow or down, `meter.check` keeps refusing a user it already refused, instead of letting them through. New `checkOnError: "deny"` (`check_on_error="deny"`) to fail closed for everyone, and `localLimit` (`local_limit=LocalLimit(...)`) to cap each user's calls, tokens or exact cost in your own process with no network call, which stops a runaway loop even when FiscaLLM is unreachable. Results now include `source`.
- **Jobs**: for apps that charge per job (credits held, then captured or returned). Tag AI calls with a `jobId` and report each job's status with `meter.trackJob({ jobId, userId, status })` (`track_job` in Python) or `POST /api/v1/jobs`. The new Jobs page shows the AI cost of refunded jobs and of jobs that never resolved, per user. SDKs 0.5.0.

## 2026-10-19
- **Spending caps**: mark a daily or 30-day per-user budget as Block, and call `meter.check(userId)` (TypeScript) or `meter.check(user_id)` (Python, `acheck` for async) before an AI call. It returns `allow: false` with a reason once the user reaches the amount, and fails open if FiscaLLM is slow or down. Also available as `POST /api/v1/check`. SDKs 0.4.0.
- **Slack alerts**: paste a Slack incoming-webhook URL as an alert's webhook.
- **Runaway-loop alert**: get alerted when one user uses more than N tokens in 5 minutes.

## 2026-10-18
- **Integrations page** listing what FiscaLLM connects to with a status for each, and the How it works page now covers Stripe, the monthly limit and the kill switch.
- **Accuracy**: audited the built-in prices against OpenAI, Anthropic and Google pricing pages (all matched), added eight legacy OpenAI models, and a per-model CSV export of Overview to compare with your provider. See ACCURACY.md.
- **Stripe connector (beta)**: connect Stripe from the Setup page (webhook + signing secret) to count paid invoices, trials, cancellations and refunds. USD only; what you keep is estimated with Stripe's standard fee.
- **Examples**: a sample-data script that fills the dashboard without any AI key, Next.js and FastAPI starting points, and a Deploy-with-Vercel button.
- **Sample data**: choose the number of users and history days, and use a seed to repeat the generated values. Thanks to [@yoreva-01](https://github.com/yoreva-01).
- **Tests** for streaming (`trackSSE`) edge cases: split JSON, comments, `[DONE]` and streams without usage. Thanks to [@Huang-404-Q](https://github.com/Huang-404-Q).
- **Kill switch** in both SDKs (0.3.2): set `FISCALLM_DISABLED=1`, or pass `disabled: true` / `disabled=True`, and the SDK does nothing at all.
- Public **roadmap** page and changelog page on the site.
- **CSV export** of the Users, Plans and Trials tables.
- New page: [What FiscaLLM covers and what it doesn't](https://fiscallm.com/coverage).
- Homepage dashboard preview is labelled "Sample data".
- Optional monthly event cap per app (`MONTHLY_EVENT_CAP`; the hosted service uses 100,000). Off by default for self-hosters.
- Email sender addresses are configurable (`EMAIL_FROM_ALERTS`, `EMAIL_FROM_REPORTS`).
- The project is open source (MIT) with a self-hosting guide, contributing guide and public roadmap.

## 2026-10-17
- Redesigned dashboard: sidebar, apps page, guided setup checklist.
- Public demo dashboard on sample data (`/demo`), engineering page (`/how-it-works`), and guides on tracking OpenAI and Anthropic cost per user and AI margin per user for RevenueCat apps.
- Sign-in links now point at fiscallm.com and work from any browser.
- Web analytics for public pages only (no cookies).

## 2026-10 (earlier)
- Revenue API for apps without RevenueCat (`trackRevenue` / `track_revenue`).
- Python SDK (0.3.0) and an AI setup skill.
- Budgets and alerts, weekly margin report by email, RevenueCat history import.
- Per-unit pricing for images, audio and video models.
- First version: ingest API, RevenueCat webhook, per-user, plan and trial margin dashboard, TypeScript SDK.
