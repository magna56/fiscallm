import Link from "next/link";
import { Actions, CodeSection, HowItWorks, PlanLimits, Problem, SectionHead, Solution } from "@/components/app-sections";
import { DashboardPreview } from "@/components/dashboard-preview";
import { PricingPlanner } from "@/components/pricing-planner";
import { CONTACT, GitHubStar, REPO, SiteFooter, SiteHeader } from "@/components/site";
import { npmMonthlyDownloads } from "@/lib/proof";
import { calcModels } from "@/lib/models";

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
        "Free, open-source pricing and margin tools for apps and websites that call AI: a pricing planner, AI limits per plan, and the AI cost of each user against what they pay.",
      featureList: [
        "Pricing planner: margin per plan, heavy-user cost, safe free-tier limit",
        "AI limits per free, trial and paid plan with one check() before each call",
        "AI cost per user against revenue from RevenueCat, Stripe or a CSV",
        "Spending caps, budget alerts and a runaway-loop warning",
      ],
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      license: "https://opensource.org/licenses/MIT",
      codeRepository: "https://github.com/magna56/fiscallm",
      publisher: { "@id": "https://fiscallm.com/#org" },
    },
  ],
};

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col overflow-x-clip">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <SiteHeader />
      <main className="flex flex-col">
        <section className="mx-auto w-full max-w-6xl px-4 pt-20 text-center sm:px-6 sm:pt-28">
          <p className="shimmer text-sm font-medium">Free and open source, MIT · For apps and websites that call AI</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Make sure every user <span className="text-gradient">pays for their AI.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">
            Plan prices and free-tier limits before you launch. After launch, enforce a limit per plan and see what each user costs you in AI
            against what they pay. No paid plans.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/demo" className="rounded-full bg-foreground px-6 py-3 font-medium text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5">
              See your losing users: live demo
            </Link>
            <a href={REPO} className="glass flex items-center gap-2 rounded-full border border-black/10 px-6 py-3 font-medium transition hover:-translate-y-0.5">
              <GitHubStar /> Star on GitHub
            </a>
          </div>
          <p className="mt-4 text-sm text-muted">
            Pricing a new app? <a href="#planner" className="underline">Plan prices and free-tier limits first</a>, no sign-up.
          </p>
          <Proof />
        <section className="mx-auto w-full max-w-4xl px-4 pt-16 sm:px-6"><div className="grid gap-3 text-center sm:grid-cols-3"><div className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm"><p className="text-sm text-muted">Plan math says</p><p className="mt-1 text-3xl font-semibold text-emerald-600">+$6 / user</p></div><div className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm"><p className="text-sm text-muted">Webhook truth says</p><p className="mt-1 text-3xl font-semibold text-red-600">-$4 / user</p><p className="mt-1 text-xs text-muted">after store cut, fees, trials, refunds</p></div><div className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm"><p className="text-sm text-muted">Rivals charge</p><p className="mt-1 text-3xl font-semibold">$29-$49/mo</p><p className="mt-1 text-xs text-muted">FiscaLLM is free, MIT, self-hostable</p></div></div></section>
        </section>

        <section id="planner" className="mx-auto w-full max-w-4xl scroll-mt-20 px-4 pt-20 sm:px-6">
          <SectionHead
            eyebrow="Step 1 · Before launch"
            title="What should you charge, and how much can you give away?"
            body="Pick a model, enter your plans. Runs in your browser, no sign-up."
          />
          <div className="mt-8">
            <PricingPlanner models={calcModels()} initial="gpt-5-mini" />
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pt-28 text-center sm:px-6">
          <SectionHead
            eyebrow="Step 2 · After launch"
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
        <Solution />
        <PlanLimits />
        <HowItWorks />
        <Actions />
        <CodeSection />

        <section className="mx-auto w-full max-w-4xl px-4 pt-24 text-center sm:px-6"><SectionHead eyebrow="Credits, limits, enforcement" title="Give every plan an AI allowance. Enforce it before the call." body="Free, trial and paid plans get their own allowance from RevenueCat or Stripe. One check() before each AI call answers allow or paywall, with how much is left. Live enforcement, free - not a $49/mo add-on." /><div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/demo" className="rounded-full bg-foreground px-6 py-3 font-medium text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5">See it on the live demo</Link><Link href="/compare" className="glass rounded-full border border-black/10 px-6 py-3 font-medium transition hover:-translate-y-0.5">Compare with alternatives</Link></div></section>
        <section className="mx-auto mb-32 mt-24 w-full max-w-4xl px-4 sm:px-6">
          <div className="rounded-2xl border border-black/5 bg-white p-6 text-center shadow-sm">
            <p className="text-sm text-muted">Also free: for engineering teams</p>
            <p className="mt-1 text-lg font-semibold">What Claude Code, Codex, Cursor and Gemini CLI cost, per developer.</p>
            <Link href="/for-teams" className="mt-3 inline-block text-sm font-medium text-accent underline">
              See FiscaLLM for teams →
            </Link>
          </div>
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
