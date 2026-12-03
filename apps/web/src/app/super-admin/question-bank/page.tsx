"use client";
import * as React from "react";
import { Library, Plus, Sparkles, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EXAM_LABEL, type BankQuestion, type BankSummary } from "@/components/pages/question-bank";
import { api, useApi } from "@/lib/api";
import { useAction } from "@/lib/useAction";

export default function PlatformQuestionBank() {
  const summary = useApi<BankSummary[]>("platform/bank-questions/summary");
  const [subject, setSubject] = React.useState("");
  const [exam, setExam] = React.useState("");
  const [q, setQ] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const params = new URLSearchParams({ limit: "200" });
  if (subject) params.set("subject", subject);
  if (exam) params.set("exam", exam);
  if (q) params.set("q", q);
  const list = useApi<BankQuestion[]>(`platform/bank-questions?${params.toString()}`);
  const a = useAction();
  const subjects = [...new Set((summary.data ?? []).map((s) => s.subject))];
  const bySubject = subjects.map((s) => ({ subject: s, count: (summary.data ?? []).filter((x) => x.subject === s).reduce((t, x) => t + x.count, 0) }));
  const total = bySubject.reduce((t, x) => t + x.count, 0);
  const reload = () => { void summary.reload(); void list.reload(); };
  return (
    <>
      <PageHeader
        title="Question Bank"
        subtitle={`The shared LearnPeak bank: ${total} questions every school can copy into its own CBT tests and exam practice.`}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" disabled={a.busy} onClick={() => void a.run(() => api<{ added: number }>("platform/bank-questions/starter", { method: "POST" }), (r) => (r.added ? `${r.added} starter questions added.` : "The starter questions are already in the bank.")).then(reload)}>
              <Sparkles className="h-4 w-4" /> Load starter questions
            </Button>
            <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add question</Button>
          </div>
        }
      />
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <div className="mb-5 flex flex-wrap gap-2">
        {bySubject.map((s) => (
          <button key={s.subject} onClick={() => setSubject(subject === s.subject ? "" : s.subject)} className={`rounded-2xl px-3 py-2 text-sm font-semibold ${subject === s.subject ? "bg-brand-600 text-white" : "bg-white"}`}>
            {s.subject} <span className="opacity-70">{s.count}</span>
          </button>
        ))}
      </div>
      <Card>
        <CardHeader
          title="Questions"
          action={
            <div className="flex gap-2">
              <Select value={exam} onChange={(e) => setExam(e.target.value)}>
                <option value="">All exams</option>
                {Object.entries(EXAM_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-40" />
            </div>
          }
        />
        <Async data={list.data} error={list.error}>
          {(rows) => rows.length ? (
            <ul className="grid gap-3">
              {rows.map((x) => (
                <li key={x.id} className="rounded-2xl border border-line p-4">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap gap-1.5"><Badge tone="blue">{x.subject}</Badge><Badge tone="orchid">{EXAM_LABEL[x.exam] ?? x.exam}</Badge><Badge tone="gray">{x.topic}</Badge></span>
                    <Button size="icon" variant="ghost" aria-label="Delete question" onClick={() => { if (confirm("Delete this question from the shared bank? Copies schools already made are kept.")) void a.run(() => api(`platform/bank-questions/${x.id}`, { method: "DELETE" }), "Deleted.").then(reload); }}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <p className="font-medium">{x.body}</p>
                  <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{x.options.map((o) => <li key={o.key} className={o.key === x.answer ? "font-semibold text-emerald-700" : "text-muted"}>{o.key}. {o.text}</li>)}</ul>
                  {x.explanation ? <p className="mt-2 text-xs text-muted">{x.explanation}</p> : null}
                </li>
              ))}
            </ul>
          ) : <Empty icon={Library} title="The bank is empty">Load the starter questions to give every school a head start, then add your own.</Empty>}
        </Async>
      </Card>
      <QuestionDialog open={adding} subjects={subjects} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
    </>
  );
}

function QuestionDialog({ open, subjects, onClose, onDone }: { open: boolean; subjects: string[]; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const options = ["A", "B", "C", "D"].map((k) => ({ key: k, text: String(f.get(`opt${k}`) ?? "").trim() })).filter((o) => o.text);
    const year = Number(f.get("year"));
    const r = await a.run(() =>
      api("platform/bank-questions", {
        method: "POST",
        body: { subject: f.get("subject"), exam: f.get("exam"), topic: f.get("topic"), body: f.get("body"), options, answer: f.get("answer"), explanation: (f.get("explanation") as string) || null, year: year || null },
      }),
    );
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add a question" subtitle="Write it yourself. Do not copy WAEC, NECO or JAMB papers word for word." wide>
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label>Subject</Label><Input name="subject" list="bank-subjects" required /><datalist id="bank-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist></div>
          <div><Label>Exam</Label><Select name="exam" className="w-full">{Object.entries(EXAM_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></div>
          <div><Label>Topic</Label><Input name="topic" required /></div>
        </div>
        <div><Label>Question</Label><Textarea name="body" rows={3} required /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {["A", "B", "C", "D"].map((k) => <div key={k}><Label>Option {k}</Label><Input name={`opt${k}`} required={k < "C"} /></div>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-[120px_120px_1fr]">
          <div><Label>Answer</Label><Select name="answer" className="w-full">{["A", "B", "C", "D"].map((k) => <option key={k}>{k}</option>)}</Select></div>
          <div><Label>Year</Label><Input name="year" type="number" min={1980} max={2100} /></div>
          <div><Label>Explanation</Label><Input name="explanation" /></div>
        </div>
        <Button disabled={a.busy}>Save question</Button>
      </form>
    </Dialog>
  );
}
