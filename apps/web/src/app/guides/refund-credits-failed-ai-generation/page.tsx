import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell } from "@/components/guide-shell";
import { findModel, usd } from "@/lib/models";
import { actionCost, fmtInt, fmtPct, paidLimit, priceUsd } from "@/lib/plan";

const TITLE = "Should an AI app charge credits for failed generations? A refund policy that protects margin";
const PATH = "/guides/refund-credits-failed-ai-generation";
const DESCRIPTION =
  "When an AI job fails, should the user lose credits? A simple policy (hold, capture on success, refund on failure), what failed jobs cost you when the provider still bills them, and how to track it.";

export const metadata: Metadata = {
  title: `${TITLE} · FiscaLLM`,
  description: DESCRIPTION,
  keywords: [
    "refund credits failed AI generation",
    "AI app credits failed request",
    "should failed AI generations cost credits",
    "AI credits refund policy",
    "hold and capture credits AI app",
    "cost of failed AI requests",
  ],
  alternates: { canonical: PATH },
  openGraph: { type: "article", title: TITLE, description: DESCRIPTION },
};

const m = findModel("claude-sonnet-5-5")!;
const cost = actionCost(m.price);
const JOBS = 1000;
const RATES = [0.02, 0.05, 0.1, 0.2];
const PRICE = 9.99;
const lim = paidLimit(cost, PRICE);

const FAQ: [string, string][] = [
  [
    "Should I refund credits when an AI generation fails?",
    "Yes, when the user got no usable output because of an error on your side or the provider's. Hold the credits when the job starts, take them when the result is delivered, and give them back on a definite failure. Users who pay for nothing stop trusting the app.",
  ],
  [
    "Should I refund a generation that finished but looks bad?",
    "That is a product decision, not a billing one. A finished job did cost you money, so charging for it is defensible. A common middle path is a free retry limit, or a refund on request for clear faults, so one bad result does not cost you the customer.",
  ],
  [
    "Does a refund of credits refund the user's real payment?",
    "No. Credits you hand back are yours to give back, because you hold the balance. If the user bought the credits through the App Store or Google Play, the store handles that purchase and decides any refund of real money, not your app.",
  ],
  [
    "What if the provider still charges me for a failed call?",
    "Then the failed job is a cost with no revenue. Track the call anyway, report the refund, and look at refunded cost per user. If it is high, fix the cause (timeouts, retries, bad input) before you change the price.",
  ],
];

