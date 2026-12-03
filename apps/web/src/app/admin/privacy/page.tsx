"use client";
import * as React from "react";
import { Download, ShieldCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote } from "@/components/ui/feedback";
import { Label, Select, Textarea } from "@/components/ui/input";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { StatCard } from "@/components/widgets/stat-card";
import { api, useApi } from "@/lib/api";
import { dateTime, pct, phone } from "@/lib/format";
import { PURPOSE_TITLE } from "@/lib/privacy";
import { useStaff } from "@/lib/session";
import { useAction } from "@/lib/useAction";

interface Summary { version: string; purposes: Record<string, string>; parents: number; counts: Record<string, number>; applicants: number; waiting: { id: string; fullName: string; phone: string }[] }
interface DataRequest { id: string; kind: "copy" | "correction" | "deletion"; details: string | null; status: string; response: string | null; createdAt: string; resolvedAt: string | null; parent: string; phone: string }
const KIND: Record<DataRequest["kind"], string> = { copy: "Copy of data", correction: "Correct data", deletion: "Delete data" };

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PrivacyPage() {
  const me = useStaff();
  const summary = useApi<Summary>("privacy/consents");
  const requests = useApi<DataRequest[]>("privacy/requests");
  const [answering, setAnswering] = React.useState<DataRequest | null>(null);
  const a = useAction();
  return (
    <>
      <PageHeader title="Privacy" subtitle="Parent consent and data requests under the Nigeria Data Protection Act (NDPA) 2023." />
      <Async data={summary.data} error={summary.error}>
        {(s) => (
          <>
            <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={Users} label="Parents" value={String(s.parents)} />
              {Object.keys(s.purposes).filter((k) => k !== "data_processing").concat("data_processing").slice(0, 3).map((k) => (
                <StatCard key={k} icon={ShieldCheck} tone="green" label={`Agreed: ${PURPOSE_TITLE[k] ?? k}`} value={`${pct(s.counts[k] ?? 0, s.parents)}%`} />
              ))}
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader title="Still to agree" subtitle={`Parents who have not accepted notice version ${s.version}. They are asked when they next open the parent app.`} />
                {s.waiting.length ? (
                  <ul className="grid max-h-80 gap-1 overflow-y-auto text-sm">
                    {s.waiting.map((g) => <li key={g.id} className="flex justify-between rounded-xl px-2 py-1.5 odd:bg-canvas/60"><span>{g.fullName}</span><span className="text-muted">{phone(g.phone)}</span></li>)}
                  </ul>
                ) : <Empty icon={ShieldCheck} title="Every parent has agreed" />}
              </Card>
              <Card>
                <CardHeader title="Your privacy notice" subtitle="Public on your website, and shown to parents and applicants." />
                <ul className="grid gap-3 text-sm">
                  {Object.entries(s.purposes).map(([k, p]) => <li key={k}><p className="font-semibold">{PURPOSE_TITLE[k] ?? k} {k === "data_processing" ? <Badge tone="gray">Required</Badge> : <Badge tone="blue">Optional</Badge>}</p><p className="text-muted">{p}</p></li>)}
                </ul>
                <p className="mt-4 text-sm"><a className="font-semibold text-brand-700 underline" href={`/s/${me.school.slug}/privacy`} target="_blank" rel="noreferrer">Open the public notice</a> · {s.applicants} applicant consents recorded</p>
              </Card>
            </div>
          </>
        )}
      </Async>
      <Card className="mt-5">
        <CardHeader title="Data requests" subtitle="Answer within 30 days. A copy request comes with a download of everything held about the family." />
        <ErrorNote className="mb-3">{a.error}</ErrorNote>
        <Async data={requests.data} error={requests.error}>
          {(rows) => rows.length ? (
            <Table>
              <THead><tr><TH>Parent</TH><TH>Asked for</TH><TH>Received</TH><TH>Status</TH><TH /></tr></THead>
              <tbody>
                {rows.map((r) => (
                  <TR key={r.id}>
                    <TD><span className="font-medium">{r.parent}</span><span className="block text-xs text-muted">{phone(r.phone)}</span></TD>
                    <TD>{KIND[r.kind]}{r.details ? <span className="block max-w-xs text-xs text-muted">{r.details}</span> : null}</TD>
                    <TD>{dateTime(r.createdAt)}</TD>
                    <TD>{r.status === "open" ? <Badge tone="amber">Open</Badge> : <Badge tone={r.status === "done" ? "green" : "gray"}>{r.status === "done" ? "Done" : "Declined"}</Badge>}</TD>
                    <TD className="text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" disabled={a.busy} onClick={() => void a.run(() => api(`privacy/requests/${r.id}/export`)).then((d) => d && download(`family-data-${r.id.slice(0, 8)}.json`, d))}><Download className="h-4 w-4" /> Data</Button>
                      {r.status === "open" ? <Button size="sm" onClick={() => setAnswering(r)}>Answer</Button> : null}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          ) : <p className="text-sm text-muted">No requests yet. Parents can ask for a copy, a correction or deletion from their app.</p>}
        </Async>
      </Card>
      {answering ? <AnswerDialog req={answering} onClose={() => setAnswering(null)} onDone={() => { setAnswering(null); void requests.reload(); }} /> : null}
    </>
  );
}

function AnswerDialog({ req, onClose, onDone }: { req: DataRequest; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api(`privacy/requests/${req.id}`, { method: "PATCH", body: { status: f.get("status"), response: f.get("response") } }));
    if (r) onDone();
  }
  return (
    <Dialog open onClose={onClose} title={`Answer ${req.parent}`} subtitle={KIND[req.kind]}>
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label>Outcome</Label><Select name="status" className="w-full"><option value="done">Done</option><option value="declined">Declined</option></Select></div>
        <div><Label>Message to the parent</Label><Textarea name="response" rows={4} required placeholder="We have corrected your child’s date of birth." /></div>
        <Button disabled={a.busy}>Send answer</Button>
      </form>
    </Dialog>
  );
}
