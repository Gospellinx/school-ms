"use client";
import * as React from "react";
import { Handshake, Plus } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/input";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { api, useApi } from "@/lib/api";
import { naira, phone, shortDate } from "@/lib/format";
import { useAction } from "@/lib/useAction";

interface Partner { id: string; fullName: string; email: string; phone: string; company: string | null; city: string | null; code: string; commissionPct: number; status: "applied" | "active" | "paused"; createdAt: string; schools: number; commissionEarnedKobo: number }

export default function Partners() {
  const list = useApi<Partner[]>("platform/partners");
  const [adding, setAdding] = React.useState(false);
  const a = useAction();
  const set = (p: Partner, body: Partial<Partner>, msg: string) => void a.run(() => api(`platform/partners/${p.id}`, { method: "PATCH", body }), msg).then(list.reload);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <>
      <PageHeader
        title="Partners"
        subtitle="Agents and resellers who sign schools up. They earn a share of each referred school’s first-year subscription."
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add partner</Button>}
      />
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <Card>
        <CardHeader title="All partners" subtitle={`New applications come from ${origin}/partners.`} />
        <Async data={list.data} error={list.error}>
          {(rows) => rows.length ? (
            <Table>
              <THead><tr><TH>Partner</TH><TH>Code</TH><TH>Schools</TH><TH>Earned</TH><TH>Status</TH><TH /></tr></THead>
              <tbody>
                {rows.map((p) => (
                  <TR key={p.id}>
                    <TD><span className="font-semibold">{p.fullName}</span><span className="block text-xs text-muted">{[p.company, p.city].filter(Boolean).join(", ")} · {phone(p.phone)} · {p.email}</span><span className="block text-xs text-muted">Since {shortDate(p.createdAt)}</span></TD>
                    <TD><code className="rounded bg-canvas px-1.5 py-0.5 text-xs">{p.code}</code><span className="block text-xs text-muted">{p.commissionPct}% first year</span></TD>
                    <TD>{p.schools}</TD>
                    <TD>{naira(p.commissionEarnedKobo)}</TD>
                    <TD><Badge tone={p.status === "active" ? "green" : p.status === "applied" ? "amber" : "gray"}>{p.status === "applied" ? "New" : p.status === "active" ? "Active" : "Paused"}</Badge></TD>
                    <TD className="text-right whitespace-nowrap">
                      {p.status !== "active" ? <Button size="sm" disabled={a.busy} onClick={() => set(p, { status: "active" }, `${p.fullName} is active. Their link: ${origin}/register?ref=${p.code}`)}>Approve</Button> : (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard?.writeText(`${origin}/register?ref=${p.code}`).then(() => a.setNotice("Sign-up link copied."))}>Copy link</Button>
                          <Button size="sm" variant="ghost" disabled={a.busy} onClick={() => set(p, { status: "paused" }, "Paused.")}>Pause</Button>
                        </>
                      )}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          ) : <Empty icon={Handshake} title="No partners yet">Share the partner page, or add someone you have agreed terms with.</Empty>}
        </Async>
      </Card>
      <PartnerDialog open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void list.reload(); }} />
    </>
  );
}

function PartnerDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => (f.get(k) as string) || undefined;
    const r = await a.run(() => api("platform/partners", { method: "POST", body: { fullName: f.get("fullName"), email: f.get("email"), phone: f.get("phone"), company: s("company"), city: s("city"), commissionPct: Number(f.get("pct")) } }));
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add a partner" subtitle="They are active straight away.">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label>Full name</Label><Input name="fullName" required /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Email</Label><Input name="email" type="email" required /></div>
          <div><Label>Phone</Label><Input name="phone" required /></div>
          <div><Label>Company</Label><Input name="company" /></div>
          <div><Label>City</Label><Input name="city" /></div>
          <div><Label>Commission %</Label><Input name="pct" type="number" min={0} max={100} defaultValue={30} required /></div>
        </div>
        <Button disabled={a.busy}>Save partner</Button>
      </form>
    </Dialog>
  );
}
