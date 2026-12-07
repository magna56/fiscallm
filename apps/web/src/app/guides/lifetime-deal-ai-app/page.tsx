import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";
import { findModel, usd } from "@/lib/models";
import { actionCost, EXAMPLE_MODEL, fmtInt, minPrice, paidLimit, priceUsd } from "@/lib/plan";

const TITLE = "Should an AI app sell a lifetime plan? What a one-time price must cover";
const PATH = "/guides/lifetime-deal-ai-app";
const DESCRIPTION =
  "A lifetime price is paid once, but AI cost arrives with every use. How to work out the lowest lifetime price from AI cost, years of use and the store fee, and how to cap usage so the deal cannot lose money.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: ["AI app lifetime deal", "lifetime plan AI app", "one-time purchase AI app pricing", "lifetime license LLM cost", "should I offer lifetime pricing AI"],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const m = findModel(EXAMPLE_MODEL)!;
const cost = actionCost(m.price);
const TYPICAL = 300;
const HEAVY = 1500;
const YEARS = [1, 2, 3, 5];
const floor = (years: number, actions = TYPICAL) => minPrice(cost, actions * 12 * years);
const lifetime = floor(3);
const monthlyEquivalent = lifetime / 36;
const capPerMonth = paidLimit(cost, monthlyEquivalent);
const heavyThreeYears = cost * HEAVY * 36;

const FAQ: [string, string][] = [
  [
    "Can an AI app offer a lifetime plan safely?",
    "Only with a usage limit. A lifetime price pays once, so every AI call after that is cost with no new revenue. A monthly allowance, a cheaper model, or bring your own API key keeps the deal from turning negative.",
  ],
  [
    "How do I price a lifetime plan for an AI app?",
    "Multiply the AI cost of one action by the actions a typical user takes a month, by 12, by the years you want to cover. Divide by one minus your target margin and one minus the store fee. That is the lowest lifetime price.",
  ],
  [
    "What does lifetime mean when the AI model gets replaced?",
    "Say it in your terms. Define lifetime as the life of the product, not of the model, and keep the right to change which model serves requests. Prices of models change, so keep the monthly limit under your control.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> a lifetime plan works for an AI app only if the price covers years of AI cost and usage has a monthly limit. On{" "}
        {m.name}, one chat action costs about {usd(cost)}. A user doing {TYPICAL} actions a month for 3 years costs you {usd(cost * TYPICAL * 36)}, so a
        lifetime price for a 70% AI margin after a 15% store fee is at least {priceUsd(lifetime)}. Without a limit, one heavy user can cost far more
        than they paid. Run your own model in the <Link href="/pricing-planner">free pricing planner</Link>.
      </p>

      <h2 id="problem">Why lifetime is harder for an AI app</h2>
      <p>
        A lifetime plan for a normal app has almost no running cost after the sale. An AI app pays the model provider on every request. The customer
        paid once, and the bill keeps coming. The longer they stay and the harder they use the app, the worse the deal gets, and your best users are
        the ones who lose you the most.
      </p>
      <p>
        On the App Store, a one-time purchase is a non-consumable in-app purchase, which Apple describes as content that does not expire. You get paid
        once, the store takes its fee once, and the user keeps access. Nothing in that purchase type stops the AI cost.
      </p>

      <h2 id="floor">1. Price it on years of use</h2>
      <p>
        Decide how many years of use the price must cover. Then the lowest price is: AI cost per action × actions per month × 12 × years ÷ (1 − target
        margin) ÷ (1 − store fee). The table uses {m.name}, {TYPICAL} actions a month, a 70% target margin and a 15% fee.
      </p>
      <table>
        <thead>
          <tr>
            <th>Years covered</th>
            <th>AI cost over that time</th>
            <th>Lowest lifetime price</th>
          </tr>
        </thead>
        <tbody>
          {YEARS.map((y) => (
            <tr key={y}>
              <td>{y}</td>
              <td>{usd(cost * TYPICAL * 12 * y)}</td>
              <td>{priceUsd(floor(y))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Many lifetime deals fail because they are priced on one year of use and the user stays for five. Pick the number of years honestly, and
        remember that a typical user is not the one you need to plan for. See <Link href="/guides/how-to-price-an-ai-app">how to price an AI app</Link>.
      </p>

      <h2 id="heavy">2. Plan for the heavy user</h2>
      <p>
        A user doing {fmtInt(HEAVY)} actions a month for 3 years costs about {usd(heavyThreeYears)} in AI on {m.name}. That is{" "}
        {(heavyThreeYears / lifetime).toFixed(1)} times a {priceUsd(lifetime)} lifetime price, with no new payment coming in. This is the same problem
        as an unlimited subscription, only it never ends. Read{" "}
        <Link href="/guides/unlimited-ai-plan-heavy-users">why unlimited AI plans lose money on heavy users</Link>.
      </p>

      <h2 id="limit">3. Put a monthly limit on it</h2>
      <p>
        Spread the lifetime price over the years it must cover. {priceUsd(lifetime)} over 36 months is {priceUsd(monthlyEquivalent)} a month, which
        supports about {fmtInt(capPerMonth)} actions a month on {m.name} at the same margin and fee. Make that the monthly allowance, reset it each
        month and show what is left. The limit is what makes a lifetime plan safe.
      </p>
      <p>
        FiscaLLM can enforce this: give the lifetime plan a monthly allowance and call <code>meter.check(userId)</code> before each AI call. See{" "}
        <Link href="/docs#plan-limits">limits by plan</Link> and <Link href="/docs#caps">spending caps</Link>.
      </p>

      <h2 id="options">4. Safer ways to sell something one-time</h2>
      <ul>
        <li>
          <strong>Lifetime app, subscription AI.</strong> Sell the app once and charge monthly for the AI part. Compare shapes in{" "}
          <Link href="/guides/credits-vs-subscription-ai-app">credits or subscription</Link>.
        </li>
        <li>
          <strong>Lifetime with your own key.</strong> The buyer brings an API key and pays the provider directly. See{" "}
          <Link href="/guides/byok-vs-managed-ai-keys">bring your own key</Link>.
        </li>
        <li>
          <strong>Lifetime with a cheaper model.</strong> Serve the one-time buyer a smaller model and keep the best one for subscribers. See{" "}
          <Link href="/guides/cheaper-model-for-free-users">cheaper models by plan</Link>.
        </li>
        <li>
          <strong>Lifetime with credits.</strong> A one-time price includes a starting balance, and users buy more when it runs out.
        </li>
      </ul>

      <h2 id="terms">5. Write the terms down</h2>
      <p>
        Say what lifetime means: the life of the product, not a promise about one model. State the monthly allowance, say that the model serving
        requests can change, and say what happens if you shut the product down. If you sell on the App Store or Google Play, the store handles the
        purchase and decides refunds, so a refund can arrive after the user has already spent some of your AI budget. Keep the monthly limit on from
        day one.
      </p>

      <h2 id="measure">6. Check it against real users</h2>
      <p>
        Lifetime buyers pay once, so a revenue report shows them as one big month and then nothing. Track AI cost per user over time and compare it
        with the one payment, so you see when a buyer passes what they paid. FiscaLLM does this for free: <Link href="/demo">see the demo</Link>.
      </p>
    </GuideShell>
  );
}
