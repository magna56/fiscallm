import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";
import { findModel, usd } from "@/lib/models";
import { actionCost, EXAMPLE_MODEL, fmtInt, freeLimit, priceUsd } from "@/lib/plan";

const TITLE = "How to stop people abusing your AI app's free tier with many accounts";
const PATH = "/guides/stop-free-tier-abuse-ai-app";
const DESCRIPTION =
  "What one person with many free accounts costs an AI app, and how to stop it: make each free grant cheap, verify before the AI runs, cap spend per user and for the whole app, and watch for accounts that hit the limit at once.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: ["AI free tier abuse", "prevent multiple free accounts", "free credits abuse AI app", "stop free trial abuse", "AI app free tier limits", "LLM cost abuse"],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const m = findModel(EXAMPLE_MODEL)!;
const cost = actionCost(m.price);
const free = freeLimit(cost, 9.99, 300);
const perAccount = free * cost;
const farm = [1, 10, 50, 200];

const FAQ: [string, string][] = [
  [
    "How do I stop users from making new accounts to get free AI credits again?",
    "You cannot stop it completely, so make it not worth the effort. Keep the free grant small, ask for an email you can confirm (and optionally a phone number or a card) before any AI call runs, and cap the total spend of the free tier so a farm has a ceiling.",
  ],
  [
    "Should I require a credit card for the free tier?",
    "A card makes throwaway accounts expensive, but it also lowers sign-ups. One option is a tiny no-card allowance that lets people try the app, and the rest of the free usage after they verify with a phone number or a card.",
  ],
  [
    "Can I just cap total free spend instead of fighting each account?",
    "Yes, and you should do both. A cap on what the whole free tier may cost in a day means that even a successful farm costs you a fixed amount, not an open-ended bill.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> you cannot make multiple accounts impossible, so limit what each one is worth and what all of them can cost together.
        Keep the free grant small, check the user on your backend before every AI call, put a daily spending cap on the free tier as a whole, and
        alert on accounts that burn their free allowance in minutes. On {m.name}, a free allowance of {fmtInt(free)} actions costs about{" "}
        {priceUsd(perAccount)} per account. If the grant is one-time, even 200 fake accounts cost {priceUsd(perAccount * 200)} in total, not every month.
      </p>

      <h2 id="cost">1. Know what one free account is worth to an abuser</h2>
      <p>
        An abuser gets whatever your free grant is worth, times the number of accounts they can make. The grant is your own number, so start there.
        If you size the free tier so that paying users carry it ({" "}
        <Link href="/guides/ai-free-tier-limits">how to size a free tier</Link>), a $9.99 plan with a 300-action paid user and ten free users per
        payer allows {fmtInt(free)} free actions per person on {m.name}. At about {usd(cost)} per action, that is {priceUsd(perAccount)} per account.
      </p>
      <table>
        <thead>
          <tr>
            <th>Fake accounts</th>
            <th>Free actions used</th>
            <th>AI cost on {m.name}</th>
          </tr>
        </thead>
        <tbody>
          {farm.map((n) => (
            <tr key={n}>
              <td>{n.toLocaleString("en-US")}</td>
              <td>{fmtInt(free * n)}</td>
              <td>{priceUsd(perAccount * n)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        The risk is a grant sized for ten honest free users per payer being claimed by hundreds of fake ones, or a free grant on an expensive
        model. Both break the math the free tier was built on. A monthly grant is worse: every fake account then costs this much every month.
      </p>

      <h2 id="grant">2. Make the free grant small and one-time</h2>
      <p>
        A small total grant is the cheapest defense. Give new accounts enough to see the product work, such as a handful of actions, not a full
        month. Make it a lifetime allowance, not one that resets each month, so a new account is the only way to get more. Save the larger free
        allowance for users who have confirmed something about themselves. A{" "}
        <Link href="/guides/cheaper-model-for-free-users">cheaper model for free users</Link> also lowers what each fake account costs.
      </p>

      <h2 id="verify">3. Make a new account cost something</h2>
      <ul>
        <li>Confirm the email before the first AI call, and treat addresses that differ only by dots or a +tag as the same address.</li>
        <li>Block known throwaway email domains. Be careful with private relay addresses: real users choose them too.</li>
        <li>Ask for a phone number or a card before unlocking the larger allowance. This step adds the most friction, so use it for the second tier of free usage, not the first.</li>
        <li>Limit sign-ups per IP address per day. Shared networks exist, so set it high enough that a school or office is not blocked.</li>
        <li>Say in your terms that creating accounts to avoid limits is not allowed, so you have grounds to suspend them.</li>
      </ul>
      <p>
        None of these is perfect on its own. Together they make casual farming take more effort than the free usage is worth.
      </p>

      <h2 id="enforce">4. Enforce limits on your backend, not in the app</h2>
      <p>
        Count free usage on your server, tied to the user, and check it before the AI call runs. A limit that lives only in the client is a
        suggestion. In FiscaLLM, <code>meter.check(userId)</code> tells your backend whether to allow the next call, and a per-user budget marked
        Block makes it refuse the user once they reach a daily or 30-day amount. See{" "}
        <Link href="/docs#caps">spending caps in the docs</Link> and{" "}
        <Link href="/guides/ai-usage-limits-by-plan">how to limit AI usage per plan</Link>.
      </p>

      <h2 id="ceiling">5. Put a ceiling on the whole free tier</h2>
      <p>
        Per-account limits do not help once there are thousands of accounts. Decide the most you are willing to spend on free users in a day.
        Track the daily AI spend of the app, and alert when it passes that amount. FiscaLLM can alert on an app&apos;s daily spend passing a limit by
        email, Slack or a webhook, and your backend can respond by pausing new free sign-ups or sending free users to a cheaper model until the next day.
      </p>

      <h2 id="watch">6. Watch for the pattern</h2>
      <p>
        Honest free users use the app slowly. Farmed accounts spend the whole grant at once, often within minutes of sign-up and in a similar way.
        A budget alert on a single user and a runaway-loop alert (too many tokens in 5 minutes) both fire on that shape. The <Link href="/demo">demo</Link> shows AI cost per user. The related guide{" "}
        <Link href="/guides/stop-runaway-ai-api-costs">on stopping one user from running up your bill</Link> covers the alerts.
      </p>
      <p>
        Plan the free tier numbers for your own model in the <Link href="/pricing-planner">pricing planner</Link>.
      </p>
    </GuideShell>
  );
}
