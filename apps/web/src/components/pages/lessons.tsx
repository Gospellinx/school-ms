"use client";
import * as React from "react";
import { Eye, EyeOff, FileText, Headphones, PlayCircle, Plus, Trash2, Trophy } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { api, useApi } from "@/lib/api";
import { shortDate } from "@/lib/format";
import type { Assignment } from "@/lib/types";
import { useAction } from "@/lib/useAction";

export interface Lesson {
  id: string;
  subjectId: string;
  classId: string | null;
  title: string;
  kind: "video" | "audio" | "note";
  url: string | null;
  body: string | null;
  minutes: number | null;
  published: boolean;
  createdAt: string;
  subject: string;
  className: string | null;
  author: string | null;
  embedUrl: string | null;
  completions: number;
}
interface BoardRow { studentId: string; name: string; points: number; level: number; badges: number; streak: number; rank: number }

export const KIND_ICON = { video: PlayCircle, audio: Headphones, note: FileText } as const;
const KIND_LABEL = { video: "Video", audio: "Audio", note: "Notes" } as const;

/** Lessons for teachers and admins: add video, audio or written lessons, and see the class points table. */
export function LessonsPage() {
  const lessons = useApi<Lesson[]>("lessons");
  const { data: assignments } = useApi<Assignment[]>("my-assignments");
  const [adding, setAdding] = React.useState(false);
  const a = useAction();
  const classes = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const x of assignments ?? []) m.set(x.classId, `${x.className}${x.arm ? ` ${x.arm}` : ""}`);
    return [...m.entries()];
  }, [assignments]);
  return (
    <>
      <PageHeader
        title="Lessons"
        subtitle="Video, audio and written lessons students can take at home. Each finished lesson earns points."
        actions={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add lesson</Button>}
      />
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title="All lessons" />
          <Async data={lessons.data} error={lessons.error}>
            {(rows) => rows.length ? (
              <Table>
                <THead><tr><TH>Lesson</TH><TH>For</TH><TH>Finished by</TH><TH /></tr></THead>
                <tbody>
                  {rows.map((l) => {
                    const Icon = KIND_ICON[l.kind];
                    return (
                      <TR key={l.id}>
                        <TD>
                          <span className="flex items-center gap-2 font-medium"><Icon className="h-4 w-4 text-brand-600" /> {l.title}</span>
                          <span className="block text-xs text-muted">{KIND_LABEL[l.kind]}{l.minutes ? ` · ${l.minutes} min` : ""} · {l.author ?? "School"} · {shortDate(l.createdAt)}</span>
                        </TD>
                        <TD>{l.subject}<span className="block text-xs text-muted">{l.className ?? "Every class taking it"}</span></TD>
                        <TD>{l.completions} {l.published ? null : <Badge tone="gray">Hidden</Badge>}</TD>
                        <TD className="text-right whitespace-nowrap">
                          <Button size="icon" variant="ghost" aria-label={l.published ? "Hide from students" : "Show to students"} onClick={() => void a.run(() => api(`lessons/${l.id}`, { method: "PATCH", body: { published: !l.published } }), l.published ? "Hidden from students." : "Students can see it now.").then(lessons.reload)}>
                            {l.published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Delete lesson" onClick={() => { if (confirm(`Delete “${l.title}”?`)) void a.run(() => api(`lessons/${l.id}`, { method: "DELETE" }), "Lesson deleted.").then(lessons.reload); }}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TD>
                      </TR>
                    );
                  })}
                </tbody>
              </Table>
            ) : <Empty icon={PlayCircle} title="No lessons yet">Paste a YouTube link, an audio link, or type notes. Students see lessons for the subjects their class takes.</Empty>}
          </Async>
        </Card>
        <Leaderboard classes={classes} />
      </div>
      <LessonDialog open={adding} assignments={assignments ?? []} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void lessons.reload(); }} />
    </>
  );
}

