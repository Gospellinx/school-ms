"use client";
import * as React from "react";
import { IdCard, Plus, Printer, Ticket } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select } from "@/components/ui/input";
import { Tabs } from "@/components/ui/tabs";
import { api, useApi } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { roleLabel, useStaff } from "@/lib/session";
import { TermSelect, useTerms } from "@/lib/terms";
import { className, type SchoolClass, type Staff, type Student } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/utils";

interface Batch { batch: string; termId: string; createdAt: string; total: number; sold: number; used: number }
interface CardRow { id: string; serial: string; pin: string; usesLeft: number; sold: boolean; student: string | null }
const pinGroups = (p: string) => p.replace(/(\d{4})(?=\d)/g, "$1 ");

export default function CardsPage() {
  const [tab, setTab] = React.useState("Result scratch cards");
  return (
    <>
      <PageHeader title="Cards" subtitle="Result-checker scratch cards to sell, and ID cards for students and staff." />
      <Tabs className="no-print mb-5" tabs={["Result scratch cards", "ID cards"]} value={tab} onChange={setTab} />
      {tab === "ID cards" ? <IdCards /> : <ScratchCards />}
    </>
  );
}

function ScratchCards() {
  const me = useStaff();
  const terms = useTerms();
  const batches = useApi<Batch[]>(terms.termId ? `result-pins?termId=${terms.termId}` : null);
  const [open, setOpen] = React.useState<string | null>(null);
  const a = useAction();
  async function make(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api<{ batch: string; created: number }>("result-pins", { method: "POST", body: { termId: terms.termId, count: Number(f.get("count")), usesPerPin: Number(f.get("uses")) } }), (r) => `${r.created} cards made. Print them below.`);
    if (r) { setOpen(r.batch); void batches.reload(); }
  }
  return (
    <div className="grid gap-5">
      <div className="no-print grid gap-5 lg:grid-cols-[360px_1fr]">
        <Card>
          <CardHeader title="Make cards" subtitle={`Families check results at ${me.school.slug ? `/s/${me.school.slug}/results` : "your website"} with the child's admission number and the PIN.`} />
          <form className="grid gap-4" onSubmit={make}>
            <ErrorNote>{a.error}</ErrorNote>
            <SuccessNote>{a.notice}</SuccessNote>
            <div><Label>Term</Label><TermSelect sessions={terms.sessions} value={terms.termId} onChange={terms.setTermId} className="w-full" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="count">How many</Label><Input id="count" name="count" type="number" min={1} max={2000} defaultValue={100} required /></div>
              <div><Label htmlFor="uses">Checks per card</Label><Input id="uses" name="uses" type="number" min={1} max={20} defaultValue={5} required /></div>
            </div>
            <Button disabled={a.busy || !terms.termId}><Plus className="h-4 w-4" /> Make cards</Button>
            <p className="text-xs text-muted">A card works for one term and locks to the first child who uses it. Results that are not released, or are held for unpaid fees, do not use up a check.</p>
          </form>
        </Card>
        <Card>
          <CardHeader title="Batches this term" />
          <Async data={batches.data} error={batches.error}>
            {(rows) => rows.length ? (
              <ul className="flex flex-col gap-2">
                {rows.map((b) => (
                  <li key={b.batch}>
                    <button onClick={() => setOpen(b.batch)} className={cn("flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left", open === b.batch ? "border-brand-400 bg-brand-50" : "border-line")}>
                      <span><span className="font-semibold">{b.total} cards</span><span className="block text-xs text-muted">Made {dateTime(b.createdAt)}</span></span>
                      <span className="flex gap-1.5"><Badge tone="blue">{b.sold} sold</Badge><Badge tone="green">{b.used} used</Badge></span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Empty icon={Ticket} title="No cards for this term yet">Make a batch, print it on card paper, cut along the lines and sell through the bursary.</Empty>}
          </Async>
        </Card>
      </div>
      {open ? <BatchSheet batch={open} schoolName={me.school.name} slug={me.school.slug} /> : null}
    </div>
  );
}

function BatchSheet({ batch, schoolName, slug }: { batch: string; schoolName: string; slug: string }) {
  const cards = useApi<CardRow[]>(`result-pins/batches/${encodeURIComponent(batch)}`);
  const a = useAction();
  const site = typeof window === "undefined" ? `/s/${slug}/results` : `${window.location.host}/s/${slug}/results`;
  return (
    <Card className="print-sheet">
      <CardHeader
        className="no-print"
        title="Print sheet"
        subtitle="Ten cards per A4 page. Keep this sheet safe: anyone with a PIN can check that child's result."
        action={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={a.busy} onClick={() => void a.run(() => api(`result-pins/batches/${encodeURIComponent(batch)}/sold`, { method: "POST" }), "Marked as sold.").then(() => cards.reload())}>Mark all sold</Button>
            <Button size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          </div>
        }
      />
      <SuccessNote className="no-print mb-3">{a.notice}</SuccessNote>
      <Async data={cards.data} error={cards.error}>
        {(rows) => (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2 print:gap-2">
            {rows.map((c) => (
              <div key={c.id} className="break-inside-avoid rounded-xl border-2 border-dashed border-line p-3 text-sm">
                <div className="flex items-center justify-between"><p className="font-bold">{schoolName}</p><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Result checker</p></div>
                <p className="mt-2 text-xs text-muted">Serial {c.serial}</p>
                <p className="mt-1 rounded-lg bg-canvas px-2 py-1.5 text-center font-mono text-lg font-bold tracking-widest">{pinGroups(c.pin)}</p>
                <p className="mt-1.5 text-[11px] leading-snug text-muted">Go to {site}, enter the admission number and this PIN. Valid for {c.usesLeft} checks this term.</p>
                {c.student ? <p className="no-print mt-1 text-[11px] font-semibold text-emerald-700">Used by {c.student}</p> : null}
              </div>
            ))}
          </div>
        )}
      </Async>
    </Card>
  );
}

function IdCards() {
  const me = useStaff();
  const { data: classes } = useApi<SchoolClass[]>("classes");
  const [who, setWho] = React.useState("");
  React.useEffect(() => {
    if (!who && classes?.length) setWho(classes[0].id);
  }, [classes, who]);
  const students = useApi<Student[]>(who && who !== "staff" ? `students?classId=${who}` : null);
  const staff = useApi<Staff[]>(who === "staff" ? "staff" : null);
  const cls = classes?.find((c) => c.id === who);
  const session = (() => { const y = new Date().getFullYear(); const m = new Date().getMonth(); return m >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`; })();
  const people =
    who === "staff"
      ? (staff.data ?? []).map((s) => ({ id: s.id, name: s.fullName, line1: roleLabel(s.role), line2: s.email }))
      : (students.data ?? []).map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}`, line1: cls ? className(cls) : "", line2: s.admissionNumber }));
  return (
    <div className="grid gap-5">
      <Card className="no-print flex flex-wrap items-end gap-3">
        <div><Label>Print cards for</Label>
          <Select value={who} onChange={(e) => setWho(e.target.value)}>
            {(classes ?? []).map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
            <option value="staff">All staff</option>
          </Select>
        </div>
        <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print ID cards</Button>
        <p className="text-sm text-muted">Credit-card size, eight to a page. Stick a passport photo in the box, then laminate.</p>
      </Card>
      <Card className="print-sheet">
        {people.length ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2">
            {people.map((p) => (
              <div key={p.id} className="flex h-[54mm] w-full max-w-[86mm] break-inside-avoid overflow-hidden rounded-xl border border-line text-sm">
                <div className="w-2 shrink-0 bg-brand-600" />
                <div className="flex min-w-0 flex-1 flex-col p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-bold uppercase tracking-wide text-brand-700">{me.school.name}</p>
                    <IdCard className="h-4 w-4 shrink-0 text-orange-500" />
                  </div>
                  <div className="mt-2 flex flex-1 gap-3">
                    <div className="flex h-[26mm] w-[21mm] shrink-0 items-center justify-center rounded-lg border border-dashed border-line text-[9px] text-muted">Photo</div>
                    <div className="min-w-0">
                      <p className="font-bold leading-tight">{p.name}</p>
                      <p className="mt-1 text-xs">{p.line1}</p>
                      <p className="font-mono text-xs">{p.line2}</p>
                      <p className="mt-1 text-[10px] text-muted">{who === "staff" ? "Staff" : "Student"} · {session}</p>
                    </div>
                  </div>
                  <p className="truncate text-[9px] text-muted">{[me.school.address, me.school.phone].filter(Boolean).join(" · ") || "If found, please return to the school."}</p>
                </div>
              </div>
            ))}
          </div>
        ) : <Empty icon={IdCard} title="Nobody to print">Pick a class with students, or all staff.</Empty>}
      </Card>
    </div>
  );
}
