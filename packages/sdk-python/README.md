# fiscallm

Limit AI usage by subscription plan, and track the AI cost of each user of your app against their subscription revenue from RevenueCat, Stripe or any billing system. Zero dependencies, Python 3.9+.

The SDK never sits in the path of your AI calls: tracking only queues an event, a background thread sends batches, and it never raises. Prompts and responses are never sent, only token counts.

Pricing a new app? The free [pricing planner](https://fiscallm.com/pricing-planner) gives the margin per plan, what a heavy user costs, a monthly AI limit per plan and the free tier you can afford.

```sh
pip install fiscallm
```

```python
import os
from fiscallm import Meter

meter = Meter(api_key=os.environ["FISCALLM_KEY"])  # one per process

# user_id: the same ID your billing knows the user by (RevenueCat app user ID,
# or metadata.user_id on the Stripe subscription).
res = openai_client.chat.completions.create(model=model, messages=messages)
meter.track_openai(res, user_id=user_id, feature="chat")

meter.track_anthropic(message, user_id=user_id)
meter.track_gemini(result, user_id=user_id)

# Streams (sync or async): iterate the returned stream.
stream = meter.track_stream(
    openai_client.chat.completions.create(model=model, messages=messages, stream=True,
                                          stream_options={"include_usage": True}),
    user_id=user_id,
)

# Priced per unit (FiscaLLM knows the price): minutes, seconds, characters, images
meter.track(user_id=user_id, provider="openai", model="whisper-1", units=12.5, unit="minute")
meter.track(user_id=user_id, provider="google", model="veo-3.1-fast-generate-preview",
            units=8, unit="second", variant="1080p")

# Anything else: the exact cost
meter.track(user_id=user_id, provider="fal", model="flux-pro", cost_usd=0.05)

# Not on RevenueCat or Stripe? Report payments yourself:
meter.track_revenue(id=invoice_id, user_id=user_id, type="renewal", amount_usd=9.99, fee_pct=0.15)

# Pay-per-job apps (credits held, then charged or returned): tag the job's
# calls, report the outcome, and the Jobs page shows the cost of refunded
# or never-resolved jobs per user. Track a failed job's cost too if the
# provider still billed it.
meter.track_job(job_id=job_id, user_id=user_id, status="pending")
meter.track(user_id=user_id, provider="fal", model="veo-3", units=15, unit="second", job_id=job_id)
meter.track_job(job_id=job_id, user_id=user_id, status="captured")   # or "refunded"

# Serverless (AWS Lambda, Cloud Functions): before returning
meter.flush()          # or: await meter.aflush()
```

## Limits by plan

Give each plan its own AI allowance on the app's Limits page (for example `free`: 10 AI calls a day; `pro_monthly`: 1,000,000 tokens a day; `paid`: $8 of AI a month). FiscaLLM knows each user's plan from RevenueCat or Stripe. Ask before each AI call:

```python
r = meter.check(user_id)            # await meter.acheck(user_id) in async code
if not r.allow:
    return paywall(plan=r.plan, resets_at=r.limits[0].resets_at if r.limits else None)

res = client.chat.completions.create(model=model, messages=messages)
meter.track_openai(res, user_id=user_id)
remaining = r.limits[0].remaining - 1 if r.limits else None   # "3 left today"
```

Each entry of `r.limits` has `period` (`"day"`, `"month"` or `"total"`), `unit` (`"requests"`, `"tokens"` or `"usd"`), `limit`, `used`, `remaining` and `resets_at` — so a 1M tokens/day cap shows up as `CheckLimit(period="day", unit="tokens", limit=1000000, used=812340, remaining=187660, resets_at="…")`. Your own plan names: `meter.check(user_id, plan="team")`. The answer is cached for 5 seconds, and each tracked call is counted against it at once. [Docs](https://fiscallm.com/docs#plan-limits)

## Credits

Credits let a user keep going past their plan limit: the limit is used first, and credits are spent only on the overflow, at 1 credit = 1,000 tokens by default. Sell top-ups, or give credits away as a promo:

```python
# After a top-up purchase (or a promo): grant once, even if the webhook
# is redelivered — retries with the same idempotency_key are ignored.
status = meter.grant_credits(
    user_id,
    credits=500,            # 500,000 overflow tokens
    bucket="purchased",     # or "promo" for credits you give away
    idempotency_key=invoice_id,
)

# Show the balance in your app:
balance = meter.balance(user_id)        # await meter.abalance(user_id) in async code
if balance and balance.enabled:
    show(f"{balance.balance} credits left")
```

Both answer with a `CreditStatus` (`enabled`, `balance`, `tokens_per_credit`, `covering_overflow`, and `buckets` with `promo` and `purchased`), and with `None` when FiscaLLM cannot be reached — retry a grant with the same `idempotency_key` and it cannot grant twice. `balance` answers `enabled=False` when credits are not enabled for the app. Async versions: `abalance` and `agrant_credits`.

`check()` carries the same status as `r.credits` (`None` when credits are not enabled), so one call tells you everything before an AI call:

```python
r = meter.check(user_id)
if not r.allow:
    return paywall(top_up=True)
if r.credits and r.credits.covering_overflow:
    show(f"Using credits: {r.credits.balance} left")
```

OpenAI-compatible APIs work with `meter.track_openai(res, user_id=user_id, provider="groq")`.

Docs: https://fiscallm.com/docs