function Leaderboard({ classes }: { classes: [string, string][] }) {
  const [classId, setClassId] = React.useState("");
  React.useEffect(() => { if (!classId && classes.length) setClassId(classes[0][0]); }, [classes, classId]);
  const board = useApi<BoardRow[]>(classId ? `lessons/leaderboard/${classId}` : null);
  return (
    <Card>
      <CardHeader title="Points table" subtitle="Lessons, CBT tests and exam practice all earn points." />
      <Select value={classId} onChange={(e) => setClassId(e.target.value)} className="mb-3 w-full">
        {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </Select>
      <Async data={classId ? board.data : []} error={board.error}>
        {(rows) => rows.length ? (
          <ol className="grid gap-1.5">
            {rows.slice(0, 15).map((r) => (
              <li key={r.studentId} className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-sm odd:bg-canvas/60">
                <span className="flex min-w-0 items-center gap-2"><span className="w-6 text-right font-bold text-muted">{r.rank}</span><span className="truncate">{r.name}</span></span>
                <span className="flex items-center gap-1.5"><Badge tone="orchid">Lv {r.level}</Badge><span className="w-12 text-right font-semibold">{r.points}</span></span>
              </li>
            ))}
          </ol>
        ) : <Empty icon={Trophy} title="No points yet" />}
      </Async>
    </Card>
  );
}

function LessonDialog({ open, assignments, onClose, onDone }: { open: boolean; assignments: Assignment[]; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = React.useState<"video" | "audio" | "note">("video");
  const [subjectId, setSubjectId] = React.useState("");
  const a = useAction();
  const subjects = [...new Map(assignments.map((x) => [x.subjectId, x.subjectName])).entries()];
  const classes = assignments.filter((x) => x.subjectId === subjectId);
  React.useEffect(() => { if (!subjectId && subjects.length) setSubjectId(subjects[0][0]); }, [subjects, subjectId]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const minutes = Number(f.get("minutes"));
    const r = await a.run(() =>
      api("lessons", {
        method: "POST",
        body: {
          subjectId,
          classId: (f.get("classId") as string) || null,
          title: f.get("title"),
          kind,
          url: kind === "note" ? null : f.get("url"),
          body: (f.get("body") as string) || null,
          minutes: minutes > 0 ? minutes : null,
        },
      }),
    );
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add a lesson" wide>
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div className="flex gap-2">
          {(["video", "audio", "note"] as const).map((k) => {
            const Icon = KIND_ICON[k];
            return <Button key={k} type="button" variant={kind === k ? "primary" : "outline"} onClick={() => setKind(k)}><Icon className="h-4 w-4" /> {KIND_LABEL[k]}</Button>;
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Subject</Label>
            <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full">
              {subjects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
          </div>
          <div><Label>Class</Label>
            <Select name="classId" className="w-full">
              <option value="">Every class taking it</option>
              {classes.map((c) => <option key={c.classId} value={c.classId}>{c.className}{c.arm ? ` ${c.arm}` : ""}</option>)}
            </Select>
          </div>
        </div>
        <div><Label>Title</Label><Input name="title" placeholder="Quadratic equations by factorisation" required /></div>
        {kind !== "note" ? (
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
            <div><Label>{kind === "video" ? "Video link (YouTube plays inside LearnPeak)" : "Audio link"}</Label><Input name="url" type="url" placeholder="https://www.youtube.com/watch?v=…" required /></div>
            <div><Label>Minutes</Label><Input name="minutes" type="number" min={1} max={300} /></div>
          </div>
        ) : null}
        <div><Label>{kind === "note" ? "Lesson notes" : "Notes under the lesson (optional)"}</Label><Textarea name="body" rows={kind === "note" ? 10 : 4} required={kind === "note"} /></div>
        <Button disabled={a.busy || !subjectId}>Save lesson</Button>
      </form>
    </Dialog>
  );
}
