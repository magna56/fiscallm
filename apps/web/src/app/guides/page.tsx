import type { Metadata } from "next";
import Link from "next/link";
import { Prose, SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Guides · FiscaLLM",
  description: "Practical guides on limiting AI usage by plan, tracking AI cost per user and protecting your margins.",
  alternates: { canonical: "/guides" },
};

const GUIDES = [
  {
    href: "/guides/meter-self-hosted-llm-per-user",
    title: "How to meter a self-hosted LLM per user (Qwen on vLLM or Ollama)",
    body: "Tokens per user on your own GPU, pricing the model from GPU cost in $/1M tokens, a 1M-token daily cap per plan and credits past it. No RevenueCat or Stripe needed.",
  },
  {
    href: "/guides/saas-wrapper-claude-codex-metering",
    title: "Metering a SaaS wrapper around Claude or Codex: caps, credits, margin",
    body: "Flat price in, variable token bill out: meter each call per user, cap each plan, sell credits through your own checkout, and see margin per user.",
  },
  {
    href: "/guides/limit-ai-tokens-per-user-per-day",
    title: "How to limit AI tokens per user per day (and sell credits past the cap)",
    body: "Cap each plan at 1M tokens a day, check before each call, and let heavy users buy credit top-ups via RevenueCat, Stripe or API instead of hitting a hard paywall.",
  },
  {
    href: "/guides/refund-credits-failed-ai-generation",
    title: "Should an AI app charge credits for failed generations? A refund policy that protects margin",
    body: "Hold, capture and refund credits by job outcome, what failed jobs cost when the provider still bills them, and how to track it.",
  },
  {
    href: "/guides/ai-app-user-hits-limit",
    title: "What should happen when a user hits their AI limit? Upgrade, top-up or wait",
    body: "What the limit screen should show, when to offer an upgrade or a top-up pack, and the lowest pack price that keeps your margin.",
  },
  {
    href: "/guides/stop-free-tier-abuse-ai-app",
    title: "How to stop people abusing your AI app's free tier with many accounts",
    body: "What many free accounts cost, and how a small grant, verification, backend limits and a free-tier spending ceiling contain it.",
  },
  {
    href: "/guides/lifetime-deal-ai-app",
    title: "Should an AI app sell a lifetime plan? What a one-time price must cover",
    body: "The lowest lifetime price from AI cost, years of use and the store fee, and the monthly limit that keeps it safe.",
  },
  {
    href: "/guides/cheaper-model-for-free-users",
    title: "Should free users get a cheaper AI model than paid users?",
    body: "What a smaller model for free users saves, what it costs in quality, and how to pick the model by plan.",
  },
  {
    href: "/guides/byok-vs-managed-ai-keys",
    title: "Should your AI app let users bring their own API key?",
    body: "Bring your own key or your keys on a paid plan: what each costs you, who carries the risk, and when to offer both.",
  },
  {
    href: "/guides/ai-app-annual-plan",
    title: "Should an AI app offer an annual plan? Discount, margin and refund risk",
    body: "How big a discount an AI app can afford, what a refund costs, and why the monthly AI limit must stay.",
  },
  {
    href: "/guides/cost-to-run-ai-chatbot-app",
    title: "How much does it cost to run an AI chatbot app? Per user, per month",
    body: "Monthly AI cost of a light, typical and heavy chat user on OpenAI, Claude and Gemini models.",
  },
  {
    href: "/guides/credits-vs-subscription-ai-app",
    title: "Credits or subscription for an AI app? How to choose",
    body: "Flat, allowance, credits or pay as you go: margin, what users prefer, and what is easy to build.",
  },
  {
    href: "/guides/stop-runaway-ai-api-costs",
    title: "How to stop one user from running up your OpenAI or Claude bill",
    body: "Per-user budgets, a hard cap on the backend, rate limits and runaway-loop alerts.",
  },
  {
    href: "/guides/ai-app-free-trial-cost",
    title: "What a free trial of an AI app really costs, and how to cap it",
    body: "AI cost per trial and per converted customer, and trial limits that do not hurt conversion.",
  },
  {
    href: "/guides/cut-llm-cost-per-user",
    title: "7 ways to cut LLM cost per user without making your app worse",
    body: "Prompt caching, trimming history, shorter replies, cheaper models for easy requests, and measuring per user.",
  },
  {
    href: "/guides/how-to-price-an-ai-app",
    title: "How to price an AI app: a formula and a worked example",
    body: "Cost per AI action, usage per user, store fees and a target margin give the lowest price; a monthly limit protects it.",
  },
  {
    href: "/guides/ai-free-tier-limits",
    title: "How many free AI messages can you afford? Sizing a free tier",
    body: "The free allowance your paying users can carry, by free users per payer, with a worked example.",
  },
  {
    href: "/guides/unlimited-ai-plan-heavy-users",
    title: "Why unlimited AI plans lose money on heavy users, and the limit that fixes it",
    body: "Where a flat plan stops earning its target margin, and the fair-use limit that caps the worst case.",
  },
  {
    href: "/guides/ai-usage-limits-by-plan",
    title: "How to limit AI usage per subscription plan (free, trial and paid)",
    body: "What to count, when to reset, how your backend knows the plan, and the remaining number that opens the paywall.",
  },
  {
    href: "/guides/ai-cost-per-customer-stripe",
    title: "How to track AI cost per customer against Stripe revenue",
    body: "Tag users in Stripe metadata, use net revenue after fees and tax, handle trials and refunds, and backfill past invoices.",
  },
  {
    href: "/guides/ai-margin-from-revenue-csv",
    title: "How to calculate AI margin per user from a revenue CSV",
    body: "Paddle, Lemon Squeezy, Stripe exports or a spreadsheet: the columns you need and how to join them with LLM cost.",
  },
  {
    href: "/guides/ai-margin-per-user-revenuecat",
    title: "How to calculate AI margin per user in a RevenueCat app",
    body: "Use the right user ID, net revenue after store fees and tax, and handle trials, annual plans and refunds.",
  },
  {
    href: "/guides/track-anthropic-claude-cost-per-user",
    title: "How to track Anthropic Claude cost per user",
    body: "Claude's usage fields, cache reads and writes priced correctly, streaming, and comparing cost with revenue.",
  },
  {
    href: "/guides/track-openai-cost-per-user",
    title: "How to track OpenAI cost per user",
    body: "Read the usage object, price it, store it per user, and compare it with what each user pays.",
  },
];

export default function GuidesPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader />
      <Prose>
        <h1>Guides</h1>
        <p>Practical write-ups on AI limits by plan, AI cost per user and protecting your margins.</p>
        <ul className="!list-none !pl-0">
          {GUIDES.map((g) => (
            <li key={g.href} className="!my-4 rounded-2xl border border-black/5 bg-white p-5">
              <Link href={g.href} className="!no-underline text-lg font-semibold text-foreground">
                {g.title}
              </Link>
              <p className="!my-1">{g.body}</p>
            </li>
          ))}
        </ul>
      </Prose>
      <SiteFooter />
    </div>
  );
}
