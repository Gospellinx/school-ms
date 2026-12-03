"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { Briefcase, CheckCircle2 } from "lucide-react";
import { PublicFrame } from "@/components/admissions/public-frame";
import { Card } from "@/components/ui/card";
import { Empty, ErrorNote } from "@/components/ui/feedback";
import { Input, Label, Textarea } from "@/components/ui/input";
import { publicApi } from "@/lib/admissions";

interface Opening { id: string; title: string; description: string; employmentType: string; closesOn: string | null }
const CV_TYPES = ".pdf,.doc,.docx,.jpg,.jpeg,.png";

export default function Careers() {
  const { slug } = useParams<{ slug: string }>();
  const [openings, setOpenings] = React.useState<Opening[] | null>(null);
  const [applying, setApplying] = React.useState<Opening | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  React.useEffect(() => { publicApi<{ openings: Opening[] }>(`schools/${slug}/jobs`).then((r) => setOpenings(r.openings), () => setOpenings([])); }, [slug]);
  return (
    <PublicFrame slug={slug}>
      {(site, accent) => (
        <div className="grid gap-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Work at {site.school.name}</h1>
            <p className="mt-1 text-muted">Open roles for teachers and staff.</p>
          </div>
          {done ? <Card className="flex items-start gap-3"><CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" /><div><p className="font-semibold">Application received</p><p className="text-sm text-muted">{done}</p></div></Card> : null}
          {openings === null ? null : openings.length ? (
            openings.map((o) => (
              <Card key={o.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">{o.title}</h2>
                    <p className="text-sm text-muted">{o.employmentType}{o.closesOn ? ` · Closes ${new Date(o.closesOn).toLocaleDateString("en-NG", { day: "numeric", month: "long" })}` : ""}</p>
                  </div>
                  {applying?.id !== o.id ? <button onClick={() => { setApplying(o); setDone(null); }} className="h-10 rounded-xl px-4 text-sm font-semibold text-white" style={{ background: accent }}>Apply</button> : null}
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed">{o.description}</p>
                {applying?.id === o.id ? <ApplyForm slug={slug} opening={o} accent={accent} onCancel={() => setApplying(null)} onDone={(msg) => { setApplying(null); setDone(msg); window.scrollTo({ top: 0, behavior: "smooth" }); }} /> : null}
              </Card>
            ))
          ) : <Card><Empty icon={Briefcase} title="No open roles right now">Check back soon.</Empty></Card>}
        </div>
      )}
    </PublicFrame>
  );
}

function ApplyForm({ slug, opening, accent, onCancel, onDone }: { slug: string; opening: Opening; accent: string; onCancel: () => void; onDone: (msg: string) => void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const file = f.get("cv") as File | null;
    if (file && file.size > 3 * 1024 * 1024) return setError("The CV must be 3 MB or smaller.");
    setBusy(true);
    setError(null);
    try {
      const r = await publicApi<{ id: string; key: string }>(`schools/${slug}/jobs/${opening.id}/apply`, {
        method: "POST",
        body: { fullName: f.get("fullName"), email: f.get("email"), phone: f.get("phone"), coverNote: (f.get("coverNote") as string) || undefined, website: (f.get("website") as string) || undefined },
      });
      if (file && file.size) {
        const qs = new URLSearchParams({ key: r.key, fileName: file.name, mimeType: file.type });
        const up = await fetch(`/public-api/schools/${slug}/jobs/applications/${r.id}/cv?${qs}`, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: file });
        if (!up.ok) {
          const b = await up.json().catch(() => null);
          return onDone(`Your details were sent, but the CV did not upload (${b?.message ?? "error"}). Bring a printed CV if you are invited.`);
        }
      }
      onDone(`Thank you. ${opening.title}: the school will contact you if you are shortlisted.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mt-5 grid gap-4 border-t border-line pt-5">
      <ErrorNote>{error}</ErrorNote>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><Label>Full name</Label><Input name="fullName" required /></div>
        <div><Label>Email</Label><Input name="email" type="email" required /></div>
        <div><Label>Phone</Label><Input name="phone" required /></div>
      </div>
      <div><Label>Why you (optional)</Label><Textarea name="coverNote" rows={4} /></div>
      <div><Label>CV (PDF, Word or a photo, up to 3 MB)</Label><Input name="cv" type="file" accept={CV_TYPES} /></div>
      <input name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <p className="text-xs text-muted">The school uses your details only for this application and deletes them after a year. See the privacy notice.</p>
      <div className="flex gap-2">
        <button disabled={busy} className="h-11 rounded-xl px-5 font-semibold text-white disabled:opacity-60" style={{ background: accent }}>{busy ? "Sending…" : "Send application"}</button>
        <button type="button" onClick={onCancel} className="h-11 rounded-xl border border-line bg-white px-5 font-semibold">Cancel</button>
      </div>
    </form>
  );
}
