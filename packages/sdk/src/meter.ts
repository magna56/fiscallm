import { fromAnthropic, fromGemini, fromOpenAI, fromOpenAICompatible, readSSE, StreamUsage, type Usage } from "./usage.js";

// Zero dependencies: fetch, timers and Web Crypto only, so the same code
// runs on Node 20+, Cloudflare Workers, Deno (Supabase), Bun and Vercel.


export interface TrackEvent {
  /** The RevenueCat app user ID of the person who made the request. */
  userId: string;
  /** "openai", "anthropic", "google", or any other name. */
  provider: string;
  model: string;
  /** Input tokens excluding cache reads and cache writes. */
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  cacheWriteTokens?: number;
  /**
   * Non-token usage, priced per unit by FiscaLLM: images, seconds of video,
   * minutes of audio, characters of speech. Use with `unit`.
   */
  units?: number;
  unit?: "image" | "second" | "minute" | "character";
  /** Picks a price variant, e.g. a resolution: "1080p", "4k", "2k". */
  variant?: string;
  /** Exact cost in USD; wins over FiscaLLM's prices. */
  costUsd?: number;
  /** Your own label, e.g. "chat" or "summary", to break cost down by. */
  feature?: string;
  /**
   * Your id for the job this call belongs to, e.g. a video render. Report
   * what happened to the user's payment with `trackJob`, and FiscaLLM shows
   * the cost of jobs the user was refunded for, or never charged.
   */
  jobId?: string;
  /** When the call happened. Defaults to now. */
  ts?: Date | string;
}

/**
 * What happened to the user's payment (or credits) for a job. Send it each
 * time the status changes; the newest report wins, and "pending" never
 * reopens a job already captured or refunded.
 */
export interface JobOutcome {
  /** The same `jobId` passed when tracking the job's AI calls. */
  jobId: string;
  userId: string;
  /**
   * pending: payment held, outcome not known yet (e.g. the provider timed out).
   * captured: the user was charged. refunded: the user got it back.
   */
  status: "pending" | "captured" | "refunded";
  /** When the status changed. Defaults to now. */
  ts?: Date | string;
}

/**
 * A payment from your own billing system (Stripe, App Store, Play), for
 * apps without RevenueCat. Retries with the same `id` are ignored.
 */
export interface RevenueEvent {
  /** Your unique id for this event, e.g. the payment or invoice id. */
  id: string;
  userId: string;
  type: "trial_started" | "purchase" | "renewal" | "refund" | "cancellation" | "expiration";
  productId?: string;
  /** Gross amount in USD; required for purchase, renewal and refund. */
  amountUsd?: number;
  /** What you keep after tax and fees; or give taxPct and feePct (0 to 1). */
  netUsd?: number;
  taxPct?: number;
  feePct?: number;
  /** When the paid or trial period ends; omit for one-time purchases. */
  periodEnd?: Date | string;
  isTrialConversion?: boolean;
  oneTime?: boolean;
  environment?: "production" | "sandbox";
  /** When it happened. Defaults to now. */
  ts?: Date | string;
}

export interface MeterOptions {
  apiKey: string | undefined;
  /**
   * Keeps the runtime alive until events are sent, so reporting happens
   * after your response. Workers: `ctx.waitUntil.bind(ctx)`. Vercel:
   * `waitUntil` from `@vercel/functions`. Supabase: `EdgeRuntime.waitUntil`.
   * Without it, call `await meter.flush()` before your function returns
   * on serverless platforms.
   */
  waitUntil?: (promise: Promise<unknown>) => void;
  endpoint?: string;
  /** Defaults to console. Pass `{ warn() {} }` to silence the SDK. */
  logger?: { warn: (message: string) => void };
  /**
   * Kill switch. When true the meter does nothing: nothing is queued or sent,
   * streams and responses pass through untouched. Defaults to true when the
   * environment variable FISCALLM_DISABLED is "1" or "true", so you can turn
   * reporting off without a deploy.
   */
  disabled?: boolean;
  /**
   * What `check()` answers when FiscaLLM cannot be reached: "allow" (default)
   * or "deny". Either way, a user FiscaLLM refused earlier stays refused until
   * it says otherwise.
   */
  checkOnError?: "allow" | "deny";
  /**
   * A per-user limit `check()` enforces in this process, with no network call,
   * from the events this meter has tracked. Catches a runaway loop even when
   * FiscaLLM is down. `costUsd` counts only events tracked with an exact cost.
   */
  localLimit?: LocalLimit;
}

