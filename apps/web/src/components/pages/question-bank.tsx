"use client";
import * as React from "react";
import { Check, Library } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select } from "@/components/ui/input";
import { api, useApi } from "@/lib/api";
import type { Assignment } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/utils";

export interface BankQuestion {
  id: string;
  subject: string;
  exam: string;
  topic: string;
  body: string;
  options: { key: string; text: string }[];
  answer: string;
  explanation: string | null;
  year: number | null;
}
export interface BankSummary { subject: string; exam: string; count: number }
export const EXAM_LABEL: Record<string, string> = { waec: "WAEC", neco: "NECO", bece: "BECE", jamb: "JAMB", school: "School" };

/** The shared LearnPeak question bank, from a school's side: browse and copy questions into a subject. */
export function QuestionBankPage() {
  const summary = useApi<BankSummary[]>("question-bank/summary");
  const { data: assignments } = useApi<Assignment[]>("my-assignments");
  const [subject, setSubject] = React.useState("");
  const [exam, setExam] = React.useState("");
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [target, setTarget] = React.useState("");
  const a = useAction();
  const subjects = [...new Set((summary.data ?? []).map((s) => s.subject))];
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (exam) params.set("exam", exam);
  if (q) params.set("q", q);
  const list = useApi<BankQuestion[]>(`question-bank?${params.toString()}`);
  const mySubjects = [...new Map((assignments ?? []).map((x) => [x.subjectId, x.subjectName])).entries()];
  React.useEffect(() => {
    if (!target && mySubjects.length) setTarget(mySubjects[0][0]);
    // Match the school's subject with the bank subject by name when possible.
    const same = mySubjects.find(([, n]) => n.toLowerCase() === subject.toLowerCase());
    if (same) setTarget(same[0]);
  }, [subject, mySubjects.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  async function copy() {
    const r = await a.run(() => api<{ imported: number; skipped: number }>("question-bank/import", { method: "POST", body: { subjectId: target, ids: [...picked] } }), (r) => `${r.imported} questions added to your CBT bank${r.skipped ? ` (${r.skipped} were already there)` : ""}.`);
    if (r) setPicked(new Set());
  }
  const total = (summary.data ?? []).reduce((s, x) => s + x.count, 0);
  return (
    <>
      <PageHeader title="Question Bank" subtitle={`${total} ready-made exam-style questions from LearnPeak. Copy the ones you want into your own CBT tests and practice.`} />
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <Card className="h-fit">
          <CardHeader title="Filter" />
          <div className="grid gap-3">
            <div><Label>Subject</Label>
              <Select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full">
                <option value="">All subjects</option>
                {subjects.map((s) => <option key={s}>{s}</option>)}
              </Select>
            </div>
            <div><Label>Exam</Label>
              <Select value={exam} onChange={(e) => setExam(e.target.value)} className="w-full">
                <option value="">All exams</option>
                {Object.entries(EXAM_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </div>
            <div><Label>Search</Label><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="photosynthesis" /></div>
            <hr className="border-line" />
            <div><Label>Copy into my subject</Label>
              <Select value={target} onChange={(e) => setTarget(e.target.value)} className="w-full">
                {mySubjects.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
              </Select>
            </div>
            <Button disabled={!picked.size || !target || a.busy} onClick={() => void copy()}>Copy {picked.size || ""} {picked.size === 1 ? "question" : "questions"}</Button>
            <ErrorNote>{a.error}</ErrorNote>
            <SuccessNote>{a.notice}</SuccessNote>
          </div>
        </Card>
        <Async data={list.data} error={list.error}>
          {(rows) => rows.length ? (
            <div className="grid gap-3">
              <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => setPicked(new Set(rows.map((r) => r.id)))}>Select all {rows.length}</Button></div>
              {rows.map((x) => (
                <button key={x.id} onClick={() => toggle(x.id)} className={cn("rounded-3xl border bg-white p-4 text-left transition-colors sm:p-5", picked.has(x.id) ? "border-brand-500 ring-2 ring-brand-100" : "border-transparent")}>
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <span className={cn("flex h-5 w-5 items-center justify-center rounded-md border", picked.has(x.id) ? "border-brand-600 bg-brand-600 text-white" : "border-line")}>{picked.has(x.id) ? <Check className="h-3.5 w-3.5" /> : null}</span>
                    <Badge tone="blue">{x.subject}</Badge><Badge tone="orchid">{EXAM_LABEL[x.exam] ?? x.exam}</Badge><Badge tone="gray">{x.topic}</Badge>
                  </div>
                  <p className="font-medium">{x.body}</p>
                  <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    {x.options.map((o) => <li key={o.key} className={o.key === x.answer ? "font-semibold text-emerald-700" : "text-muted"}>{o.key}. {o.text}</li>)}
                  </ul>
                </button>
              ))}
            </div>
          ) : <Card><Empty icon={Library} title="No questions match">Try another subject or exam.</Empty></Card>}
        </Async>
      </div>
    </>
  );
}
