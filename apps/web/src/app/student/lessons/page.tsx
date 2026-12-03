"use client";
import * as React from "react";
import { Award, CheckCircle2, Flame, PlayCircle, Star, Trophy } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Progress } from "@/components/ui/progress";
import { KIND_ICON, type Lesson } from "@/components/pages/lessons";
import { api, useApi } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/utils";

type MyLesson = Omit<Lesson, "author" | "className" | "completions"> & { done: boolean };
interface Progress_ {
  stats: { total: number; lessons: number; tests: number; practice: number; bestStreak: number; currentStreak: number };
  level: { level: number; intoLevel: number; nextAt: number };
  badges: { key: string; name: string; description: string; earned: boolean }[];
  leaderboard: { studentId: string; name: string; points: number; level: number; rank: number; isMe: boolean }[];
  myRank: number | null;
  classSize: number;
  pointsFor: Record<string, number>;
}

export default function StudentLessons() {
  const lessons = useApi<MyLesson[]>("student/learning/lessons");
  const progress = useApi<Progress_>("student/learning/progress");
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [subject, setSubject] = React.useState("");
  const a = useAction();
  const open = lessons.data?.find((l) => l.id === openId) ?? null;
  const subjects = [...new Set((lessons.data ?? []).map((l) => l.subject))];
  async function finish(l: MyLesson) {
    const r = await a.run(() => api<{ awarded: number }>(`student/learning/lessons/${l.id}/done`, { method: "POST" }), (r) => (r.awarded ? `+${r.awarded} points. Well done!` : "Already counted."));
    if (r) { void lessons.reload(); void progress.reload(); }
  }
  return (
    <>
      <PageHeader title="Lessons" subtitle="Watch, listen or read, then mark it finished to earn points." />
      <Async data={progress.data} error={progress.error}>
        {(p) => (
          <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><p className="flex items-center gap-2 text-sm text-muted"><Star className="h-4 w-4 text-amber-500" /> Points</p><p className="mt-1 text-3xl font-bold">{p.stats.total}</p></Card>
            <Card>
              <p className="flex items-center gap-2 text-sm text-muted"><Award className="h-4 w-4 text-brand-600" /> Level {p.level.level}</p>
              <Progress value={(p.level.intoLevel / 250) * 100} className="mt-3" />
              <p className="mt-1.5 text-xs text-muted">{p.level.nextAt - p.stats.total} points to level {p.level.level + 1}</p>
            </Card>
            <Card><p className="flex items-center gap-2 text-sm text-muted"><Flame className="h-4 w-4 text-orange-500" /> Streak</p><p className="mt-1 text-3xl font-bold">{p.stats.currentStreak} <span className="text-base font-medium text-muted">days</span></p></Card>
            <Card><p className="flex items-center gap-2 text-sm text-muted"><Trophy className="h-4 w-4 text-emerald-600" /> Class rank</p><p className="mt-1 text-3xl font-bold">{p.myRank ?? "—"} <span className="text-base font-medium text-muted">of {p.classSize}</span></p></Card>
          </div>
        )}
      </Async>
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="grid gap-5">
          {open ? (
            <Card>
              <CardHeader title={open.title} subtitle={`${open.subject}${open.minutes ? ` · ${open.minutes} min` : ""}`} action={<Button size="sm" variant="ghost" onClick={() => setOpenId(null)}>Close</Button>} />
              {open.embedUrl ? (
                <div className="aspect-video overflow-hidden rounded-2xl bg-ink"><iframe src={open.embedUrl} title={open.title} className="h-full w-full" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen /></div>
              ) : open.kind === "audio" && open.url ? (
                <audio controls src={open.url} className="w-full" />
              ) : open.url ? (
                <a href={open.url} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">Open the lesson</a>
              ) : null}
              {open.body ? <div className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed">{open.body}</div> : null}
              <div className="mt-5">
                {open.done ? <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> Finished</Badge> : <Button disabled={a.busy} onClick={() => void finish(open)}>I finished this lesson (+{progress.data?.pointsFor.lesson ?? 10})</Button>}
              </div>
            </Card>
          ) : null}
          <Card>
            <CardHeader title="My lessons" action={subjects.length > 1 ? (
              <div className="flex flex-wrap gap-1.5">
                {["", ...subjects].map((s) => <button key={s || "all"} onClick={() => setSubject(s)} className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold", subject === s ? "bg-brand-600 text-white" : "bg-canvas text-muted")}>{s || "All"}</button>)}
              </div>
            ) : null} />
            <Async data={lessons.data} error={lessons.error}>
              {(rows) => rows.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {rows.filter((l) => !subject || l.subject === subject).map((l) => {
                    const Icon = KIND_ICON[l.kind];
                    return (
                      <li key={l.id}>
                        <button onClick={() => { setOpenId(l.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left", openId === l.id ? "border-brand-400 bg-brand-50" : "border-line hover:bg-canvas/60")}>
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{l.title}</span><span className="text-xs text-muted">{l.subject}{l.minutes ? ` · ${l.minutes} min` : ""}</span></span>
                          {l.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty icon={PlayCircle} title="No lessons yet">Your teachers have not added lessons for your class yet.</Empty>}
            </Async>
          </Card>
        </div>
        <Async data={progress.data} error={null}>
          {(p) => (
            <div className="grid h-fit gap-5">
              <Card>
                <CardHeader title="Class table" subtitle="Classmates show first name and initial." />
                <ol className="grid gap-1.5">
                  {p.leaderboard.map((r) => (
                    <li key={r.studentId} className={cn("flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-sm", r.isMe ? "bg-brand-50 font-semibold" : "odd:bg-canvas/60")}>
                      <span className="flex min-w-0 items-center gap-2"><span className="w-5 text-right font-bold text-muted">{r.rank}</span><span className="truncate">{r.name}</span></span>
                      <span className="font-semibold">{r.points}</span>
                    </li>
                  ))}
                </ol>
              </Card>
              <Card>
                <CardHeader title="Badges" subtitle={`${p.badges.filter((b) => b.earned).length} of ${p.badges.length} earned`} />
                <ul className="grid grid-cols-2 gap-2">
                  {p.badges.map((b) => (
                    <li key={b.key} className={cn("rounded-2xl border p-3 text-sm", b.earned ? "border-amber-300 bg-amber-50" : "border-line opacity-60")}>
                      <Award className={cn("mb-1 h-5 w-5", b.earned ? "text-amber-600" : "text-muted")} />
                      <p className="font-semibold">{b.name}</p>
                      <p className="text-xs text-muted">{b.description}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted">Points: lesson {p.pointsFor.lesson}, CBT test {p.pointsFor.cbt}, exam practice {p.pointsFor.prep}.</p>
              </Card>
            </div>
          )}
        </Async>
      </div>
    </>
  );
}
