import Link from "next/link";
import { cn } from "@/lib/utils";
import { WORDMARK_DOT, WORDMARK_LEARN, WORDMARK_PEAK, WORDMARK_VIEWBOX } from "./wordmark-paths";

/**
 * The LearnPeak wordmark: "learn" in deep blue, "peak" in royal blue, and a green dot (the
 * student) as the full stop. `light` is for dark brand backgrounds.
 */
export function Wordmark({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <svg viewBox={WORDMARK_VIEWBOX} className={cn("h-6 w-auto", className)} role="img" aria-label="LearnPeak">
      <path d={WORDMARK_LEARN} className={light ? "fill-white" : "fill-brand-900"} />
      <path d={WORDMARK_PEAK} className={light ? "fill-brand-300" : "fill-brand-600"} />
      <circle {...WORDMARK_DOT} className={light ? "fill-orchid-400" : "fill-orchid-500"} />
    </svg>
  );
}

/** The app icon: a rising line to the peak, ending at the green dot, in a royal blue tile. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-9 w-9", className)} aria-hidden="true">
      <rect width="64" height="64" rx="16" className="fill-brand-600" />
      <polyline points="12,46 26,26 35,37 49,17" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="49" cy="17" r="6" className="fill-orchid-400" />
    </svg>
  );
}

/** The LearnPeak logo as a home link. */
export function Logo({ href = "/", light = false, className }: { href?: string; light?: boolean; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center", className)} aria-label="LearnPeak home">
      <Wordmark light={light} className="h-[1.6rem]" />
    </Link>
  );
}
