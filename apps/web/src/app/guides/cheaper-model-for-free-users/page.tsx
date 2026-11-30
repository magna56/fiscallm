import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";
import { findModel, usd } from "@/lib/models";
import { actionCost, fmtInt, fmtPct, freeLimit, marginShare, paidLimit, PLAN_DEFAULTS } from "@/lib/plan";

const TITLE = "Should free users get a cheaper AI model than paid users?";
const PATH = "/guides/cheaper-model-for-free-users";
const DESCRIPTION =
  "Giving free users a smaller model and paid users a stronger one can cut the cost of your free tier many times over. Here is what it saves, what it costs in quality, and how to set it up.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: ["cheaper model for free users", "AI free tier model", "model routing by plan", "AI app free tier cost", "free vs paid AI model"],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const FREE = findModel("gpt-5-nano")!;
const PAID = findModel("gpt-5-mini")!;
const STRONG = findModel("gpt-4.1")!;
const cFree = actionCost(FREE.price);
const cPaid = actionCost(PAID.price);
const cStrong = actionCost(STRONG.price);
const PRICE = 9.99;
const PAID_ACTIONS = 300;
const FREE_ACTIONS = 30;
const RATIO = PLAN_DEFAULTS.freeRatio;
const ROWS = [FREE, PAID, STRONG].map((m) => {
  const c = actionCost(m.price);
  return { m, c, perFree: c * FREE_ACTIONS, perPayer: c * FREE_ACTIONS * RATIO };
});
const limitMini = freeLimit(cPaid, PRICE, PAID_ACTIONS);
const limitStrong = freeLimit(cStrong, PRICE, PAID_ACTIONS);
const margin = marginShare(cPaid, PRICE, PAID_ACTIONS);
const limitPaid = paidLimit(cPaid, PRICE);
const times = Math.round(cPaid / cFree);

const FAQ: [string, string][] = [
  [
    "Will free users notice a cheaper model?",
    "On easy requests such as short answers, rewrites and classification, often not. On hard ones such as long reasoning or code, they may. Test your own prompts on both models before you decide, and watch what share of free users upgrade.",
  ],
  [
    "Should I tell users which model they are on?",
    "Yes. Showing the model name on the plan page makes the upgrade clear: a stronger model is something a paid plan visibly adds. Hiding it can look like the app got worse.",
  ],
  [
    "What happens when a free user hits the limit?",
    "Show the paywall. You can also move the user to a cheaper model first. Either way, check the limit on your backend before each AI call, not in the app.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> yes, it is one of the cheapest ways to run a free tier. One chat message costs about {usd(cFree)} on {FREE.name} and{" "}
        {usd(cPaid)} on {PAID.name}, about {times} times more. If free users get the smaller model, each free user costs a fraction of what a paying
        user does, and you can give away more messages. The price is quality on hard requests, so test both models on your own prompts first.
      </p>

      <h2 id="why">Why the model matters as much as the limit</h2>
      <p>
        Paying users pay for the free tier. Two things set its cost: how many messages a free user can send, and what each message costs. Cut the limit
        too far and fewer people try the app. The model is a choice users often do not see, and moving free users to a smaller model cuts the cost of
        every message at once. For the full sizing, see{" "}
        <Link href="/guides/ai-free-tier-limits">how many free AI messages you can afford</Link>.
      </p>

      <h2 id="numbers">What it saves</h2>
      <p>
        Assume a typical chat message with half of the prompt read from cache, a free allowance of {FREE_ACTIONS} messages a month, and {RATIO} free
        users for every paying user.
      </p>
      <table>
        <thead>
          <tr>
            <th>Model for free users</th>
            <th>Cost per message</th>
            <th>One free user a month</th>
            <th>{RATIO} free users per payer</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.m.slug}>
              <td>{r.m.name}</td>
              <td>{usd(r.c)}</td>
              <td>{usd(r.perFree)}</td>
              <td>{usd(r.perPayer)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Now the paid side. A ${PRICE} plan on {PAID.name} where the user sends {PAID_ACTIONS} messages a month keeps a {fmtPct(margin)} margin on AI
        cost after a {fmtPct(PLAN_DEFAULTS.fee)} store fee. Its fair-use limit for a {fmtPct(PLAN_DEFAULTS.target)} target margin is{" "}
        {fmtInt(limitPaid)} messages. If free and paid users all used {PAID.name}, the plan could carry a free allowance of about {fmtInt(limitMini)} messages a month for each of {RATIO}{" "}
        free users. If all of them used {STRONG.name}, it would be about {fmtInt(limitStrong)}. Run your own plans and models in the{" "}
        <Link href="/pricing-planner">pricing planner</Link>.
      </p>

      <h2 id="quality">What it costs you in quality</h2>
      <p>
        Smaller models are weaker on long reasoning, code and tricky instructions. Free users judge your app by their first few answers, so a bad first
        answer loses a sign-up you worked to get. Two ways to limit the damage:
      </p>
      <ul>
        <li>Pick the smallest model that passes your own test set, not a public benchmark. Twenty real prompts are enough to see a gap.</li>
        <li>Name the model on the plan page, so the stronger one is something a paid plan visibly adds.</li>
      </ul>
      <p>Do not use a smaller model on tasks where it fails. A user who gets wrong answers will not upgrade. They will leave.</p>

      <h2 id="how">How to set it up</h2>
      <ol>
        <li>
          Know each user&apos;s plan on the backend. With RevenueCat or Stripe connected, <code>meter.check</code> returns it.
        </li>
        <li>Choose the model from the plan in one place in your code, so changing it later is a one-line edit.</li>
        <li>
          Set a monthly limit per plan and check it before each AI call.{" "}
          <Link href="/guides/ai-usage-limits-by-plan">How to limit AI usage per plan</Link>.
        </li>
        <li>
          Track cost per user to see what free users really cost. <Link href="/demo">See the demo</Link>.
        </li>
      </ol>
      <p>
        You can also route by request instead of by plan, sending easy requests to the small model for everyone.{" "}
        <Link href="/guides/cut-llm-cost-per-user">7 ways to cut LLM cost per user</Link> covers that.
      </p>
    </GuideShell>
  );
}
