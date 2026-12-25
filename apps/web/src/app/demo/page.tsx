import type { Metadata } from "next";
import Link from "next/link";
import { DemoDashboard } from "@/components/demo-dashboard";
import { ReplayDemo } from "@/components/replay-demo";
import { findModel } from "@/lib/models";
import { actionCost } from "@/lib/plan";
import { SiteFooter, SiteHeader } from "@/components/site";

export const metadata: Metadata = {
  title: "Live demo · FiscaLLM",
  alternates: { canonical: "/demo" },
  description: "Plan price vs what the store really paid you, and a dry run of what usage limits would have saved, on a sample AI app. No sign-up.",
};

const MODEL = findModel("claude-sonnet-5-5")!;

export default function DemoPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-[#f7f7fb]">
      <SiteHeader />
      <div className="border-b border-black/5 bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-2.5 text-sm">
          <span className="text-muted">Sample data. This is the dashboard you get, with your own users in it.</span>
          <Link href="/login" className="font-medium text-accent hover:underline">
            Start free →
          </Link>
        </div>
      </div>
      <ReplayDemo costPerAction={actionCost(MODEL.price)} modelName={MODEL.name} />
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <h2 className="text-xl font-semibold tracking-tight">3. The dashboard</h2>
      </div>
      <DemoDashboard />
      <SiteFooter />
    </div>
  );
}