export interface LocalLimit {
  /** AI calls per window. */
  requests?: number;
  /** Tokens (input, output, cache reads and writes) per window. */
  tokens?: number;
  /** Exact cost (`costUsd` on tracked events) per window. */
  costUsd?: number;
  /** Defaults to 300 (5 minutes). */
  windowSeconds?: number;
}

export interface TrackContext {
  userId: string;
  feature?: string;
  /** See `TrackEvent.jobId`. */
  jobId?: string;
  /** Name an OpenAI-compatible provider, e.g. "groq" or "openrouter". */
  provider?: string;
  /** Overrides the model read from the response. */
  model?: string;
}

/** One limit of the user's plan and what is left of it. */
export interface CheckLimit {
  /** UTC day, UTC calendar month, or a total that never resets. */
  period: "day" | "month" | "total";
  /** "requests" counts AI calls; "tokens" is AI tokens; "usd" is AI cost. */
  unit: "requests" | "tokens" | "usd";
  limit: number;
  used: number;
  /** Never below 0. Show it in your app: "3 messages left today". */
  remaining: number;
  /** When the count starts again (ISO time); null for "total". */
  resetsAt: string | null;
}

/**
 * A user's credit balance. Credits cover overflow only: the plan limit is
 * used first, and credits are spent on tokens past it (1 credit is 1,000
 * tokens unless you changed it). `check()` carries this as `credits` when
 * credits are enabled for the app, and `null` when they are not;
 * `meter.balance(userId)` answers with `enabled: false` instead.
 */
export interface CreditStatus {
  enabled: boolean;
  /** Credits left, promo and purchased together. */
  balance: number;
  /** How many overflow tokens one credit covers. */
  tokensPerCredit: number;
  /** True when the user is past their plan limit and credits are covering it. */
  coveringOverflow: boolean;
  buckets: {
    /** Credits you gave away. */
    promo: number;
    /** Credits the user paid for. */
    purchased: number;
  };
}

/** What `meter.grantCredits(userId, …)` gives the user. */
export interface GrantCreditsOptions {
  /** How many credits to add. */
  credits: number;
  /** "promo" (given away) or "purchased" (paid for). */
  bucket?: "promo" | "purchased";
  /**
   * Your id for this grant, e.g. the purchase or invoice id. Retries with
   * the same key are ignored, so a webhook redelivery cannot grant twice.
   */
  idempotencyKey: string;
}

/**
 * Token counts you already have, for a model FiscaLLM does not price: a
 * self-hosted Qwen/Llama on your own GPU, or any local runtime. No price is
 * needed — the tokens still count against plan limits (e.g. 1M tokens/day)
 * and credits. Pass `costUsd` only if you know your own per-call cost.
 */
export interface TrackTokensOptions {
  userId: string;
  model: string;
  /** Input tokens excluding cache reads and cache writes. */
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
  cacheWriteTokens?: number;
  /** Defaults to "self-hosted". */
  provider?: string;
  /** Your exact cost in USD, if you know it. Omit for unpriced tokens. */
  costUsd?: number;
  /** Your own label, e.g. "chat" or "summary", to break usage down by. */
  feature?: string;
  /** See `TrackEvent.jobId`. */
  jobId?: string;
}

/** Options for `meter.setPlan(userId, plan, …)`. */
export interface SetPlanOptions {
  /** When the plan stops applying. Omit for no expiry. */
  expiresAt?: Date | string;
}

