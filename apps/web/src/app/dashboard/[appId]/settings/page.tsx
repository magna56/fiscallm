import { schema } from "@fiscallm/shared";
import { breakdown, lastDays } from "@fiscallm/shared/metrics";
import { asc, desc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { Button, Card, Code, Input, Notice, PageHeader } from "@/components/ui";
import { requireApp } from "@/lib/auth";
import { getDb, metricsDb } from "@/lib/db";
import {
  addOverride,
  deleteApp,
  deleteModelPrice,
  saveModelPrice,
  deleteAppData,
  deleteOverride,
  rotateKey,
  rotateWebhookSecret,
  sendTestReport,
  setTestMode,
  setWeeklyEmail,
} from "../../actions";
import Link from "next/link";
import { ImportCard } from "@/components/import-card";
import { AlertsCard } from "@/components/alerts-card";

export default function SettingsPage(props: PageProps<"/dashboard/[appId]/settings">) {
  return (
    <Suspense fallback={<p className="text-foreground/60">Loading…</p>}>
      <Settings {...props} />
    </Suspense>
  );
}

async function Settings({ params, searchParams }: PageProps<"/dashboard/[appId]/settings">) {
  const app = await requireApp((await params).appId);
  const { error, done } = await searchParams;
  const overrides = await getDb()
    .select()
    .from(schema.appPriceOverrides)
    .where(eq(schema.appPriceOverrides.appId, app.id))
    .orderBy(asc(schema.appPriceOverrides.provider), asc(schema.appPriceOverrides.model));
  const modelPrices = await getDb()
    .select()
    .from(schema.modelPriceOverrides)
    .where(eq(schema.modelPriceOverrides.appId, app.id))
    .orderBy(asc(schema.modelPriceOverrides.provider), asc(schema.modelPriceOverrides.model));
  const unpriced = (await breakdown(metricsDb(), app.id, lastDays(90))).byModel.filter((m) => m.unpriced > 0);
  const [importJob] = await getDb().select().from(schema.rcImports).where(eq(schema.rcImports.appId, app.id));
  const [rcConn] = await getDb().select({ projectId: schema.rcConnections.projectId }).from(schema.rcConnections).where(eq(schema.rcConnections.appId, app.id));
  const alertRules = await getDb().select().from(schema.alertRules).where(eq(schema.alertRules.appId, app.id)).orderBy(asc(schema.alertRules.createdAt));
  const alertEvents = await getDb()
    .select()
    .from(schema.alertEvents)
    .where(eq(schema.alertEvents.appId, app.id))
    .orderBy(desc(schema.alertEvents.sentAt))
    .limit(10);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" subtitle="Keys, alerts, prices and data." />
      {typeof error === "string" && <Notice tone="error">{error}</Notice>}
      {typeof done === "string" && <Notice tone="ok">{done}</Notice>}

      <Card title="Keys">
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Ingest key (used by the SDK)</span>
            <form action={rotateKey.bind(null, app.id)}>
              <Button variant="secondary" type="submit">
                Replace key
              </Button>
            </form>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>RevenueCat authorization value</span>
            <form action={rotateWebhookSecret.bind(null, app.id)}>
              <Button variant="secondary" type="submit">
                Replace value
              </Button>
            </form>
          </div>
          <p className="text-foreground/60">Replacing either one stops the old value working immediately; update your backend or RevenueCat right after.</p>
        </div>
      </Card>

      <Card title="Test mode">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-foreground/70">
            {app.testMode
              ? "On: RevenueCat sandbox purchases count as revenue."
              : "Off: RevenueCat sandbox purchases are stored but not counted."}
          </p>
          <form action={setTestMode.bind(null, app.id, !app.testMode)}>
            <Button variant="secondary" type="submit">
              Turn {app.testMode ? "off" : "on"}
            </Button>
          </form>
        </div>
      </Card>

      <AlertsCard appId={app.id} rules={alertRules} events={alertEvents} alertSecret={app.alertSecret} />

      <ImportCard appId={app.id} job={importJob} connected={Boolean(rcConn?.projectId)} />

      <Card title="Weekly email">
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-foreground/70">
              {app.weeklyEmail
                ? "On: every Monday you get last week's cost, revenue and the users and plans that lost money."
                : "Off."}
            </p>
            <form action={setWeeklyEmail.bind(null, app.id, !app.weeklyEmail)}>
              <Button variant="secondary" type="submit">
                Turn {app.weeklyEmail ? "off" : "on"}
              </Button>
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <form action={sendTestReport.bind(null, app.id)}>
              <Button variant="secondary" type="submit">
                Send me this week&apos;s report now
              </Button>
            </form>
            <Link href={`/dashboard/${app.id}/report`} className="underline">
              Preview
            </Link>
          </div>
        </div>
      </Card>

      <Card title="Your AI prices">
        <p className="mb-3 text-sm text-foreground/70">
          Costs use public list prices. If you have a negotiated rate with a provider, add a discount or your own prices for a model here.
          Running the model yourself? Use <strong>Model prices</strong> below instead. Changes apply to events received from now on.
        </p>
        {overrides.length > 0 && (
          <table className="mb-4 w-full text-sm">
            <thead className="text-left text-foreground/60">
              <tr>
                <th className="py-1 font-normal">Provider</th>
                <th className="font-normal">Model</th>
                <th className="font-normal">From</th>
                <th className="font-normal">Price</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {overrides.map((o) => (
                <tr key={`${o.provider}/${o.model}/${o.effectiveFrom}`} className="border-t border-foreground/10">
                  <td className="py-1.5">{o.provider}</td>
                  <td>{o.model === "*" ? "all models" : o.model}</td>
                  <td>{o.effectiveFrom}</td>
                  <td>
                    {o.discountPct !== null
                      ? `${Number(o.discountPct)}% off list`
                      : `$${Number(o.inputPerMtok)} in / $${Number(o.outputPerMtok)} out per 1M`}
                  </td>
                  <td className="text-right">
                    <form action={deleteOverride.bind(null, app.id, o.provider, o.model, o.effectiveFrom)}>
                      <button type="submit" className="text-xs underline">
                        Remove
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <form action={addOverride.bind(null, app.id)} className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Input name="provider" required placeholder="Provider, e.g. self-hosted" />
          <Input name="model" placeholder="Model (blank = all)" />
          <Input name="effectiveFrom" placeholder="From YYYY-MM-DD" />
          <Input name="discountPct" inputMode="decimal" placeholder="Discount %" />
          <Input name="inputPerMtok" inputMode="decimal" placeholder="or input $/1M" />
          <Input name="outputPerMtok" inputMode="decimal" placeholder="output $/1M" />
          <Input name="cachedPerMtok" inputMode="decimal" placeholder="cached $/1M (optional)" />
          <Button type="submit">Add</Button>
        </form>
      </Card>

      <Card title="Model prices ($/1M tokens)">
        <div id="model-prices" className="flex flex-col gap-3 text-sm">
          <p className="text-foreground/70">
            For models with no list price — self-hosted Qwen on vLLM or Ollama, or anything unlisted. Price it from your GPU cost: hourly
            cost divided by sustained tokens per hour (for example $1.80/hour at 1,800 tokens/second is about $0.28 per 1M tokens). These
            prices win over the list table, apply to events received from now on, and can also be set with{" "}
            <Code>POST /api/v1/model-prices</Code>.
          </p>
          {modelPrices.length > 0 && (
            <table className="w-full">
              <thead className="text-left text-foreground/60">
                <tr>
                  <th className="py-1 font-normal">Provider</th>
                  <th className="font-normal">Model</th>
                  <th className="font-normal">Input $/1M</th>
                  <th className="font-normal">Output $/1M</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {modelPrices.map((r) => (
                  <tr key={`${r.provider}/${r.model}`} className="border-t border-foreground/10">
                    <td className="py-1.5">{r.provider}</td>
                    <td>{r.model}</td>
                    <td>${Number(r.inputPerMtok)}</td>
                    <td>${Number(r.outputPerMtok)}</td>
                    <td className="text-right">
                      <form action={deleteModelPrice.bind(null, app.id, r.provider, r.model)}>
                        <button type="submit" className="text-xs underline">
                          Remove
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <form action={saveModelPrice.bind(null, app.id)} className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Input name="provider" placeholder="Provider (self-hosted)" defaultValue="self-hosted" />
            <Input name="model" required placeholder="Model, e.g. Qwen/Qwen3-32B" />
            <Input name="inputPerMtok" inputMode="decimal" required placeholder="Input $/1M" />
            <Input name="outputPerMtok" inputMode="decimal" required placeholder="Output $/1M" />
            <Button type="submit">Save price</Button>
          </form>
        </div>
      </Card>

      <Card title="Unpriced models">
        {unpriced.length === 0 ? (
          <p className="text-sm text-foreground/70">Every model seen in the last 90 days has a price.</p>
        ) : (
          <>
            <p className="mb-2 text-sm text-foreground/70">
              These models have no list price (self-hosted models never do), so their cost shows as zero. Add your own price above in
              $/1M tokens, or send <Code>costUsd</Code> from the SDK. Token caps still count them either way.
            </p>
            <ul className="text-sm">
              {unpriced.map((m) => (
                <li key={m.key}>
                  <Code>{m.key}</Code> – {m.unpriced} requests
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card title="Danger zone" className="border-red-600/30">
        <div className="flex flex-col gap-4 text-sm">
          <form action={deleteAppData.bind(null, app.id)} className="flex flex-wrap items-center gap-2">
            <span className="w-full text-foreground/70">Delete all AI events, RevenueCat events and subscriber data. Keys stay.</span>
            <Input name="confirm" required placeholder={`Type "${app.name}"`} />
            <Button variant="danger" type="submit">
              Delete data
            </Button>
          </form>
          <form action={deleteApp.bind(null, app.id)} className="flex flex-wrap items-center gap-2">
            <span className="w-full text-foreground/70">Delete the app and everything in it.</span>
            <Input name="confirm" required placeholder={`Type "${app.name}"`} />
            <Button variant="danger" type="submit">
              Delete app
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
