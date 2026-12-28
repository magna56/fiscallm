import type { Metadata } from "next";
import { Prose, SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Changelog · FiscaLLM",
  description: "What changed in FiscaLLM and when.",
  alternates: { canonical: "/changelog" },
};

const ENTRIES: { date: string; items: string[] }[] = [
  {
    date: "2026-12-28",
    items: [
      "New guide: should an AI app charge credits for failed generations? Hold, capture and refund credits by job outcome, what failed jobs cost when the provider still bills them, and how to track them.",
    ],
  },
  {
    date: "2026-12-25",
    items: [
      "Dry run of limits on the Limits page: replay the last 30 or 90 days of real usage against your limits, saved or just typed in, and see what they would have saved and who they would have stopped.",
      "New demo: plan price against what the store actually paid you for five typical users, and sliders that replay limits on a sample mobile app.",
      "npx fiscallm 0.9.0: prices Claude Opus 5.6 and Sonnet 5.6, and ends with a short line linking the repo.",
      "Homepage and README lead with the live demo and a Star on GitHub button, with checkable facts (MIT, no paid plans, npm downloads, MCP registry) instead of claims.",
      "A first-party cookie remembers where a visitor first came from and adds it to our own sign-up notice; see the privacy policy.",
    ],
  },
  {
    date: "2026-12-21",
    items: [
      "New guide: what should happen when a user hits their AI limit? What the limit screen should show, upgrade or top-up pack, and the lowest pack price that keeps your margin.",
    ],
  },
  {
    date: "2026-12-14",
    items: [
      "New guide: how to stop people abusing your AI app's free tier with many accounts. What fake accounts cost, a small one-time grant, verification, backend limits and a spending ceiling for the free tier.",
    ],
  },
  {
    date: "2026-12-07",
    items: [
      "New guide: should an AI app sell a lifetime plan? The lowest lifetime price from AI cost, years of use and the store fee, and the monthly limit that keeps it safe.",
    ],
  },
  {
    date: "2026-11-30",
    items: [
      "New guide: should free users get a cheaper AI model than paid users? What a smaller model saves on the free tier, the quality tradeoff, and choosing the model by plan.",
    ],
  },
  {
    date: "2026-11-27",
    items: [
      "New guide: should your AI app let users bring their own API key? Managed keys against BYOK, the price floor by usage, and offering both.",
      "New guide: should an AI app offer an annual plan? The discount you can afford, margin per month at the store fee, why to keep a monthly AI limit, and what a refund costs.",
    ],
  },
  {
    date: "2026-11-26",
    items: [
      "Pricing planner, free with no sign-up: pick a model, enter your plans and a free tier, and see the margin on each plan, what a heavy user costs, the lowest price for your target margin, a monthly AI limit per plan and the largest free tier you can afford.",
      "The homepage is about apps that call AI again: plan pricing before launch, then limits by plan and cost per user after. AI coding cost moved to For teams.",
      "Guides on pricing an AI app, sizing a free tier and heavy users on flat plans, and a how-much-to-charge page for each popular model.",
      "Five more guides: what an AI chatbot user costs per month by model, credits or subscription, stopping one user from running up your bill, what a free trial costs, and 7 ways to cut LLM cost per user.",
    ],
  },
  {
    date: "2026-11-14",
    items: [
      "npx fiscallm (package 0.8.0): what Claude Code and Codex CLI cost you, from the logs they already keep on your machine, by tool, model, project and day. No account and no network request. Priced at API list prices; models not in the table are shown as unpriced.",
      "One message on the homepage: free, open-source tools to know what your AI costs. Cost per user and limits by plan for apps moved to their own page, For apps.",
      "Free, with no paid plans: the roadmap no longer has a paid hosted tier.",
    ],
  },
  {
    date: "2026-11-12",
    items: [
      "Sources: every AI tool on one page (beta). A new Sources page lists each tool with its status and setup. Codex CLI and Gemini CLI send their usage with their own OpenTelemetry export, like Claude Code. Cursor, the OpenAI API and the Anthropic API are read once a day with an admin key (the last 30 days on connect). ElevenLabs, Perplexity and other AI APIs work with one meter.track call. The overview shows cost by tool. The new sources are tested against each tool's published format, not yet against live accounts. Prices added for the Codex models and OpenAI embeddings.",
    ],
  },
  {
    date: "2026-11-11",
    items: [
      "Hosted limit raised from 100,000 to 1,000,000 events per app per month, so a team's Claude Code usage fits. Self-hosted copies still have no limit.",
      "Spend-only dashboard: an app with no revenue connected, such as a team's Claude Code usage, shows spend only: total cost, users, cost per user and cost per request, and users by biggest spend. Revenue, margin and plan columns appear once revenue arrives. The Setup page shows the Claude Code settings with the app's key filled in.",
      "The site now leads with Claude Code spend per developer and team. Limits by plan and cost per user for AI products are unchanged. The Claude Code page says what Anthropic already gives each kind of team, and when FiscaLLM is not needed.",
      "Limits by plan (SDKs 0.7.0): give free, trial and paid plans, or a single product, their own AI allowance in AI calls or dollars, per day, per month or in total. meter.check(userId) now answers with the user's plan and, for each limit, the amount used, the amount remaining and when it resets, so your app can show \"3 left today\" and open the paywall at zero. Plans come from RevenueCat or Stripe, or pass your own. The new Limits page sets the limits and lists the users who are at one. Also POST /api/v1/check.",
      "Claude Code spend per developer and team (beta): point Claude Code's built-in OpenTelemetry logs export at https://fiscallm.com/api/v1/otel/v1/logs and each model call is stored with the developer, the model, the tokens and Claude Code's own cost figure. Set a team with OTEL_RESOURCE_ATTRIBUTES. Only model call events are read; prompts are never stored. On subscription seats the cost is what the usage would cost at API prices, not your invoice. Claude Code only. Guide: /integrations/claude-code.",
      "Price table in the TypeScript SDK (0.7.0): import { priceOf, estimateCost, listPrices } from \"fiscallm/prices\" for list prices and the cost of a call with no network request. As current as the installed version; the pricing API is always current.",
    ],
  },
  {
    date: "2026-11-10",
    items: [
      "OpenTelemetry: point an OTLP/HTTP trace exporter at https://fiscallm.com/api/v1/otel and AI call spans that follow the GenAI conventions (Vercel AI SDK, OpenLLMetry, OpenInference) become cost per user. No FiscaLLM SDK needed. JSON or protobuf, with or without gzip.",
      "LiteLLM: one generic_api callback in the proxy config posts to https://fiscallm.com/api/v1/litellm. LiteLLM's own cost figure is stored as is.",
      "MCP server at https://fiscallm.com/api/mcp for AI assistants: LLM prices, cost estimates, model comparison and subscription break-even with no key; your app's cost and margin per user, plan, model and feature with its key. Read-only.",
      "Free LLM pricing API: GET /api/v1/prices, /api/v1/prices/<model> and /api/v1/estimate. No key.",
      "Read API: GET /api/v1/metrics/overview, /users, /plans and /breakdown return the dashboard's numbers as JSON. The HTTP API is described in /openapi.json.",
    ],
  },
  {
    date: "2026-11-02",
    items: [
      "Stripe is out of beta: tested end to end against Stripe test clocks (trial, conversion, renewal, partial refund, lost disputes, cancellation). Saving a read-only key now gives Stripe's exact fee and counts payments in any currency your account settles in USD; lost disputes are subtracted like refunds. Fixed: tax on Stripe's newest API version and test-clock payments dated in the simulated future.",
      "Stripe history import: paste a read-only Stripe restricted key on the Setup page to import the last 12 months of paid invoices, refunds, current trials and ended subscriptions. The key is used for the import only and never stored. An invoice counts once whether it arrives by webhook or import, so re-running is safe.",
      "Revenue CSV upload: upload payments, renewals, refunds and trials from Paddle, Lemon Squeezy, a Stripe export or a spreadsheet. Bad rows are listed by line number; re-uploading skips rows already stored.",
    ],
  },
  {
    date: "2026-10-23",
    items: [
      "Connect RevenueCat: one click on the Setup page. Approve access in RevenueCat and FiscaLLM adds its webhook to your project and imports your past subscribers, with nothing to copy or paste. Read-only for customer data; Disconnect removes the webhook and the tokens.",
      "Caps that hold during an outage (SDKs 0.6.0): if FiscaLLM is slow or down, meter.check keeps refusing a user it already refused. New checkOnError: \"deny\" to fail closed, and localLimit to cap each user's calls, tokens or exact cost in your own process with no network call, so a runaway loop stops even when FiscaLLM is unreachable.",
      "Jobs, for pay-per-job apps (credits held, then charged or returned): tag AI calls with a jobId and report each job as pending, captured or refunded with meter.trackJob (TypeScript), meter.track_job (Python) or POST /api/v1/jobs. The new Jobs page shows the AI cost of refunded jobs and of jobs that never resolved, per user. SDKs 0.5.0.",
    ],
  },
  {
    date: "2026-10-19",
    items: [
      "Spending caps: mark a daily or 30-day per-user budget as Block, and call meter.check(userId) (TypeScript) or meter.check(user_id) (Python) before an AI call. It says no once the user reaches the amount, and fails open if FiscaLLM is slow or down. Also POST /api/v1/check. SDKs 0.4.0.",
      "Slack alerts: paste a Slack incoming-webhook URL as an alert's webhook.",
      "Runaway-loop alert: get alerted when one user uses more than N tokens in 5 minutes.",
    ],
  },
  {
    date: "2026-10-18",
    items: [
      "Kill switch in both SDKs (0.3.2): set FISCALLM_DISABLED=1, or pass disabled: true / disabled=True, and the SDK does nothing at all.",
      "A new Integrations page listing what FiscaLLM connects to, with a status for each. The How it works page now covers Stripe, the monthly limit and the kill switch.",
      "Accuracy: audited the built-in prices against the OpenAI, Anthropic and Google pricing pages (all matched), added eight legacy OpenAI models, and a per-model CSV export on Overview so you can compare with your provider.",
      "Stripe connector (beta): connect Stripe from the Setup page to count paid invoices, trials, cancellations and refunds. USD only; what you keep is estimated with Stripe's standard fee.",
      "Examples: a sample-data script that fills the dashboard without any AI key, Next.js and FastAPI starting points, and a Deploy-with-Vercel button.",
      "A public roadmap page, and this changelog page.",
      "CSV export of the Users, Plans and Trials tables.",
      "New page: what FiscaLLM covers and what it doesn't.",
      "The homepage dashboard preview is labelled “Sample data”.",
      "Optional monthly event cap per app. The hosted service uses 100,000; self-hosted copies have none by default.",
      "Email sender addresses are configurable for self-hosting.",
      "The project is open source (MIT), with a self-hosting guide, contributing guide and public roadmap.",
    ],
  },
  {
    date: "2026-10-17",
    items: [
      "Redesigned dashboard: sidebar, apps page and a guided setup checklist.",
      "Public demo dashboard on sample data, an engineering page, and guides on tracking OpenAI and Anthropic cost per user and AI margin per user for RevenueCat apps.",
      "Sign-in links point at fiscallm.com and work from any browser.",
      "Web analytics for public pages only, without cookies.",
    ],
  },
  {
    date: "Earlier in October 2026",
    items: [
      "Revenue API for apps without RevenueCat (trackRevenue / track_revenue).",
      "Python SDK and an AI setup skill.",
      "Budgets and alerts, a weekly margin report by email, and RevenueCat history import.",
      "Per-unit pricing for image, audio and video models.",
      "First version: ingest API, RevenueCat webhook, per-user, plan and trial margin dashboard, TypeScript SDK.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader />
      <Prose>
        <h1>Changelog</h1>
        <p>
          What changed and when, newest first. The same list is in <a href="https://github.com/magna56/fiscallm/blob/main/CHANGELOG.md">CHANGELOG.md</a> in the
          repo.
        </p>
        {ENTRIES.map((e) => (
          <section key={e.date}>
            <h2>{e.date}</h2>
            <ul>
              {e.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>
        ))}
      </Prose>
      <SiteFooter />
    </div>
  );
}
