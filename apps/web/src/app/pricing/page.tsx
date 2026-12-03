"use client";
import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { MarketingFrame } from "@/components/marketing/chrome";
import { Loading } from "@/components/ui/feedback";
import { publicApi } from "@/lib/admissions";
import type { Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString("en-NG")}`;

const FAQ = [
  ["How is the bill worked out?", "Price per student × the students on your roll when you pay, once a term. Pay online with Paystack or by bank transfer."],
  ["What happens after the 30-day trial?", "Choose a plan. If you do nothing, your school moves to the Free plan: your records stay, and paid features lock until you subscribe."],
  ["Is there a setup fee?", "No. We help you import students, staff and fees at no cost."],
  ["What if we pay late?", "You keep every feature for 14 days after your term ends, so results and fees are never interrupted mid-week."],
];

export default function Pricing() {
  const [plans, setPlans] = React.useState<Plan[] | null>(null);
  const [students, setStudents] = React.useState(300);
  React.useEffect(() => { publicApi<Plan[]>("plans").then(setPlans, () => setPlans([])); }, []);
  return (
    <MarketingFrame>
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Simple pricing per student</h1>
        <p className="mt-3 text-lg text-muted">Every plan starts with a <span className="font-semibold text-peak-700">30-day free trial</span> of everything. No setup fee.</p>
      </div>
      <div className="mx-auto mt-8 flex max-w-md flex-col items-center gap-2">
        <label htmlFor="students" className="text-sm font-semibold">Students in your school: {students}</label>
        <input id="students" type="range" min={20} max={2000} step={10} value={students} onChange={(e) => setStudents(Number(e.target.value))} className="w-full accent-brand-600" />
      </div>
      {plans === null ? <Loading /> : (
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {plans.map((p) => {
            const over = p.studentLimit !== null && students > p.studentLimit;
            return (
              <div key={p.key} className={cn("flex flex-col rounded-3xl bg-white p-6", p.highlighted ? "ring-2 ring-brand-600" : "")}>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold">{p.name}</h2>
                  {p.highlighted ? <span className="rounded-lg bg-peak-50 px-2.5 py-1 text-xs font-semibold text-peak-700">Most chosen</span> : null}
                </div>
                <p className="mt-3 text-4xl font-bold">{p.priceKobo ? naira(p.priceKobo) : "₦0"}<span className="text-base font-medium text-muted">{p.priceKobo ? " /student/term" : ""}</span></p>
                <p className="mt-1 text-sm text-muted">{p.studentLimit ? `Up to ${p.studentLimit} students` : "Any number of students"}</p>
                <p className="mt-3 rounded-2xl bg-canvas px-3 py-2 text-sm">
                  {over ? `Not for ${students} students` : p.priceKobo ? <>About <span className="font-semibold">{naira(p.priceKobo * students)}</span> a term for {students} students</> : "Free for ever"}
                </p>
                <ul className="mt-5 grid flex-1 content-start gap-2 text-sm">
                  {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-orchid-500" /> {f}</li>)}
                </ul>
                <Link href="/register" className={cn("mt-6 flex h-11 items-center justify-center rounded-xl font-semibold", p.highlighted ? "bg-brand-600 text-white hover:bg-brand-700" : "border border-line hover:bg-canvas")}>Start free trial</Link>
              </div>
            );
          })}
        </div>
      )}
      <div className="mx-auto mt-16 grid max-w-3xl gap-4">
        <h2 className="text-2xl font-bold tracking-tight">Questions</h2>
        {FAQ.map(([q, a]) => <div key={q} className="rounded-2xl bg-white p-5"><p className="font-semibold">{q}</p><p className="mt-1 text-muted">{a}</p></div>)}
      </div>
    </MarketingFrame>
  );
}
