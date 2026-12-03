import Link from "next/link";
import { Logo } from "@/components/shell/logo";

/** Header and footer for LearnPeak's own public pages (pricing, partners). */
export function MarketingFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-1 text-sm font-semibold">
            <Link href="/pricing" className="rounded-xl px-3 py-2 text-muted hover:text-ink">Pricing</Link>
            <Link href="/partners" className="hidden rounded-xl px-3 py-2 text-muted hover:text-ink sm:block">Partners</Link>
            <Link href="/" className="rounded-xl px-3 py-2 text-muted hover:text-ink">Sign in</Link>
            <Link href="/register" className="rounded-xl bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">Start free</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-16">{children}</main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} LearnPeak. School management and exam prep for Nigerian schools.</p>
          <p className="flex gap-4"><Link href="/pricing">Pricing</Link><Link href="/partners">Become a partner</Link></p>
        </div>
      </footer>
    </div>
  );
}