/** The answer to `meter.check(userId)`. */
export interface CheckResult {
  /** False when the user reached a limit of their plan, or a budget you marked "Block" in Settings. */
  allow: boolean;
  /** Why the user is refused, e.g. "free plan limit reached (20 of 20 AI calls today)". */
  reason?: string;
  spentToday?: number;
  spent30d?: number;
  /** "free", "trial" or "paid" from RevenueCat or Stripe, or the plan you passed. */
  plan?: string;
  /** The user's product ID in RevenueCat or Stripe, if they have one. */
  productId?: string | null;
  /** The limits that apply to this user (set under "Limits by plan" in Settings); empty when none do. */
  limits?: CheckLimit[];
  /**
   * The user's credits, when credits are enabled for the app; `null` when
   * they are not. `coveringOverflow` is true when the plan limit is used up
   * and credits are what is letting the user through.
   */
  credits?: CreditStatus | null;
  /**
   * Where the answer came from: "server", "local" (the local limit),
   * "last-known" (FiscaLLM unreachable; the user was refused before) or
   * "unreachable" (FiscaLLM unreachable; `checkOnError` decided).
   */
  source?: "server" | "local" | "last-known" | "unreachable";
}

export interface Meter {
  /**
   * May this user make another AI call? Call it before the AI call and, on
   * `allow: false`, refuse, or switch to a cheaper model. The `localLimit` is
   * checked first, in process. If FiscaLLM is slow or down, a user it refused
   * before stays refused; anyone else gets `checkOnError` (allow by default).
   * Never rejects.
   *
   * With limits by plan set in Settings, the answer also has `plan` and
   * `limits` (what is left today, this month or in total). Pass `plan` when
   * your own database knows the user's plan better than RevenueCat or Stripe.
   */
  check(userId: string, options?: { plan?: string }): Promise<CheckResult>;
  /**
   * The user's credit balance, to show in your app ("120 credits left").
   * Answers with `enabled: false` when credits are not enabled for the app.
   * Never rejects; `null` when FiscaLLM cannot be reached.
   */
  balance(userId: string): Promise<CreditStatus | null>;
  /**
   * Adds credits to a user, e.g. after they buy a top-up or redeem a promo.
   * Answers with the new balance. Never rejects; `null` when the grant did
   * not go through — retry with the same `idempotencyKey` and it cannot
   * grant twice.
   */
  grantCredits(userId: string, options: GrantCreditsOptions): Promise<CreditStatus | null>;
  /**
   * Puts a user on a plan you sold yourself — no RevenueCat or Stripe needed.
   * The plan's limits (set under "Limits by plan" in Settings) then apply in
   * `check()`. Call it when they pay, upgrade or renew, with `expiresAt` for
   * when the paid period ends. Never rejects; `true` when FiscaLLM recorded
   * it, `false` when it did not go through — retry the same call.
   */
  setPlan(userId: string, plan: string, options?: SetPlanOptions): Promise<boolean>;
  /** Queues an event. Never throws and never waits on the network. */
  track(event: TrackEvent): void;
  /**
   * Queues token counts for a model FiscaLLM does not price, e.g. a
   * self-hosted Qwen. Provider defaults to "self-hosted" and no `costUsd`
   * is needed: the tokens count against plan limits and credits. Never throws.
   */
  trackTokens(event: TrackTokensOptions): void;
  /** Chat Completions or Responses API result, from the SDK or `res.json()`. */
  trackOpenAI(response: unknown, ctx: TrackContext): void;
  /**
   * An OpenAI-compatible result — vLLM, Ollama, llama.cpp, or your own
   * wrapper reselling OpenAI/Codex. Reads `usage.prompt_tokens` /
   * `completion_tokens` and `prompt_tokens_details.cached_tokens`.
   * Provider defaults to "self-hosted"; pass `ctx.provider` to name it
   * (e.g. "ollama", "vllm", "openai"). Never throws.
   */
  trackOpenAICompatible(response: unknown, ctx: TrackContext): void;
  /** Messages API result, from the SDK or `res.json()`. */
  trackAnthropic(response: unknown, ctx: TrackContext): void;
  /** generateContent result, from @google/genai or `res.json()`. */
  trackGemini(response: unknown, ctx: TrackContext): void;
  /**
   * Passes a streamed result through unchanged and tracks its usage when it
   * ends. Works for OpenAI, Anthropic and Gemini SDK streams. OpenAI Chat
   * Completions needs `stream_options: { include_usage: true }`.
   */
  trackStream<T>(stream: AsyncIterable<T>, ctx: TrackContext): AsyncIterable<T>;
  /**
   * For a raw provider `fetch` that streams server-sent events. Returns an
   * equivalent Response to pass on; usage is read from a copy of the body.
   */
  trackSSE(response: Response, ctx: TrackContext): Response;
  /** Reports a payment, for apps without RevenueCat. Sent right away, in the background. */
  trackRevenue(event: RevenueEvent): void;
  /** Reports a job's payment status. Sent right away, in the background. */
  trackJob(outcome: JobOutcome): void;
  /** Sends everything queued. Never rejects. */
  flush(): Promise<void>;
}

