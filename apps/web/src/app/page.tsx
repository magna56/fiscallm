import Link from "next/link";
import { CodeSection, HowItWorks, PlanLimits, Problem, SectionHead } from "@/components/app-sections";
import { DashboardPreview } from "@/components/dashboard-preview";
import { CONTACT, SiteFooter, SiteHeader } from "@/components/site";
import { npmMonthlyDownloads } from "@/lib/proof";

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://fiscallm.com/#org",
      name: "FiscaLLM",
      url: "https://fiscallm.com",
      logo: "https://fiscallm.com/icon.svg",
      email: CONTACT,
      sameAs: [
        "https://github.com/magna56/fiscallm",
        "https://www.npmjs.com/package/fiscallm",
        "https://pypi.org/project/fiscallm/",
        "https://www.producthunt.com/products/fiscallm",
        "https://www.linkedin.com/in/mayur-agnani/",
        "https://x.com/fiscallmHQ",
        "https://dev.to/fiscallm",
        "https://news.ycombinator.com/user?id=fiscallm",
      ],
    },
    {
      "@type": "SoftwareApplication",
      name: "FiscaLLM",
      url: "https://fiscallm.com",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Web",
      description:
        "Know what each user costs you in AI against what they actually pay. Per-user AI cost and margin for subscription apps, with RevenueCat and Stripe revenue net of store cut and refunds, and per-plan limits enforced before each call. Free, MIT, self-hostable.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      license: "https://opensource.org/licenses/MIT",
      featureList: [
        "Per-user AI cost tracking",
        "RevenueCat and Stripe revenue join, net of store cut and refunds",
        "Per-plan AI limits enforced with meter.check() before each call",
        "Buyable token credits that cover overflow past the plan cap",
        "Meter self-hosted models (Qwen on vLLM or Ollama) and Claude/Codex wrappers per user, with custom model prices and manual plans — no RevenueCat or Stripe needed",
        "Margin per user, plan and trial",
        "Budget alerts by email, Slack and webhook",
        "TypeScript and Python SDKs, MCP server",
      ],
    },
  ],
};

const DECISIONS: [string, string][] = [
  [
    "Cap heavy users",
    "Mark a budget as Block, and meter.check(userId) tells your backend to refuse the user or use a cheaper model — before a $40 user eats a $10 plan.",
  ],
  [
    "Turn free users into subscribers",
    "The Limits page lists who has used up their plan today. They are the users most likely to pay for more, so the paywall lands where the value already is.",
  ],
  [
    "Price plans on real numbers",
    "See which plan loses money once AI is paid for, and set its price and limit from what users actually cost and actually paid.",
  ],
];

