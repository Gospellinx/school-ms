"use client";
import * as React from "react";
import { CheckCircle2, Coins, Handshake, School } from "lucide-react";
import { MarketingFrame } from "@/components/marketing/chrome";
import { ErrorNote } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/input";
import { publicApi } from "@/lib/admissions";

export default function PartnersPage() {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  async function apply(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => (f.get(k) as string) || undefined;
    setBusy(true);
    setError(null);
    try {
      await publicApi("partners", { method: "POST", body: { fullName: f.get("fullName"), email: f.get("email"), phone: f.get("phone"), company: s("company"), city: s("city"), website: s("website") } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const points = [
    { icon: Coins, title: "30% of the first year", text: "You earn 30% of every subscription a school you bring pays in its first year." },
    { icon: School, title: "Schools trust a local face", text: "You introduce LearnPeak and help with setup. We handle the software, support and updates." },
    { icon: Handshake, title: "Your own sign-up link", text: "Schools register with your code, so every referral is tracked to you." },
  ];
  return (
    <MarketingFrame>
      <div className="grid gap-10 lg:grid-cols-[1fr_440px]">
        <div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Earn by bringing schools to LearnPeak</h1>
          <p className="mt-4 text-lg text-muted">For education consultants, school suppliers, ICT trainers and anyone who knows proprietors in their area.</p>
          <ul className="mt-8 grid gap-4">
            {points.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4 rounded-3xl bg-white p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
                <span><span className="block font-semibold">{title}</span><span className="text-muted">{text}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div className="h-fit rounded-3xl bg-white p-6">
          {done ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <CheckCircle2 className="h-10 w-10 text-orchid-500" />
              <p className="text-xl font-bold">Thanks, we have your details</p>
              <p className="text-muted">We will call you within two working days to agree terms and switch on your code.</p>
            </div>
          ) : (
            <form className="grid gap-4" onSubmit={apply}>
              <h2 className="text-xl font-bold">Apply to be a partner</h2>
              <ErrorNote>{error}</ErrorNote>
              <div><Label htmlFor="fullName">Full name</Label><Input id="fullName" name="fullName" required /></div>
              <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required /></div>
              <div><Label htmlFor="phone">Phone</Label><Input id="phone" name="phone" type="tel" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="company">Company (optional)</Label><Input id="company" name="company" /></div>
                <div><Label htmlFor="city">City</Label><Input id="city" name="city" /></div>
              </div>
              <input name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <button disabled={busy} className="h-12 rounded-2xl bg-brand-600 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{busy ? "Sending…" : "Apply"}</button>
            </form>
          )}
        </div>
      </div>
    </MarketingFrame>
  );
}
