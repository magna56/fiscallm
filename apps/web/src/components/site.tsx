import Link from "next/link";
import { LogoMark } from "./logo-mark";
import type { ReactNode } from "react";

export const CONTACT = "theaicommit@gmail.com";

export const REPO = "https://github.com/magna56/fiscallm";

/** GitHub mark plus a star, for the "Star on GitHub" buttons. */
export function GitHubStar({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <path d="M8 .2a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.88.87 2.34.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 .2Z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <LogoMark className="h-7 w-7 drop-shadow-sm" />
      FiscaLLM
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-black/5">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-3.5">
        <Link href="/">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-sm sm:gap-2">
          <Link href="/pricing-planner" className="hidden rounded-full px-3 py-1.5 text-muted hover:text-foreground sm:block">
            Pricing planner
          </Link>
          <Link href="/for-teams" className="hidden rounded-full px-3 py-1.5 text-muted hover:text-foreground lg:block">
            For teams
          </Link>
          <a href={REPO} className="flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1.5 font-medium hover:bg-black/[0.03]">
            <GitHubStar />
            <span className="hidden sm:inline">Star</span>
          </a>
          <Link href="/docs" className="rounded-full px-3 py-1.5 text-muted hover:text-foreground">
            Docs
          </Link>
          <Link href="/login" className="hidden rounded-full px-3 py-1.5 text-muted hover:text-foreground sm:block">
            Sign in
          </Link>
          <Link href="/login" className="rounded-full bg-foreground px-4 py-1.5 font-medium text-white transition hover:opacity-85">
            Start free
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-black/5">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted">
        <div className="flex flex-col gap-1">
          <Logo />
          <span className="text-xs">
            Built by{" "}
            <a href="https://www.linkedin.com/in/mayur-agnani/" rel="noopener" className="underline hover:text-foreground">
              Mayur
            </a>
            , open source (MIT), no paid plans
          </span>
          <a href={REPO} className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full border border-black/10 px-3 py-1 text-xs font-medium text-foreground hover:bg-black/[0.03]">
            <GitHubStar className="h-3.5 w-3.5" /> Star FiscaLLM on GitHub
          </a>
        </div>
        <nav className="flex flex-wrap gap-5">
          <Link href="/docs" className="hover:text-foreground">Docs</Link>
          <Link href="/pricing-planner" className="hover:text-foreground">Pricing planner</Link>
          <Link href="/for-teams" className="hover:text-foreground">For teams</Link>
          <Link href="/how-it-works" className="hover:text-foreground">How it works</Link>
          <Link href="/integrations" className="hover:text-foreground">Integrations</Link>
          <Link href="/mcp" className="hover:text-foreground">MCP server</Link>
          <Link href="/stripe" className="hover:text-foreground">Stripe</Link>
          <Link href="/coverage" className="hover:text-foreground">What&apos;s covered</Link>
          <Link href="/guides" className="hover:text-foreground">Guides</Link>
          <Link href="/llm-pricing" className="hover:text-foreground">LLM pricing</Link>
          <Link href="/compare" className="hover:text-foreground">Compare</Link>
          <Link href="/roadmap" className="hover:text-foreground">Roadmap</Link>
          <Link href="/changelog" className="hover:text-foreground">Changelog</Link>
          <a href="https://github.com/magna56/fiscallm" className="hover:text-foreground">GitHub</a>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <a href={`mailto:${CONTACT}`} className="hover:text-foreground">{CONTACT}</a>
        </nav>
      </div>
    </footer>
  );
}

/** Long-form text pages: docs, privacy, terms. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 pb-16 pt-10 text-[15px] leading-relaxed [&_a]:text-accent [&_a]:underline [&_code]:rounded [&_code]:bg-black/[0.04] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_h1]:mb-2 [&_h1]:text-4xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h2]:mt-12 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-semibold [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-3 [&_p]:text-foreground/80 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-black/5 [&_pre]:bg-[#fafafc] [&_pre]:p-4 [&_pre]:text-xs [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-4 [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-black/5 [&_td]:py-2 [&_td]:pr-3 [&_th]:py-2 [&_th]:pr-3 [&_th]:text-left [&_th]:font-medium [&_ul]:list-disc [&_ul]:pl-5">
      {children}
    </div>
  );
}
