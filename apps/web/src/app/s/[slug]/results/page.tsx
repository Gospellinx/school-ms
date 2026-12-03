"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { Printer, Ticket } from "lucide-react";
import { PublicFrame } from "@/components/admissions/public-frame";
import { ReportCardSheet } from "@/components/pages/report-card";
import { Card } from "@/components/ui/card";
import { ErrorNote } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/input";
import { publicApi } from "@/lib/admissions";
import type { ReportCard } from "@/lib/types";

export default function ResultChecker() {
  const { slug } = useParams<{ slug: string }>();
  const [result, setResult] = React.useState<{ usesLeft: number; report: ReportCard } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  async function check(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      setResult(await publicApi(`schools/${slug}/result-check`, { method: "POST", body: { admissionNumber: String(f.get("admissionNumber")).trim(), pin: String(f.get("pin")) } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PublicFrame slug={slug}>
      {(site, accent) =>
        result ? (
          <div className="grid gap-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">This card has {result.usesLeft} {result.usesLeft === 1 ? "check" : "checks"} left this term.</p>
              <div className="flex gap-2">
                <button onClick={() => setResult(null)} className="h-10 rounded-xl border border-line bg-white px-4 text-sm font-semibold">Check another</button>
                <button onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white" style={{ background: accent }}><Printer className="h-4 w-4" /> Print</button>
              </div>
            </div>
            <ReportCardSheet rc={result.report} />
          </div>
        ) : (
          <Card className="mx-auto max-w-md">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: accent }}><Ticket className="h-6 w-6" /></span>
            <h1 className="text-2xl font-bold tracking-tight">Check a result</h1>
            <p className="mt-1 text-sm text-muted">Enter the admission number and the PIN on the scratch card bought from {site.school.name}.</p>
            <form className="mt-5 grid gap-4" onSubmit={check}>
              <ErrorNote>{error}</ErrorNote>
              <div><Label htmlFor="adm">Admission number</Label><Input id="adm" name="admissionNumber" placeholder="GCIS/2024/001" required autoComplete="off" /></div>
              <div><Label htmlFor="pin">Card PIN</Label><Input id="pin" name="pin" inputMode="numeric" placeholder="1234 5678 9012" required autoComplete="off" className="font-mono tracking-widest" /></div>
              <button disabled={busy} className="h-12 rounded-2xl font-semibold text-white disabled:opacity-60" style={{ background: accent }}>{busy ? "Checking…" : "Show result"}</button>
              <p className="text-xs text-muted">A check is only used when a result is shown. Parents with the LearnPeak app can see results there without a card.</p>
            </form>
          </Card>
        )
      }
    </PublicFrame>
  );
}
