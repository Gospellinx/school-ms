"use client";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { useApi } from "@/lib/api";

/** Asks a parent to read the privacy notice and agree, until they have answered the current version. */
export function ConsentBanner() {
  const { data } = useApi<{ needed: boolean }>("parent/privacy");
  if (!data?.needed) return null;
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-3xl border border-brand-200 bg-brand-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-3 text-sm">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
        <span><span className="font-semibold">Please review how the school uses your family’s data.</span> It takes a minute, and you choose what you agree to.</span>
      </p>
      <Link href="/parent/privacy" className={buttonClass("primary", "sm")}>Review and agree</Link>
    </div>
  );
}