export default function Guide() {
  return (
    <GuideShell title={TITLE} description={DESCRIPTION} path={PATH} faq={FAQ}>
      <p>
        <strong>In short:</strong> refund credits when a job fails to produce anything, and keep the charge when it finishes. Hold the credits at the
        start, capture them when the result is delivered, and refund them on a definite failure. Budget for the cost of failed jobs, because the
        provider may still bill you for them. On {m.name}, one action costs about {usd(cost)}, so a 10% failure rate adds about{" "}
        {usd(cost * JOBS * (0.1 / 0.9))} of unrecovered cost for every {fmtInt(JOBS)} jobs users pay for.
      </p>

      <h2 id="rule">The rule: charge for results, not for attempts</h2>
      <p>
        Users buy a result: an image, a summary, a report. If your app errors out, times out or returns nothing, they got nothing, and taking their
        credits feels like theft. A refund costs you little. The cost of a lost customer is larger, and so is the support time of arguing about it.
      </p>
      <p>
        So make the policy simple and put it where the user sees it: <em>credits are taken when your result is ready, and returned if it fails.</em>{" "}
        This works best with three states, in this order:
      </p>
      <ol>
        <li>
          <strong>Hold.</strong> When the job starts, reserve the credits. The user cannot spend them twice, but they are not gone.
        </li>
        <li>
          <strong>Capture.</strong> When the result is stored and shown, take the credits.
        </li>
        <li>
          <strong>Refund.</strong> On a definite failure, release the hold. Do this in code, not by hand.
        </li>
      </ol>

      <h2 id="cost">What failed jobs cost you</h2>
      <p>
        The refund returns the user&apos;s credits. It does not return your money. A provider can bill a call that later fails in your app, for
        example when a request ran long and your app timed out, or when a retry repeats a call that already succeeded. Check what your provider
        bills for failed calls rather than assuming it is nothing.
      </p>
      <p>
        Here is the extra cost on {m.name} at {usd(cost)} per action, if a share of attempts fail after the provider has billed them and you refund
        every one. The jobs column is what users pay for.
      </p>
      <table>
        <thead>
          <tr>
            <th>Failed attempts</th>
            <th>Extra billed attempts per {fmtInt(JOBS)} paid jobs</th>
            <th>Unrecovered cost</th>
          </tr>
        </thead>
        <tbody>
          {RATES.map((r) => {
            const extra = JOBS * (r / (1 - r));
            return (
              <tr key={r}>
                <td>{fmtPct(r)}</td>
                <td>{fmtInt(extra)}</td>
                <td>{usd(extra * cost)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        That cost comes out of your margin. A {priceUsd(PRICE)} plan can carry about {fmtInt(lim)} actions a month at a 70% AI margin after a 15%
        store fee. If one in ten attempts fails and is billed, the same user needs {fmtInt(lim / 0.9 - lim)} more billed calls to deliver those{" "}
        {fmtInt(lim)} jobs. Failed jobs belong in your price floor, not just in your support inbox.
      </p>

      <h2 id="bad">What about results the user does not like?</h2>
      <p>
        A finished job did what it was asked to do and cost you money. Charging for it is fair, but a user who hits three bad results in a row will
        leave. Options that keep the cost bounded:
      </p>
      <ul>
        <li>A free retry on the same prompt, limited to one or two a job.</li>
        <li>An automatic refund when your own checks fail, such as an empty reply, a broken file or a blocked response.</li>
        <li>A refund on request for clear faults, with a monthly cap per user.</li>
      </ul>
      <p>
        Whatever you pick, write it down in one sentence on the pricing page. Vague rules cause the most complaints.
      </p>

      <h2 id="stores">Credits are yours to refund, store purchases are not</h2>
      <p>
        If you sell credit packs through the App Store or Google Play, the store handles the purchase and decides refunds of the real payment. Your
        app cannot refund that money. What your app controls is the credit balance: returning credits for a failed job is a balance change, not a
        payment refund. Keep the two apart in your terms and your support replies.
      </p>

      <h2 id="track">Track it so you can see the damage</h2>
      <p>
        FiscaLLM&apos;s SDK has a <code>trackJob</code> call with the same states: <code>pending</code>, <code>captured</code> and{" "}
        <code>refunded</code>. Tag the job&apos;s AI calls with your job id, and the Jobs page shows the AI cost of refunded jobs and of jobs that
        never resolved, per user. A job with no outcome an hour after its last event counts as unresolved: cost you may have paid without charging
        anyone. If the provider billed a failed call, track it anyway, then report the refund. See{" "}
        <Link href="/docs#jobs">jobs, holds and refunds</Link> in the docs.
      </p>
      <p>
        Two numbers to watch: refunded cost as a share of total AI cost, and the users with the most refunded jobs. A few users with many failures
        may point to one bad input type or one retry bug, which is worth fixing before you touch pricing.
      </p>

      <h2 id="next">Next steps</h2>
      <p>
        Work out what a job should cost in credits with <Link href="/guides/credits-vs-subscription-ai-app">credits or subscription</Link> and{" "}
        <Link href="/guides/how-to-price-an-ai-app">how to price an AI app</Link>. Set limits so a retry loop cannot drain you:{" "}
        <Link href="/guides/stop-runaway-ai-api-costs">stopping runaway AI costs</Link>. The{" "}
        <Link href="/pricing-planner">free pricing planner</Link> shows the lowest price for any model, and the <Link href="/demo">demo</Link> shows
        margin per user.
      </p>
    </GuideShell>
  );
}