interface WireEvent {
  id: string;
  userId: string;
  ts: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  units?: number;
  unit?: string;
  variant?: string;
  costUsd?: number;
  feature?: string;
  jobId?: string;
}

const DEFAULT_ENDPOINT = "https://fiscallm.com/api/v1/events";
export const MAX_BATCH = 100;
const TIMEOUT_MS = 2000;
const RETRY_DELAY_MS = 250;
// check() waits this long at most before letting the call through, and
// remembers an answer briefly so a busy backend does not ask on every request.
const CHECK_TIMEOUT_MS = 1500;
const CHECK_CACHE_MS = 5000;
const CHECK_CACHE_MAX = 2000;
// Users the local limit keeps history for; the oldest is dropped past this.
const LOCAL_USERS_MAX = 10_000;
const LOCAL_WINDOW_S = 300;
// Batch window for events from one request when waitUntil is available.
const WAIT_UNTIL_DELAY_MS = 50;
// Batch window for long-running servers without waitUntil.
const INTERVAL_MS = 2000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const count = (n: number | undefined) =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;

/** A credit status from the wire; null when it is not well formed. */
function parseCreditStatus(data: unknown): CreditStatus | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Partial<CreditStatus>;
  const buckets = d.buckets as Partial<CreditStatus["buckets"]> | undefined;
  if (
    typeof d.enabled !== "boolean" ||
    typeof d.balance !== "number" ||
    typeof d.tokensPerCredit !== "number" ||
    typeof d.coveringOverflow !== "boolean" ||
    !buckets ||
    typeof buckets.promo !== "number" ||
    typeof buckets.purchased !== "number"
  ) {
    return null;
  }
  return {
    enabled: d.enabled,
    balance: d.balance,
    tokensPerCredit: d.tokensPerCredit,
    coveringOverflow: d.coveringOverflow,
    buckets: { promo: buckets.promo, purchased: buckets.purchased },
  };
}

const DISABLED_METER: Meter = {
  async check() {
    return { allow: true };
  },
  async balance() {
    return null;
  },
  async grantCredits() {
    return null;
  },
  async setPlan() {
    return false;
  },
  track() {},
  trackTokens() {},
  trackOpenAI() {},
  trackOpenAICompatible() {},
  trackAnthropic() {},
  trackGemini() {},
  trackStream: (stream) => stream,
  trackSSE: (response) => response,
  trackRevenue() {},
  trackJob() {},
  async flush() {},
};

function isDisabled(options: MeterOptions): boolean {
  if (options.disabled !== undefined) return options.disabled;
  try {
    const value = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.FISCALLM_DISABLED;
    return value === "1" || value?.toLowerCase() === "true";
  } catch {
    return false;
  }
}

