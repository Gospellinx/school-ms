"use client";
import * as React from "react";
import { Briefcase, Download, ExternalLink, Plus } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { api, useApi } from "@/lib/api";
import { dateTime, shortDate } from "@/lib/format";
import { roleLabel, useStaff } from "@/lib/session";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/utils";

interface Opening { id: string; title: string; description: string; employmentType: string; closesOn: string | null; status: "open" | "closed"; applications: number; createdAt: string }
interface Application { id: string; fullName: string; email: string; phone: string; coverNote: string | null; cvFileName: string | null; status: string; createdAt: string }
const STATUS: Record<string, [string, Tone]> = { new: ["New", "blue"], shortlisted: ["Shortlisted", "brand"], interview: ["Interview", "amber"], hired: ["Hired", "green"], rejected: ["Not this time", "gray"] };
const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

export default function RecruitmentPage() {
  const [tab, setTab] = React.useState("Jobs");
  return (
    <>
      <PageHeader title="Recruitment & staff sign-in" subtitle="Post jobs on your school website and see who came to work today." />
      <Tabs className="mb-5" tabs={["Jobs", "Staff sign-in"]} value={tab} onChange={setTab} />
      {tab === "Jobs" ? <Jobs /> : <SignIns />}
    </>
  );
}

function Jobs() {
  const me = useStaff();
  const openings = useApi<Opening[]>("recruitment/openings");
  const [picked, setPicked] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const a = useAction();
  React.useEffect(() => {
    if (!picked && openings.data?.length) setPicked(openings.data[0].id);
  }, [openings.data, picked]);
  const current = openings.data?.find((o) => o.id === picked);
  return (
    <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <Card>
        <CardHeader title="Openings" action={<Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Post a job</Button>} />
        <a href={`/s/${me.school.slug}/careers`} target="_blank" rel="noreferrer" className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-brand-600">Your careers page <ExternalLink className="h-3.5 w-3.5" /></a>
        <Async data={openings.data} error={openings.error}>
          {(rows) => rows.length ? (
            <ul className="flex flex-col gap-2">
              {rows.map((o) => (
                <li key={o.id}>
                  <button onClick={() => setPicked(o.id)} className={cn("w-full rounded-2xl border px-4 py-3 text-left", picked === o.id ? "border-brand-400 bg-brand-50" : "border-line")}>
                    <div className="flex items-center justify-between gap-2"><span className="font-semibold">{o.title}</span><Badge tone={o.status === "open" ? "green" : "gray"}>{o.status === "open" ? "Open" : "Closed"}</Badge></div>
                    <p className="mt-0.5 text-xs text-muted">{o.applications} applied{o.closesOn ? ` · closes ${shortDate(o.closesOn)}` : ""}</p>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Empty icon={Briefcase} title="No jobs posted">Post a job and it appears on your school website's careers page.</Empty>}
        </Async>
      </Card>
      <div>
        <ErrorNote className="mb-3">{a.error}</ErrorNote>
        {current ? (
          <Card>
            <CardHeader
              title={current.title}
              subtitle={`${current.employmentType} · posted ${shortDate(current.createdAt)}`}
              action={<Button size="sm" variant="outline" onClick={() => void a.run(() => api(`recruitment/openings/${current.id}`, { method: "PATCH", body: { status: current.status === "open" ? "closed" : "open" } })).then(() => openings.reload())}>{current.status === "open" ? "Close job" : "Reopen"}</Button>}
            />
            <p className="mb-5 whitespace-pre-line text-sm text-muted">{current.description}</p>
            <Applicants openingId={current.id} />
          </Card>
        ) : null}
      </div>
      <NewJob open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void openings.reload(); }} />
    </div>
  );
}

function Applicants({ openingId }: { openingId: string }) {
  const apps = useApi<Application[]>(`recruitment/openings/${openingId}/applications`);
  const a = useAction();
  return (
    <Async data={apps.data} error={apps.error}>
      {(rows) => rows.length ? (
        <Table>
          <THead><tr><TH>Applicant</TH><TH>Applied</TH><TH>CV</TH><TH>Stage</TH></tr></THead>
          <tbody>
            {rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <p className="font-semibold">{r.fullName}</p>
                  <p className="text-xs text-muted">{r.phone} · {r.email}</p>
                  {r.coverNote ? <p className="mt-1 max-w-md text-xs text-muted line-clamp-2">{r.coverNote}</p> : null}
                </TD>
                <TD className="whitespace-nowrap">{dateTime(r.createdAt)}</TD>
                <TD>{r.cvFileName ? <a className={buttonClass("outline", "sm")} href={`/bff/recruitment/applications/${r.id}/cv`}><Download className="h-3.5 w-3.5" /> CV</a> : <span className="text-xs text-muted">None</span>}</TD>
                <TD>
                  <Select value={r.status} onChange={(e) => void a.run(() => api(`recruitment/applications/${r.id}`, { method: "PATCH", body: { status: e.target.value } })).then(() => apps.reload())} aria-label="Stage" className="h-9">
                    {Object.entries(STATUS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
                  </Select>
                </TD>
              </TR>
            ))}
          </tbody>
        </Table>
      ) : <p className="text-sm text-muted">Nobody has applied yet.</p>}
    </Async>
  );
}

function NewJob({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api("recruitment/openings", { method: "POST", body: { title: f.get("title"), description: f.get("description"), employmentType: f.get("employmentType"), closesOn: f.get("closesOn") || null } }));
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Post a job" subtitle="It goes on your website's careers page straight away.">
      <form className="grid gap-4" onSubmit={submit}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label htmlFor="t">Job title</Label><Input id="t" name="title" required placeholder="Physics Teacher (SS 1–3)" /></div>
        <div><Label htmlFor="d">Description</Label><Textarea id="d" name="description" rows={6} required placeholder={"What the job involves, qualifications (B.Sc. Ed, TRCN), and how to apply."} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="e">Type</Label><Select id="e" name="employmentType" className="w-full"><option>Full time</option><option>Part time</option><option>Contract</option><option>NYSC</option></Select></div>
          <div><Label htmlFor="c">Closing date</Label><Input id="c" name="closesOn" type="date" min={today()} /></div>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Close</Button><Button disabled={a.busy}>Post job</Button></div>
      </form>
    </Dialog>
  );
}

function SignIns() {
  const [day, setDay] = React.useState(today());
  const report = useApi<{ staff: { id: string; fullName: string; role: string }[]; entries: { staffId: string; clockIn: string; clockOut: string | null }[] }>(`clock/report?from=${day}&to=${day}`);
  return (
    <Card>
      <CardHeader title="Who signed in" subtitle="Staff sign in from their dashboard when they arrive and sign out when they leave." action={<Input type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value)} className="w-auto" aria-label="Day" />} />
      <Async data={report.data} error={report.error}>
        {(r) => {
          const late = (t: string) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) > "07:45";
          return (
            <>
              <SuccessNote className="mb-3">{`${r.entries.length} of ${r.staff.length} staff signed in.`}</SuccessNote>
              <Table>
                <THead><tr><TH>Name</TH><TH>Role</TH><TH>In</TH><TH>Out</TH></tr></THead>
                <tbody>
                  {r.staff.map((s) => {
                    const e = r.entries.find((x) => x.staffId === s.id);
                    return (
                      <TR key={s.id}>
                        <TD className="font-semibold">{s.fullName}</TD>
                        <TD>{roleLabel(s.role)}</TD>
                        <TD>{e ? <Badge tone={late(e.clockIn) ? "amber" : "green"}>{new Date(e.clockIn).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" })}</Badge> : <Badge tone="gray">Not in</Badge>}</TD>
                        <TD>{e?.clockOut ? new Date(e.clockOut).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : ""}</TD>
                      </TR>
                    );
                  })}
                </tbody>
              </Table>
              <p className="mt-3 text-xs text-muted">Amber means after 7:45 am.</p>
            </>
          );
        }}
      </Async>
    </Card>
  );
}
