import Link from "next/link";
import { CodeSection, HowItWorks, PlanLimits, Problem, SectionHead } from "@/components/app-sections";
import { DashboardPreview } from "@/components/dashboard-preview";
import { CONTACT, SiteFooter, SiteHeader } from "@/components/site";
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
        "Per-user AI cost and margin for subscription apps: track LLM spend per user, join it to RevenueCat or Stripe revenue net of store cut and refunds, and cap or paywall heavy users before they lose you money. Free, MIT, self-hostable.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      license: "https://opensource.org/licenses/MIT",
    },
  ],
};

const DECISIONS: [string, string][] = [
  [
    "Cap heavy users",
    "Per-plan dollar limits with a check() before each call: paywall, downgrade the model, or let it through and log it — before a $40 user eats a $10 plan.",
  ],
  [
    "Turn free users into subscribers",
    "See which free users cost the most and engage the most, so the paywall lands on the users already getting the value — not on everyone at once.",
  ],
  [
    "Price plans on real numbers",
    "Set prices and free-tier limits from what users actually cost and actually paid, net of store cut and refunds — not from plan-price averages.",
  ],
];

function CtaRow() {
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      <Link
        href="/login"
        className="rounded-full bg-foreground px-6 py-3 font-medium text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5"
      >
        Start free
      </Link>
      <Link
        href="/demo"
        className="glass rounded-full border border-black/10 px-6 py-3 font-medium transition hover:-translate-y-0.5"
      >
        See demo
      </Link>
    </div>
  );
}

export default async function Home() {
  const models = calcModels().length;
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <SiteHeader />
      <main className="overflow-x-clip">
        <section className="relative mx-auto w-full max-w-4xl px-4 pb-4 pt-20 text-center sm:px-6 sm:pt-28">
          <p className="glass mx-auto w-fit rounded-full border border-black/5 px-3 py-1 text-xs font-medium text-muted">
            Free · MIT · self-hostable
          </p>
          <h1 className="mx-auto mt-6 max-w-3xl text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Make sure every user pays for their AI.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted">
            Your $10 plan has a $40 user. FiscaLLM joins each user&apos;s AI cost to what they actually paid
            (RevenueCat or Stripe, net of store cut and refunds) and lets you cap or paywall them before they
            lose you money. Free, MIT, self-hostable — rivals charge $29–49/mo for this.
          </p>
          <CtaRow />
        </section>
        <section className="mx-auto w-full max-w-4xl px-4 pt-16 sm:px-6">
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
              <p className="mt-1 text-3xl font-semibold">$29–49/mo</p>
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
          <Link href="/credits" className="font-medium text-accent underline">
            Credits, allowances and paywalls in detail →
          </Link>
        </p>
        <section className="mx-auto w-full max-w-6xl px-4 pt-24 sm:px-6">
          <SectionHead
            eyebrow="Decisions"
            title="Every number leads to a decision."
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
        <CodeSection models={models} />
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