export function createMeter(options: MeterOptions): Meter {
  if (isDisabled(options)) return DISABLED_METER;
  const endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
  const logger = options.logger ?? console;
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string) => {
    if (warned.has(key)) return;
    warned.add(key);
    try {
      logger.warn(`[fiscallm] ${message}`);
    } catch {}
  };

  const checkCache = new Map<string, { value: CheckResult; plan: string | undefined; at: number }>();
  // A tracked call counts against the cached answer right away, so "3 left"
  // becomes "2 left" without waiting for the server to see the event.
  function countCall(userId: string, tokens: number) {
    const hit = checkCache.get(userId);
    if (!hit?.value.limits?.length) return;
    const limits = hit.value.limits.map((l) =>
      l.unit === "requests"
        ? { ...l, used: l.used + 1, remaining: Math.max(0, l.remaining - 1) }
        : // Tokens only move the numbers: credits may cover the overflow,
          // so whether the user is still allowed is the server's call.
          l.unit === "tokens" && tokens > 0
          ? { ...l, used: l.used + tokens, remaining: Math.max(0, l.remaining - tokens) }
          : l,
    );
    const reached = limits.find((l) => l.unit === "requests" && l.remaining <= 0);
    hit.value =
      reached && hit.value.allow
        ? { ...hit.value, limits, allow: false, reason: `${hit.value.plan ?? "plan"} plan limit reached (${reached.used} of ${reached.limit} AI calls)` }
        : { ...hit.value, limits };
  }
  // Last refusal per user, kept until FiscaLLM allows them again.
  const lastDeny = new Map<string, CheckResult>();
  const limit = options.localLimit;
  const windowMs = (limit?.windowSeconds ?? LOCAL_WINDOW_S) * 1000;
  const recent = new Map<string, { at: number; tokens: number; cost: number }[]>();

  function recentFor(userId: string, now: number) {
    const list = (recent.get(userId) ?? []).filter((e) => now - e.at < windowMs);
    if (list.length === 0) recent.delete(userId);
    else recent.set(userId, list);
    return list;
  }

  function noteLocal(userId: string, tokens: number, cost: number) {
    if (!limit) return;
    const now = Date.now();
    const list = recentFor(userId, now);
    list.push({ at: now, tokens, cost });
    // Re-insert so Map order is least recently used first.
    recent.delete(userId);
    recent.set(userId, list);
    if (recent.size > LOCAL_USERS_MAX) recent.delete(recent.keys().next().value!);
  }

  function localRefusal(userId: string): CheckResult | undefined {
    if (!limit) return undefined;
    const list = recentFor(userId, Date.now());
    const secs = windowMs / 1000;
    const mins = secs % 60 === 0 ? (secs === 60 ? "1 minute" : `${secs / 60} minutes`) : `${secs} seconds`;
    const tokens = list.reduce((n, e) => n + e.tokens, 0);
    const cost = list.reduce((n, e) => n + e.cost, 0);
    let reason: string | undefined;
    if (limit.requests !== undefined && list.length >= limit.requests) reason = `local limit: ${list.length} AI calls in ${mins}`;
    else if (limit.tokens !== undefined && tokens >= limit.tokens) reason = `local limit: ${tokens} tokens in ${mins}`;
    else if (limit.costUsd !== undefined && cost >= limit.costUsd) reason = `local limit: $${cost.toFixed(2)} in ${mins}`;
    return reason ? { allow: false, reason, source: "local" } : undefined;
  }
  let queue: WireEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pendingRelease: (() => void) | undefined;
  const inflight = new Set<Promise<void>>();
  // trackSSE copies still being read; flush() waits for them too.
  const reading = new Set<Promise<void>>();

  async function post(batch: unknown[], url = endpoint, field = "events"): Promise<"ok" | "retry" | "drop"> {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${options.apiKey}`,
        },
        body: JSON.stringify({ [field]: batch }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return "ok";
      if (res.status === 429 || res.status >= 500) return "retry";
      const detail = await res.text().catch(() => "");
      warnOnce(`http-${res.status}`, `events rejected (${res.status}): ${detail.slice(0, 300)}`);
      return "drop";
    } catch {
      return "retry";
    }
  }

  async function send(batch: unknown[], url = endpoint, field = "events"): Promise<void> {
    if ((await post(batch, url, field)) !== "retry") return;
    await sleep(RETRY_DELAY_MS);
    if ((await post(batch, url, field)) === "retry") {
      warnOnce("unreachable", `could not reach ${url}; ${batch.length} events dropped`);
    }
  }

  function keepAlive(p: Promise<unknown>) {
    if (!options.waitUntil) return;
    try {
      options.waitUntil(p);
    } catch {
      warnOnce("waitUntil", "waitUntil threw; on Workers pass ctx.waitUntil.bind(ctx)");
    }
  }

  function sendQueued(): Promise<void> {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    // The sends below take over keeping the runtime alive.
    pendingRelease?.();
    pendingRelease = undefined;
    const sends: Promise<void>[] = [];
    while (queue.length > 0) {
      const p = send(queue.splice(0, MAX_BATCH)).catch(() => {});
      inflight.add(p);
      p.finally(() => inflight.delete(p));
      sends.push(p);
    }
    const all = Promise.all(sends).then(() => {});
    keepAlive(all);
    return all;
  }

  function schedule() {
    if (timer !== undefined) return;
    if (options.waitUntil) {
      // Keeps the runtime alive through the short batch window too.
      let release!: () => void;
      keepAlive(new Promise<void>((resolve) => (release = resolve)));
      timer = setTimeout(() => {
        timer = undefined;
        void sendQueued();
      }, WAIT_UNTIL_DELAY_MS);
      pendingRelease = release;
    } else {
      timer = setTimeout(() => {
        timer = undefined;
        void sendQueued();
      }, INTERVAL_MS);
      // Do not keep a Node process alive just for this timer.
      (timer as { unref?: () => void }).unref?.();
    }
  }

  function trackUsage(usage: Usage | null, ctx: TrackContext, source: string) {
    if (!usage) {
      warnOnce(`no-usage-${source}`, `${source}: no token usage found in the response; event skipped`);
      return;
    }
    meter.track({
      ...usage,
      userId: ctx.userId,
      feature: ctx.feature,
      jobId: ctx.jobId,
      provider: ctx.provider ?? usage.provider,
      model: ctx.model ?? usage.model,
    });
  }

  function finishStream(acc: StreamUsage, ctx: TrackContext, source: string) {
    if (acc.missingOpenAIUsage) {
      warnOnce(
        "no-include-usage",
        `${source}: OpenAI stream had no usage; pass stream_options: { include_usage: true }`,
      );
      return;
    }
    trackUsage(acc.usage, ctx, source);
  }

  const meter: Meter = {
    trackTokens(event) {
      try {
        meter.track({ ...event, provider: event?.provider || "self-hosted" });
      } catch {}
    },

    trackOpenAI(response, ctx) {
      try {
        trackUsage(fromOpenAI(response), ctx, "trackOpenAI");
      } catch {}
    },

    trackOpenAICompatible(response, ctx) {
      try {
        trackUsage(fromOpenAICompatible(response, ctx?.provider || "self-hosted"), ctx, "trackOpenAICompatible");
      } catch {}
    },

    trackAnthropic(response, ctx) {
      try {
        trackUsage(fromAnthropic(response), ctx, "trackAnthropic");
      } catch {}
    },

    trackGemini(response, ctx) {
      try {
        trackUsage(fromGemini(response), ctx, "trackGemini");
      } catch {}
    },

    trackStream(stream, ctx) {
      return (async function* () {
        const acc = new StreamUsage();
        try {
          for await (const chunk of stream) {
            try {
              acc.add(chunk);
            } catch {}
            yield chunk;
          }
        } finally {
          // Also runs when the caller stops early; partial usage is still
          // the best estimate of what was billed.
          try {
            finishStream(acc, ctx, "trackStream");
          } catch {}
        }
      })();
    },

    trackSSE(response, ctx) {
      try {
        if (!response.body) return response;
        const [mine, theirs] = response.body.tee();
        const acc = new StreamUsage();
        const done = readSSE(mine, (event) => acc.add(event))
          .then(() => finishStream(acc, ctx, "trackSSE"))
          .catch(() => {});
        reading.add(done);
        done.finally(() => reading.delete(done));
        keepAlive(done);
        return new Response(theirs, response);
      } catch {
        return response;
      }
    },

    trackRevenue(event) {
      try {
        if (!options.apiKey) {
          warnOnce("no-key", "no apiKey given; events are not sent");
          return;
        }
        if (!event?.id || !event.userId || !event.type) {
          warnOnce("invalid-revenue", "trackRevenue() needs id, userId and type; event skipped");
          return;
        }
        const iso = (d: Date | string | undefined) => (d === undefined ? undefined : new Date(d).toISOString());
        const wire = { ...event, userId: String(event.userId), ts: iso(event.ts) ?? new Date().toISOString(), periodEnd: iso(event.periodEnd) };
        const p = send([wire], endpoint.replace(/\/events$/, "/revenue")).catch(() => {});
        inflight.add(p);
        p.finally(() => inflight.delete(p));
        keepAlive(p);
      } catch {
        // Metering must never break the caller.
      }
    },

    trackJob(outcome) {
      try {
        if (!options.apiKey) {
          warnOnce("no-key", "no apiKey given; events are not sent");
          return;
        }
        if (!outcome?.jobId || !outcome.userId || !["pending", "captured", "refunded"].includes(outcome.status)) {
          warnOnce("invalid-job", "trackJob() needs jobId, userId and a status of pending, captured or refunded; skipped");
          return;
        }
        const ts = outcome.ts === undefined ? new Date() : new Date(outcome.ts);
        const wire = {
          jobId: String(outcome.jobId),
          userId: String(outcome.userId),
          status: outcome.status,
          ts: (Number.isNaN(ts.getTime()) ? new Date() : ts).toISOString(),
        };
        const p = send([wire], endpoint.replace(/\/events$/, "/jobs"), "jobs").catch(() => {});
        inflight.add(p);
        p.finally(() => inflight.delete(p));
        keepAlive(p);
      } catch {
        // Metering must never break the caller.
      }
    },

    async check(userId, checkOptions) {
      const open: CheckResult = { allow: true };
      if (!userId) return open;
      const id = String(userId);
      const plan = typeof checkOptions?.plan === "string" && checkOptions.plan.trim() ? checkOptions.plan.trim() : undefined;
      // When FiscaLLM cannot answer: keep refusing a user it refused before,
      // otherwise do what checkOnError says.
      const fallback = (): CheckResult => {
        const last = lastDeny.get(id);
        if (last) return { ...last, source: "last-known" };
        return options.checkOnError === "deny"
          ? { allow: false, reason: "FiscaLLM unreachable; checkOnError is deny", source: "unreachable" }
          : { allow: true, source: "unreachable" };
      };
      try {
        const local = localRefusal(id);
        if (local) return local;
        if (!options.apiKey) return open;
        const hit = checkCache.get(id);
        if (hit && hit.plan === plan && Date.now() - hit.at < CHECK_CACHE_MS) return hit.value;
        const res = await fetch(endpoint.replace(/\/events$/, "/check"), {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${options.apiKey}` },
          body: JSON.stringify({ userId: id, ...(plan ? { plan } : {}) }),
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) warnOnce(`check-${res.status}`, `check() was refused (${res.status}); check the ingest key. Using checkOnError.`);
          return fallback();
        }
        const data = (await res.json()) as Partial<CheckResult>;
        const value: CheckResult = {
          allow: data.allow !== false,
          ...(typeof data.reason === "string" ? { reason: data.reason } : {}),
          ...(typeof data.spentToday === "number" ? { spentToday: data.spentToday } : {}),
          ...(typeof data.spent30d === "number" ? { spent30d: data.spent30d } : {}),
          ...(typeof data.plan === "string" ? { plan: data.plan } : {}),
          ...(typeof data.productId === "string" || data.productId === null ? { productId: data.productId } : {}),
          ...(Array.isArray(data.limits) ? { limits: data.limits } : {}),
          ...("credits" in data ? { credits: parseCreditStatus(data.credits) } : {}),
          source: "server",
        };
        if (checkCache.size >= CHECK_CACHE_MAX) checkCache.clear();
        checkCache.set(id, { value, plan, at: Date.now() });
        if (value.allow) lastDeny.delete(id);
        else {
          if (lastDeny.size >= CHECK_CACHE_MAX) lastDeny.clear();
          lastDeny.set(id, value);
        }
        return value;
      } catch {
        return fallback();
      }
    },

    async balance(userId) {
      try {
        if (!userId || !options.apiKey) return null;
        const res = await fetch(`${endpoint.replace(/\/events$/, "/credits/balance")}?userId=${encodeURIComponent(String(userId))}`, {
          headers: { authorization: `Bearer ${options.apiKey}` },
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) warnOnce(`balance-${res.status}`, `balance() was refused (${res.status}); check the ingest key.`);
          return null;
        }
        return parseCreditStatus(await res.json());
      } catch {
        return null;
      }
    },

    async grantCredits(userId, grant) {
      try {
        if (!userId || !options.apiKey) return null;
        if (
          typeof grant?.credits !== "number" ||
          !Number.isFinite(grant.credits) ||
          grant.credits <= 0 ||
          !grant.idempotencyKey ||
          (grant.bucket !== undefined && grant.bucket !== "promo" && grant.bucket !== "purchased")
        ) {
          warnOnce("invalid-grant", 'grantCredits() needs a positive credits, an idempotencyKey, and a bucket of "promo" or "purchased"; skipped');
          return null;
        }
        const res = await fetch(endpoint.replace(/\/events$/, "/credits/grant"), {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${options.apiKey}` },
          body: JSON.stringify({
            userId: String(userId),
            credits: grant.credits,
            ...(grant.bucket ? { bucket: grant.bucket } : {}),
            idempotencyKey: String(grant.idempotencyKey),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) warnOnce(`grant-${res.status}`, `grantCredits() was refused (${res.status}); check the ingest key.`);
          return null;
        }
        return parseCreditStatus(await res.json());
      } catch {
        return null;
      }
    },

    async setPlan(userId, plan, setPlanOptions) {
      try {
        if (!userId || !options.apiKey) return false;
        const name = typeof plan === "string" ? plan.trim() : "";
        const expires = setPlanOptions?.expiresAt === undefined ? undefined : new Date(setPlanOptions.expiresAt);
        if (!name || (expires !== undefined && Number.isNaN(expires.getTime()))) {
          warnOnce("invalid-plan", "setPlan() needs a plan name and, if given, a valid expiresAt; skipped");
          return false;
        }
        const res = await fetch(endpoint.replace(/\/events$/, "/users/plan"), {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${options.apiKey}` },
          body: JSON.stringify({
            userId: String(userId),
            plan: name,
            ...(expires ? { expiresAt: expires.toISOString() } : {}),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) warnOnce(`plan-${res.status}`, `setPlan() was refused (${res.status}); check the ingest key.`);
          return false;
        }
        // The plan just changed: a remembered check() answer (or refusal)
        // for this user is stale.
        checkCache.delete(String(userId));
        lastDeny.delete(String(userId));
        return true;
      } catch {
        return false;
      }
    },

    track(event) {
      try {
        if (event?.userId) {
          const tokens = count(event.inputTokens) + count(event.outputTokens) + count(event.cachedTokens) + count(event.cacheWriteTokens);
          countCall(String(event.userId), tokens);
          noteLocal(String(event.userId), tokens, typeof event.costUsd === "number" && event.costUsd > 0 ? event.costUsd : 0);
        }
        if (!options.apiKey) {
          warnOnce("no-key", "no apiKey given; events are not sent");
          return;
        }
        if (!event?.userId || !event.provider || !event.model) {
          warnOnce("invalid", "track() needs userId, provider and model; event skipped");
          return;
        }
        const ts = event.ts === undefined ? new Date() : new Date(event.ts);
        queue.push({
          id: crypto.randomUUID(),
          userId: String(event.userId),
          ts: (Number.isNaN(ts.getTime()) ? new Date() : ts).toISOString(),
          provider: event.provider,
          model: event.model,
          inputTokens: count(event.inputTokens),
          outputTokens: count(event.outputTokens),
          cachedTokens: count(event.cachedTokens),
          cacheWriteTokens: count(event.cacheWriteTokens),
          ...(typeof event.units === "number" && event.units > 0 && event.unit ? { units: event.units, unit: event.unit } : {}),
          ...(event.variant && event.units ? { variant: String(event.variant) } : {}),
          ...(typeof event.costUsd === "number" && event.costUsd >= 0 ? { costUsd: event.costUsd } : {}),
          ...(event.feature ? { feature: event.feature } : {}),
          ...(event.jobId ? { jobId: String(event.jobId) } : {}),
        });
        if (queue.length >= MAX_BATCH) void sendQueued();
        else schedule();
      } catch {
        // Metering must never break the caller.
      }
    },

    async flush() {
      try {
        await Promise.all([...reading]);
        await sendQueued();
        await Promise.all([...inflight]);
      } catch {}
    },
  };
  return meter;
}
