import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";
import { findModel, usd } from "@/lib/models";
import { actionCost, priceUsd, EXAMPLE_MODEL, fmtInt, minPrice, paidLimit } from "@/lib/plan";

const TITLE = "What should happen when a user hits their AI limit? Upgrade, top-up or wait";
const PATH = "/guides/ai-app-user-hits-limit";
const DESCRIPTION =
  "What an AI app should show when a user runs out of their monthly AI allowance: the reset date, an upgrade, a priced top-up pack or a cheaper model. With the numbers for a top-up that keeps your margin.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: ["AI app usage limit reached", "AI app top-up credits", "what to do when user runs out of AI credits", "AI paywall at limit", "AI app out of credits screen", "AI app overage pricing"],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const m = findModel(EXAMPLE_MODEL)!;
const cost = actionCost(m.price);
const plan = 9.99;
const lim = paidLimit(cost, plan);
const packSize = 100;
const packPrice = minPrice(cost, packSize);
const bigPackSize = 500;
const bigPackPrice = minPrice(cost, bigPackSize);

const FAQ: [string, string][] = [
  [
    "Should I block the user or let them go over the limit?",
    "Block the AI call and show a clear screen. Letting people go over turns a fixed price into an open-ended cost, and the heaviest users go over the most. If you want to be generous, raise the limit for everyone instead of making it soft.",
  ],
  [
    "Should I sell top-up packs or just push the upgrade?",
    "Offer the upgrade first if a higher plan exists. A top-up helps users who are at the limit only now and then and do not want a bigger plan. Price the pack from your cost per action so it earns at least your target margin.",
  ],
  [
    "What should free users see when they hit the limit?",
    "The reset date and the paid plan. A free user has not paid yet, so the plan is a simpler offer than a pack. Do not show an error; show what they get by paying.",
  ],
  [
    "Where should the limit be checked?",
    "On your backend, before each AI call. A limit checked only in the app can be bypassed by anyone who calls your API directly.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> when a user hits their limit, block the AI call on your backend and show a screen with three things: how much they used,
        when it resets, and one clear way to get more. That way is an upgrade if a bigger plan exists, or a top-up pack priced from your cost per action. On{" "}
        {m.name}, a pack of {packSize} actions needs to cost at least {priceUsd(packPrice)} to keep a 70% AI margin with the planner&apos;s default 15% store fee. The{" "}
        <Link href="/pricing-planner">free pricing planner</Link> works this out for any model.
      </p>

      <h2 id="why">Why the limit screen matters</h2>
      <p>
        A user who hits the limit has just shown they want more of your product. That is the best moment to sell. A bare &quot;error, try later&quot; wastes
        it. A good screen turns the limit into revenue instead of a support email. The limit itself comes first:{" "}
        <Link href="/guides/ai-usage-limits-by-plan">how to set one per plan</Link>.
      </p>

      <h2 id="show">What the screen should show</h2>
      <ul>
        <li>What they used, for example &quot;500 of 500 messages this month&quot;.</li>
        <li>The reset date, so waiting is a real option.</li>
        <li>One main button: the upgrade, or the top-up.</li>
        <li>What still works, such as reading old chats or exports.</li>
      </ul>
      <p>
        Show the remaining count before they hit zero, for example at 20% left. People who see the number coming buy earlier and complain less.
      </p>

      <h2 id="options">Your four options</h2>
      <table>
        <thead>
          <tr>
            <th>Option</th>
            <th>Good for</th>
            <th>Watch out for</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Upgrade to a bigger plan</td>
            <td>Users who hit the limit every month</td>
            <td>The bigger plan needs its own limit</td>
          </tr>
          <tr>
            <td>Top-up pack</td>
            <td>Users who run out once in a while</td>
            <td>Pack price below your cost, extra things to build</td>
          </tr>
          <tr>
            <td>Wait for the reset</td>
            <td>Free users and light overages</td>
            <td>Churn if the reset is far away</td>
          </tr>
          <tr>
            <td>Switch to a cheaper model</td>
            <td>Chat and drafts where quality matters less</td>
            <td>Users notice a quality drop</td>
          </tr>
        </tbody>
      </table>
      <p>
        The cheaper model option is covered in{" "}
        <Link href="/guides/cheaper-model-for-free-users">should free users get a cheaper model</Link>. The choice between packs and plans is the same one
        as in <Link href="/guides/credits-vs-subscription-ai-app">credits or subscription</Link>.
      </p>

      <h2 id="price">How to price a top-up pack</h2>
      <p>
        Use the same formula as a plan. A pack is a small subscription with no renewal: cost per action × actions in the pack ÷ (1 − target margin) ÷ (1 −
        store fee). On {m.name}, one action costs about {usd(cost)}.
      </p>
      <table>
        <thead>
          <tr>
            <th>Pack</th>
            <th>AI cost</th>
            <th>Lowest price for 70%</th>
          </tr>
        </thead>
        <tbody>
          {[packSize, bigPackSize].map((n) => (
            <tr key={n}>
              <td>{n.toLocaleString("en-US")} actions</td>
              <td>{usd(cost * n)}</td>
              <td>{priceUsd(n === packSize ? packPrice : bigPackPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Those are floors. Charge what the extra use is worth to the user. One rule keeps the plans honest: a pack should cost more per action than the plan
        does, or nobody will pick the plan. For scale, a {priceUsd(plan)} plan can carry at most {fmtInt(lim)} actions a month at a 70% margin, so set the plan&apos;s limit at or below that and
        price packs for users who need more.
      </p>

      <h2 id="build">How to build it</h2>
      <p>
        Check the limit before each AI call and return the plan, the remaining count and the reset time. FiscaLLM&apos;s <code>meter.check(userId)</code>{" "}
        does this: it returns <code>allow</code>, the plan and each limit with what is used and when it resets, so your app can show the screen above. See{" "}
        <Link href="/docs#plan-limits">limits by plan in the docs</Link>. The Limits page in the dashboard lists who is at a limit right now, and those
        are the users most likely to pay for more. See it in the <Link href="/demo">demo</Link>.
      </p>
      <p>
        FiscaLLM does not sell or process top-up packs for you. You build the purchase in your own billing, then raise that user&apos;s allowance on your
        side.
      </p>
    </GuideShell>
  );
}
