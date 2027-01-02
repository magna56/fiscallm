// Generated from packages/shared/src/pricing/cost.ts by scripts/sync-prices.mjs. Do not edit.
// Token prices are USD per million tokens; unit prices are USD per unit.
// Dates are YYYY-MM-DD, compared in UTC.

export type Provider = "openai" | "anthropic" | "google" | (string & {});

export interface Rates {
  input: number;
  output: number;
  // Missing: cache reads or writes are billed at the input price.
  cached?: number;
  cacheWrite?: number;
}

/** How non-token usage is counted: images, seconds of video, minutes of audio, characters of speech. */
export const UNITS = ["image", "second", "minute", "character"] as const;
export type Unit = (typeof UNITS)[number];

export interface ModelPrice extends Rates {
  provider: Provider;
  model: string;
  effectiveFrom: string;
  // Prompts over `threshold` tokens are billed at these rates instead.
  long?: Rates & { threshold: number };
  // USD per unit, keyed "minute" or "second:1080p" for a variant.
  units?: Record<string, number>;
}

export interface PriceOverride {
  // "*" matches any provider (the fallback for a custom model price set
  // under a different provider than the event's); an exact provider wins.
  provider: Provider;
  // "*" covers every model of the provider; an exact model wins over it.
  model: string;
  effectiveFrom: string;
  // Percent off the list price, 0 to 100.
  discountPct?: number;
  // Flat prices of the customer's own; used instead of the list price.
  rates?: Rates;
  // Higher wins before specificity and date. Custom model prices
  // (model_price_overrides) use 1 so they beat negotiated discounts.
  priority?: number;
}

export interface Usage {
  provider: Provider;
  model: string;
  at: Date;
  // Excludes cache reads and cache writes.
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
  cacheWriteTokens?: number;
  // Non-token usage, e.g. 12.5 minutes of audio, or 8 seconds at "1080p".
  units?: number;
  unit?: string;
  variant?: string;
}

export interface Cost {
  costUsd: number;
  source: "table" | "override";
}

const DATE_SUFFIX = /-(\d{4}-\d{2}-\d{2}|\d{8})$/;

// Ids to try, most specific first: "models/gpt-4o-2024-08-06" also
// matches a "gpt-4o" price, but an exact dated price wins when listed.
export function modelCandidates(model: string): string[] {
  const id = model.trim().toLowerCase().replace(/^models\//, "");
  const undated = id.replace(DATE_SUFFIX, "");
  return undated === id ? [id] : [id, undated];
}

function latest<T extends { provider: string; model: string; effectiveFrom: string }>(
  rows: readonly T[],
  provider: string,
  model: string,
  day: string,
): T | undefined {
  let best: T | undefined;
  for (const r of rows) {
    if (r.provider !== provider || r.model !== model || r.effectiveFrom > day) continue;
    if (!best || r.effectiveFrom > best.effectiveFrom) best = r;
  }
  return best;
}

function findPrice(prices: readonly ModelPrice[], provider: string, ids: string[], day: string) {
  for (const id of ids) {
    const p = latest(prices, provider, id, day);
    if (p) return p;
  }
  return undefined;
}

function findOverride(
  overrides: readonly PriceOverride[],
  provider: string,
  ids: string[],
  day: string,
) {
  // Higher priority first; then most specific: exact provider + exact model
  // (dated id before undated), exact provider + "*", any provider + exact
  // model, "*"+"*"; then the latest effective date.
  let best: { o: PriceOverride; rank: number } | undefined;
  for (const o of overrides) {
    if (o.effectiveFrom > day) continue;
    const providerTier = o.provider === provider ? 0 : o.provider === "*" ? 1 : -1;
    const modelTier = o.model === "*" ? ids.length : ids.indexOf(o.model);
    if (providerTier < 0 || modelTier < 0) continue;
    const rank = providerTier * (ids.length + 1) + modelTier;
    if (
      !best ||
      (o.priority ?? 0) > (best.o.priority ?? 0) ||
      ((o.priority ?? 0) === (best.o.priority ?? 0) &&
        (rank < best.rank || (rank === best.rank && o.effectiveFrom > best.o.effectiveFrom)))
    ) {
      best = { o, rank };
    }
  }
  return best?.o;
}

function charge(u: Usage, r: Rates): number {
  const cached = u.cachedTokens ?? 0;
  const written = u.cacheWriteTokens ?? 0;
  const micro =
    u.inputTokens * r.input +
    u.outputTokens * r.output +
    cached * (r.cached ?? r.input) +
    written * (r.cacheWrite ?? r.input);
  // numeric(18, 8) in the database.
  return Math.round(micro * 100) / 1e8;
}

/** USD for the usage's units, or undefined when the price has none for that unit. */
function unitCharge(u: Usage, price: ModelPrice | undefined, factor = 1): number | undefined {
  if (!u.units || !u.unit) return 0;
  const unit = u.unit.toLowerCase();
  const variant = u.variant?.trim().toLowerCase();
  const each = (variant ? price?.units?.[`${unit}:${variant}`] : undefined) ?? price?.units?.[unit];
  return each === undefined ? undefined : u.units * each * factor;
}

const round = (usd: number) => Math.round(usd * 1e8) / 1e8;

function scale(r: Rates, factor: number): Rates {
  return {
    input: r.input * factor,
    output: r.output * factor,
    cached: r.cached === undefined ? undefined : r.cached * factor,
    cacheWrite: r.cacheWrite === undefined ? undefined : r.cacheWrite * factor,
  };
}

/**
 * Cost of one AI call, or null when the model has no list price and no
 * flat override (shown as "unpriced" in the dashboard).
 */
export function cost(
  usage: Usage,
  prices: readonly ModelPrice[],
  overrides: readonly PriceOverride[] = [],
): Cost | null {
  const provider = usage.provider.toLowerCase();
  const ids = modelCandidates(usage.model);
  const day = usage.at.toISOString().slice(0, 10);

  const override = findOverride(overrides, provider, ids, day);
  const price = findPrice(prices, provider, ids, day);
  const hasTokens = usage.inputTokens + usage.outputTokens + (usage.cachedTokens ?? 0) + (usage.cacheWriteTokens ?? 0) > 0;

  if (override?.rates) {
    // Flat override rates cover tokens; units still use the list price.
    const units = unitCharge(usage, price);
    if (units === undefined && !hasTokens) return null;
    return { costUsd: round(charge(usage, override.rates) + (units ?? 0)), source: "override" };
  }
  if (!price) return null;

  const prompt = usage.inputTokens + (usage.cachedTokens ?? 0) + (usage.cacheWriteTokens ?? 0);
  let rates: Rates = price.long && prompt > price.long.threshold ? price.long : price;
  const factor = override?.discountPct !== undefined ? 1 - override.discountPct / 100 : 1;
  if (factor !== 1) rates = scale(rates, factor);

  const units = unitCharge(usage, price, factor);
  // Units the model has no price for: unpriced, unless tokens were billed too.
  if (units === undefined && !hasTokens) return null;
  return { costUsd: round(charge(usage, rates) + (units ?? 0)), source: factor !== 1 ? "override" : "table" };
}
