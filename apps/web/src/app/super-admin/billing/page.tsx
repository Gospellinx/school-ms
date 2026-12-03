"use client";
import * as React from "react";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { api, useApi } from "@/lib/api";
import { naira, shortDate } from "@/lib/format";
import { planLabel, type EffectivePlan, type Plan } from "@/lib/plans";
import { useAction } from "@/lib/useAction";

interface Bill { id: string; reference: string; amountKobo: number; status: string; createdAt: string; planKey: string }
interface Sub { id: string; name: string; slug: string; planKey: string; plan: EffectivePlan; students: number; termKobo: number; paidKobo: number; lastBill: Bill | null; partnerId: string | null }
const STATUS_TONE: Record<EffectivePlan["status"], Tone> = { trial: "blue", active: "green", grace: "amber", lapsed: "red", free: "gray" };

export default function PlatformBilling() {
  const plans = useApi<Plan[]>("platform/plans");
  const subs = useApi<Sub[]>("platform/subscriptions");
  const [editing, setEditing] = React.useState<Plan | null>(null);
  const [school, setSchool] = React.useState<Sub | null>(null);
  const a = useAction();
  const rows = subs.data ?? [];
  const paying = rows.filter((s) => s.plan.status === "active" || s.plan.status === "grace");
  return (
    <>
      <PageHeader title="Billing" subtitle="Prices per student per term, each school’s plan, and subscription bills." />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card><p className="text-sm text-muted">Schools</p><p className="mt-1 text-3xl font-bold">{rows.length}</p></Card>
        <Card><p className="text-sm text-muted">Paying</p><p className="mt-1 text-3xl font-bold">{paying.length}</p></Card>
        <Card><p className="text-sm text-muted">On trial</p><p className="mt-1 text-3xl font-bold">{rows.filter((s) => s.plan.status === "trial").length}</p></Card>
        <Card><p className="text-sm text-muted">Collected</p><p className="mt-1 text-3xl font-bold">{naira(rows.reduce((t, s) => t + s.paidKobo, 0), { compact: true })}</p></Card>
      </div>
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <Card className="mb-5">
        <CardHeader title="Plans" subtitle="What schools see on the pricing page. Changes apply to the next bill." />
        <Async data={plans.data} error={plans.error}>
          {(ps) => (
            <div className="grid gap-4 md:grid-cols-3">
              {ps.map((p) => (
                <div key={p.key} className="rounded-2xl border border-line p-4">
                  <div className="flex items-start justify-between">
                    <p className="font-bold">{p.name} {p.highlighted ? <Badge tone="orchid">Featured</Badge> : null}</p>
                    <Button size="icon" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button>
                  </div>
                  <p className="text-2xl font-bold">{naira(p.priceKobo)}<span className="text-sm font-medium text-muted"> /student/term</span></p>
                  <p className="text-xs text-muted">{p.studentLimit ? `Up to ${p.studentLimit} students` : "No student limit"}</p>
                  <ul className="mt-2 list-disc pl-5 text-sm text-muted">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
        </Async>
      </Card>
      <Card>
        <CardHeader title="Schools" />
        <Async data={subs.data} error={subs.error}>
          {(list) => (
            <Table>
              <THead><tr><TH>School</TH><TH>Plan</TH><TH>Students</TH><TH>This term</TH><TH>Last bill</TH><TH /></tr></THead>
              <tbody>
                {list.map((s) => (
                  <TR key={s.id}>
                    <TD className="font-semibold">{s.name}</TD>
                    <TD>
                      <Badge tone={STATUS_TONE[s.plan.status]}>{planLabel(s.plan)}</Badge>
                      <span className="block text-xs text-muted">{s.plan.status === "trial" ? (s.plan.trialEndsAt ? `Ends ${shortDate(s.plan.trialEndsAt)}` : "Complimentary") : s.plan.paidUntil ? `Paid to ${shortDate(s.plan.paidUntil)}` : ""}</span>
                    </TD>
                    <TD>{s.students}</TD>
                    <TD>{naira(s.termKobo)}</TD>
                    <TD>
                      {s.lastBill ? (
                        <>
                          {naira(s.lastBill.amountKobo)} <Badge tone={s.lastBill.status === "paid" ? "green" : "amber"}>{s.lastBill.status}</Badge>
                          {s.lastBill.status !== "paid" ? <Button size="sm" variant="ghost" disabled={a.busy} onClick={() => { if (confirm(`Mark ${s.lastBill!.reference} paid by transfer?`)) void a.run(() => api(`platform/subscriptions/${s.lastBill!.id}/paid`, { method: "POST" }), "Marked paid.").then(subs.reload); }}>Mark paid</Button> : null}
                        </>
                      ) : <span className="text-muted">—</span>}
                    </TD>
                    <TD className="text-right"><Button size="sm" variant="outline" onClick={() => setSchool(s)}>Change plan</Button></TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          )}
        </Async>
      </Card>
      {editing ? <PlanDialog plan={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void plans.reload(); }} /> : null}
      {school ? <SchoolPlanDialog sub={school} plans={plans.data ?? []} onClose={() => setSchool(null)} onDone={() => { setSchool(null); void subs.reload(); }} /> : null}
    </>
  );
}

function PlanDialog({ plan, onClose, onDone }: { plan: Plan; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const limit = Number(f.get("limit"));
    const r = await a.run(() =>
      api(`platform/plans/${plan.key}`, {
        method: "PATCH",
        body: {
          name: f.get("name"),
          priceKobo: Math.round(Number(f.get("price")) * 100),
          studentLimit: limit > 0 ? limit : null,
          features: String(f.get("features")).split("\n").map((x) => x.trim()).filter(Boolean),
          highlighted: f.get("highlighted") === "on",
        },
      }),
    );
    if (r) onDone();
  }
  return (
    <Dialog open onClose={onClose} title={`Edit ${plan.name}`}>
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Name</Label><Input name="name" defaultValue={plan.name} required /></div>
          <div><Label>₦ per student per term</Label><Input name="price" type="number" min={0} step="0.01" defaultValue={plan.priceKobo / 100} required /></div>
          <div><Label>Student limit (blank = none)</Label><Input name="limit" type="number" min={0} defaultValue={plan.studentLimit ?? ""} /></div>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="highlighted" defaultChecked={plan.highlighted} className="h-4 w-4 accent-brand-600" /> Featured</label>
        </div>
        <div><Label>Features (one per line)</Label><Textarea name="features" rows={6} defaultValue={plan.features.join("\n")} /></div>
        <Button disabled={a.busy}>Save plan</Button>
      </form>
    </Dialog>
  );
}

function SchoolPlanDialog({ sub, plans, onClose, onDone }: { sub: Sub; plans: Plan[]; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  const [key, setKey] = React.useState(sub.planKey);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const trial = f.get("trialEndsAt") as string | null;
    const paid = f.get("paidUntil") as string | null;
    const body: Record<string, unknown> = { planKey: key };
    if (key === "trial") body.trialEndsAt = trial ? new Date(`${trial}T23:59:00+01:00`).toISOString() : null;
    else if (key !== "free") body.paidUntil = paid || null;
    const r = await a.run(() => api(`platform/schools/${sub.id}/plan`, { method: "PATCH", body }));
    if (r) onDone();
  }
  return (
    <Dialog open onClose={onClose} title={`Plan for ${sub.name}`} subtitle="For deals agreed by phone or paid by bank transfer.">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label>Plan</Label>
          <Select value={key} onChange={(e) => setKey(e.target.value)} className="w-full">
            <option value="trial">Free trial (everything)</option>
            {plans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </Select>
        </div>
        {key === "trial" ? <div><Label>Trial ends (blank = complimentary, no end)</Label><Input name="trialEndsAt" type="date" defaultValue={sub.plan.trialEndsAt?.slice(0, 10) ?? ""} /></div> : null}
        {key !== "trial" && key !== "free" ? <div><Label>Paid until</Label><Input name="paidUntil" type="date" defaultValue={sub.plan.paidUntil ?? ""} required /></div> : null}
        <Button disabled={a.busy}>Save</Button>
      </form>
    </Dialog>
  );
}
