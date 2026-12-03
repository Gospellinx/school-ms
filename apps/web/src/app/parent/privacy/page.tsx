"use client";
import * as React from "react";
import { Download, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Async, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Label, Select, Textarea } from "@/components/ui/input";
import { api, useApi } from "@/lib/api";
import { dateTime, longDate } from "@/lib/format";
import { PURPOSE_TITLE } from "@/lib/privacy";
import { useParent } from "@/lib/session";
import { useAction } from "@/lib/useAction";

interface Status {
  version: string;
  purposes: Record<string, string>;
  answers: Record<string, { granted: boolean; version: string; at: string }>;
  needed: boolean;
  requests: { id: string; kind: string; details: string | null; status: string; response: string | null; createdAt: string }[];
}
const KIND: Record<string, string> = { copy: "A copy of our data", correction: "Correct something", deletion: "Delete our data" };

export default function ParentPrivacy() {
  const me = useParent();
  const status = useApi<Status>("parent/privacy");
  const a = useAction();
  const r = useAction();
  const [choice, setChoice] = React.useState<Record<string, boolean>>({ data_processing: true, ai_features: true, messages: true });
  React.useEffect(() => {
    const ans = status.data?.answers;
    if (ans?.ai_features || ans?.messages) setChoice({ data_processing: true, ai_features: ans.ai_features?.granted ?? true, messages: ans.messages?.granted ?? true });
  }, [status.data]);
  async function save() {
    const ok = await a.run(() => api("parent/privacy/consent", { method: "POST", body: choice }), "Thank you. Your choices are saved.");
    if (ok) void status.reload();
  }
  async function ask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ok = await r.run(() => api("parent/privacy/requests", { method: "POST", body: { kind: f.get("kind"), details: (f.get("details") as string) || undefined } }), "Request sent. The school will answer within 30 days.");
    if (ok) { form.reset(); void status.reload(); }
  }
  async function exportData() {
    const d = await r.run(() => api("parent/privacy/export"));
    if (!d) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "our-family-data.json";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <PageHeader title="Privacy" subtitle={`How ${me.school?.name ?? "the school"} uses your family’s data, and your rights under the Nigeria Data Protection Act.`} />
      <Async data={status.data} error={status.error}>
        {(s) => (
          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <Card>
              <CardHeader title="Your choices" subtitle={s.needed ? "Please read and save your choices." : `Saved ${dateTime(s.answers.data_processing?.at)}. You can change them at any time.`} />
              <ul className="grid gap-3">
                {Object.entries(s.purposes).map(([k, text]) => (
                  <li key={k}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={choice[k] ?? false} disabled={k === "data_processing"} onChange={(e) => setChoice({ ...choice, [k]: e.target.checked })} />
                      <span><span className="font-semibold">{PURPOSE_TITLE[k] ?? k}</span> {k === "data_processing" ? <Badge tone="gray">Needed</Badge> : null}<span className="block text-sm text-muted">{text}</span></span>
                    </label>
                  </li>
                ))}
              </ul>
              <ErrorNote className="mt-3">{a.error}</ErrorNote>
              <SuccessNote className="mt-3">{a.notice}</SuccessNote>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button disabled={a.busy} onClick={() => void save()}><ShieldCheck className="h-4 w-4" /> {s.needed ? "I agree" : "Save my choices"}</Button>
                {me.school?.slug ? <a href={`/s/${me.school.slug}/privacy`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-700 underline">Read the full notice</a> : null}
              </div>
            </Card>
            <div className="grid h-fit gap-5">
              <Card>
                <CardHeader title="Your data" subtitle="Download everything the school holds about your family." />
                <Button variant="outline" disabled={r.busy} onClick={() => void exportData()}><Download className="h-4 w-4" /> Download our data</Button>
              </Card>
              <Card>
                <CardHeader title="Ask the school" />
                <form className="grid gap-3" onSubmit={ask}>
                  <ErrorNote>{r.error}</ErrorNote>
                  <SuccessNote>{r.notice}</SuccessNote>
                  <div><Label>I would like</Label><Select name="kind" className="w-full">{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></div>
                  <div><Label>Details</Label><Textarea name="details" rows={3} placeholder="My son’s date of birth is wrong." /></div>
                  <Button disabled={r.busy}>Send request</Button>
                </form>
                {s.requests.length ? (
                  <ul className="mt-4 grid gap-2 text-sm">
                    {s.requests.map((q) => (
                      <li key={q.id} className="rounded-2xl bg-canvas/60 p-3">
                        <p className="flex justify-between gap-2 font-semibold">{KIND[q.kind] ?? q.kind}<Badge tone={q.status === "open" ? "amber" : q.status === "done" ? "green" : "gray"}>{q.status === "open" ? "Waiting" : q.status === "done" ? "Done" : "Declined"}</Badge></p>
                        <p className="text-xs text-muted">{longDate(q.createdAt)}</p>
                        {q.response ? <p className="mt-1">{q.response}</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            </div>
          </div>
        )}
      </Async>
    </>
  );
}
