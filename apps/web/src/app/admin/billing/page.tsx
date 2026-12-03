"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Check, CreditCard, Gift, Users } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Async, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { api, useApi } from "@/lib/api";
import { longDate, naira, shortDate } from "@/lib/format";
import { planLabel, type EffectivePlan, type Plan } from "@/lib/plans";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/utils";

interface Overview {
  plan: EffectivePlan;
  students: number;
  coversUntil: string;
  paystackReady: boolean;
  plans: (Plan & { termKobo: number })[];
  bills: { id: string; planKey: string; periodLabel: string; students: number; amountKobo: number; status: string; reference: string; createdAt: string; paidAt: string | null }[];
}

export default function BillingPage() {
  const q = useSearchParams();
  const data = useApi<Overview>("billing");
  const a = useAction();
  const reference = q.get("reference") ?? q.get("trxref");

  React.useEffect(() => {
    if (!reference) return;
    void a.run(() => api<{ status: string }>(`billing/verify/${reference}`), (r) => (r.status === "paid" ? "Payment received. Your plan is now on." : `Paystack says the payment is ${r.status}.`)).then(() => data.reload());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  async function upgrade(planKey: string) {
    const r = await a.run(() => api<{ authorizationUrl: string }>("billing/checkout", { method: "POST", body: { planKey } }));
    if (r) window.location.href = r.authorizationUrl;
  }

  return (
    <>
      <PageHeader title="Billing" subtitle="Your LearnPeak plan. Prices are per student per term, for students in a class." />
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <Async data={data.data} error={data.error}>
        {(o) => (
          <div className="grid gap-5">
            <Card className="grid gap-4 sm:grid-cols-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Gift className="h-5 w-5" /></span>
                <div><p className="text-xs text-muted">Current plan</p><p className="font-bold">{planLabel(o.plan)}</p></div>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orchid-100 text-orchid-600"><CreditCard className="h-5 w-5" /></span>
                <div>
                  <p className="text-xs text-muted">{o.plan.status === "trial" ? "Trial ends" : "Paid until"}</p>
                  <p className="font-bold">{o.plan.status === "trial" ? (o.plan.trialEndsAt ? longDate(o.plan.trialEndsAt) : "No end date (pilot school)") : o.plan.paidUntil ? longDate(o.plan.paidUntil) : "Not paid"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><Users className="h-5 w-5" /></span>
                <div><p className="text-xs text-muted">Students in classes</p><p className="font-bold">{o.students}{o.plan.studentLimit ? ` of ${o.plan.studentLimit} allowed` : ""}</p></div>
              </div>
            </Card>
            {o.plan.status === "grace" ? <ErrorNote>Your paid term has ended. Pay for this term to keep your plan; otherwise the school moves to the free plan.</ErrorNote> : null}
            {o.plan.status === "lapsed" ? <ErrorNote>Your trial or plan has ended, so the school is on the free plan. AI, the autopilot and the paid features are paused until you pay.</ErrorNote> : null}

            <div className="grid gap-5 md:grid-cols-3">
              {o.plans.map((p) => {
                const current = o.plan.key === p.key && o.plan.status !== "lapsed";
                return (
                  <Card key={p.key} className={cn("flex flex-col", p.highlighted && "ring-2 ring-brand-600")}>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-brand-600">{p.name}</p>
                      {p.highlighted ? <Badge tone="amber">Most popular</Badge> : null}
                    </div>
                    <p className="mt-2 text-3xl font-bold">{p.priceKobo ? naira(p.priceKobo) : "₦0"}<span className="text-sm font-medium text-muted"> / student / term</span></p>
                    {p.priceKobo ? <p className="mt-1 text-sm text-muted">{naira(p.termKobo)} this term for {o.students} students, to {shortDate(o.coversUntil)}</p> : <p className="mt-1 text-sm text-muted">Up to {p.studentLimit} students</p>}
                    <ul className="mt-4 flex flex-1 flex-col gap-2 text-sm">
                      {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {f}</li>)}
                    </ul>
                    <div className="mt-5">
                      {current ? (
                        <Button variant="outline" className="w-full" disabled>Your plan</Button>
                      ) : p.priceKobo ? (
                        <Button className="w-full" disabled={a.busy || !o.paystackReady} onClick={() => void upgrade(p.key)}>
                          {o.paystackReady ? `Pay ${naira(p.termKobo)} with Paystack` : "Online payment not set up yet"}
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                );
              })}
            </div>

            <Card>
              <CardHeader title="Bills" subtitle="Each term's bill from LearnPeak. Pay by card, bank transfer or USSD through Paystack." />
              {o.bills.length ? (
                <Table>
                  <THead><tr><TH>Date</TH><TH>Plan</TH><TH>Students</TH><TH>Amount</TH><TH>Status</TH><TH>Reference</TH></tr></THead>
                  <tbody>
                    {o.bills.map((b) => (
                      <TR key={b.id}>
                        <TD>{shortDate(b.createdAt)}</TD>
                        <TD className="font-semibold">{b.periodLabel}</TD>
                        <TD>{b.students}</TD>
                        <TD>{naira(b.amountKobo)}</TD>
                        <TD><Badge tone={b.status === "paid" ? "green" : "amber"}>{b.status === "paid" ? `Paid ${shortDate(b.paidAt)}` : "Waiting for payment"}</Badge></TD>
                        <TD className="font-mono text-xs">{b.reference}</TD>
                      </TR>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <p className="text-sm text-muted">No bills yet.</p>
              )}
            </Card>
          </div>
        )}
      </Async>
    </>
  );
}