function CtaRow() {
  return (
    <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
      <Link
        href="/login"
        className="rounded-full bg-foreground px-6 py-3.5 font-medium text-background shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:shadow-xl"
      >
        Start free
      </Link>
      <Link
        href="/demo"
        className="glass rounded-full px-6 py-3.5 font-medium transition hover:-translate-y-0.5"
      >
        See demo
      </Link>
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <SiteHeader />
      <main className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-4 py-20 text-center sm:px-6 sm:py-28">
          <p className="text-sm font-medium text-accent">
            Free and open source, MIT · For apps and websites that call AI
          </p>
          <h1 className="mx-auto mt-5 max-w-4xl text-balance text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">
            Make sure every user <span className="text-gradient">pays for their AI.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-muted">
            Your $10 plan has a $40 user. FiscaLLM joins each user&apos;s AI cost to what they actually paid
            (RevenueCat or Stripe, net of store cut and refunds) and lets you cap or paywall them before they
            lose you money. Free, MIT, self-hostable — rivals charge $29–49/mo for this.
          </p>
          <CtaRow />
        </section>
        <section className="mx-auto w-full max-w-4xl px-4 sm:px-6">
          <div className="grid gap-3 text-center sm:grid-cols-3">
            <div className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
              <p className="text-sm text-muted">Plan math says</p>
              <p className="mt-1 text-3xl font-semibold text-emerald-600">+$6 / user</p>
            </div>
            <div className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
              <p className="text-sm text-muted">Webhook truth says</p>
              <p className="mt-1 text-3xl font-semibold text-red-600">-$4 / user</p>
              <p className="text-xs text-muted">after store cut, fees, trials, refunds</p>
            </div>
            <div className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
              <p className="text-sm text-muted">Rivals charge</p>
              <p className="mt-1 text-3xl font-semibold">$29-$49/mo</p>
              <p className="mt-1 text-xs text-muted">FiscaLLM is free, MIT, self-hostable</p>
            </div>
          </div>
          <Proof />
        </section>
        <section className="mx-auto w-full max-w-4xl px-4 pt-16 sm:px-6">
          <Link
            href="/pricing-planner"
            className="block rounded-2xl border border-black/5 bg-white p-6 text-center shadow-sm transition hover:-translate-y-0.5"
          >
            <p className="text-lg font-semibold">
              Pricing a new app? Plan prices and free-tier limits first, no sign-up →
            </p>
          </Link>
        </section>
        <section id="demo" className="mx-auto w-full max-w-6xl px-4 pt-24 text-center sm:px-6">
          <SectionHead
            eyebrow="Live demo"
            title="Your real users, against what they pay."
            body="One line after each AI call. Revenue from RevenueCat, Stripe or a CSV. Limits per plan, margin per user, alerts."
          />
          <Link
            href="/demo"
            aria-label="Open the live demo dashboard"
            className="product-frame relative mx-auto mt-10 block max-w-4xl overflow-hidden rounded-2xl border border-black/10 bg-white text-left shadow-xl shadow-indigo-500/10"
          >
            <DashboardPreview />
          </Link>
        </section>
        <Problem />
        <PlanLimits />
        <p className="mx-auto w-full max-w-4xl px-4 pt-6 text-center text-sm sm:px-6">
          Hit the cap, buy credits, keep going: token limits (for example 1,000,000 tokens a day per
          user) with buyable credits covering the overflow.{" "}
          <Link href="/credits" className="font-medium text-accent underline">
            Credits, allowances and paywalls in detail →
          </Link>
        </p>

        <section className="mx-auto w-full max-w-6xl px-4 pt-24 sm:px-6">
          <SectionHead
            eyebrow="Any model"
            title="Meter your users, whatever model you run"
            body="Self-hosted Qwen on your own GPU, a SaaS wrapper around Claude or Codex, or a mix routed by plan. The metering is the same: tokens per user, a cap per plan, credits past it. No RevenueCat or Stripe needed — set plans yourself and sell credits through your own checkout."
          />
          <div className="mt-10 grid gap-4 text-left sm:grid-cols-2">
            <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
              <h3 className="font-semibold">Self-hosted: Qwen on vLLM or Ollama</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                No per-token invoice does not mean free: one user can keep your GPU busy all day. Price the model from your GPU cost
                ($/1M tokens), cap each plan — say 1,000,000 tokens a day — and sell credits past the cap.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-xl bg-[#0f0f1a] p-4 text-xs leading-relaxed text-white/90">
                <code>{`const res = await qwen.chat.completions.create({ model: "Qwen/Qwen3-32B", messages });
meter.trackOpenAICompatible(res, { userId });  // provider: "self-hosted"
// or report counts directly:
meter.trackTokens({ userId, model, inputTokens, outputTokens });`}</code>
              </pre>
              <p className="mt-4 text-sm">
                <Link href="/guides/meter-self-hosted-llm-per-user" className="font-medium text-accent underline">
                  Meter a self-hosted LLM per user →
                </Link>
              </p>
            </div>
            <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
              <h3 className="font-semibold">SaaS wrapper: Claude or Codex inside</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Flat price in, variable token bill out — your best user is your most expensive. Meter each call per user, cap the plan,
                and let heavy users buy credits through your own checkout instead of losing money on them.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-xl bg-[#0f0f1a] p-4 text-xs leading-relaxed text-white/90">
                <code>{`meter.trackAnthropic(msg, { userId });            // Claude
meter.trackOpenAICompatible(res, { userId });    // Codex / OpenAI
await meter.setPlan(userId, "pro");               // your own plan names
await meter.grantCredits(userId, { credits: 500, idempotencyKey: orderId });`}</code>
              </pre>
              <p className="mt-4 text-sm">
                <Link href="/guides/saas-wrapper-claude-codex-metering" className="font-medium text-accent underline">
                  Metering a Claude/Codex wrapper →
                </Link>
              </p>
            </div>
          </div>
        </section>
        <section className="mx-auto w-full max-w-6xl px-4 pt-24 sm:px-6">
          <SectionHead
            eyebrow="Decisions"
            title="Turn the numbers into decisions"
            body="Per-user margin is only useful if it changes what you do next. These are the three it changes first."
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {DECISIONS.map(([title, body]) => (
              <div key={title} className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>
        <HowItWorks />
        <CodeSection />
        <section className="mx-auto mb-32 mt-24 w-full max-w-4xl px-4 text-center sm:px-6">
          <CtaRow />
          <p className="mt-10 text-sm text-muted">
            Also free for engineering teams — what Claude Code, Codex, Cursor and Gemini CLI cost, per
            developer.{" "}
            <Link href="/for-teams" className="font-medium text-accent underline">
              See FiscaLLM for teams →
            </Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** Artifact proof: things a visitor can check, no invented social proof. */
async function Proof() {
  const npm = await npmMonthlyDownloads();
  const items = [
    "MIT license",
    "No paid plans",
    "Self-host or use ours",
    ...(npm ? [`${npm.toLocaleString("en-US")} npm downloads last month`] : []),
  ];
  return (
    <ul className="mx-auto mt-8 flex max-w-3xl flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-muted">
      {items.map((t) => (
        <li key={t} className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          {t}
        </li>
      ))}
      <li>
        <a href="/mcp" className="flex items-center gap-1.5 underline">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Listed in the official MCP registry
        </a>
      </li>
    </ul>
  );
}
