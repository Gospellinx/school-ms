"use client";
import * as React from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Async, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { WeekGrid, type Period, type Week } from "@/components/pages/timetable";
import { api, useApi } from "@/lib/api";
import { className, type ClassSubject, type SchoolClass } from "@/lib/types";
import { useAction } from "@/lib/useAction";

type Draft = { label: string; startsAt: string; endsAt: string; isBreak: boolean };
const DEFAULT: Draft[] = [
  { label: "Period 1", startsAt: "08:00", endsAt: "08:40", isBreak: false },
  { label: "Period 2", startsAt: "08:40", endsAt: "09:20", isBreak: false },
  { label: "Period 3", startsAt: "09:20", endsAt: "10:00", isBreak: false },
  { label: "Short break", startsAt: "10:00", endsAt: "10:20", isBreak: true },
  { label: "Period 4", startsAt: "10:20", endsAt: "11:00", isBreak: false },
  { label: "Period 5", startsAt: "11:00", endsAt: "11:40", isBreak: false },
  { label: "Long break", startsAt: "11:40", endsAt: "12:20", isBreak: true },
  { label: "Period 6", startsAt: "12:20", endsAt: "13:00", isBreak: false },
  { label: "Period 7", startsAt: "13:00", endsAt: "13:40", isBreak: false },
];

export default function TimetableAdmin() {
  const periods = useApi<Period[]>("timetable/periods");
  const { data: classes } = useApi<SchoolClass[]>("classes");
  const [classId, setClassId] = React.useState("");
  React.useEffect(() => {
    if (!classId && classes?.length) setClassId(classes[0].id);
  }, [classes, classId]);

  return (
    <>
      <PageHeader title="Timetable" subtitle="Set the school day once, then fill each class's week. A teacher cannot be booked in two classes at the same time." />
      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        <Async data={periods.data} error={periods.error}>{(p) => <PeriodsEditor initial={p} onSaved={() => void periods.reload()} />}</Async>
        <Card>
          <CardHeader
            title="Class timetable"
            subtitle="Pick a subject for each period. Teachers come from Classes & Subjects."
            action={
              <Select value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
                {(classes ?? []).map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
              </Select>
            }
          />
          {classId && periods.data ? <ClassEditor key={`${classId}-${periods.data.length}`} classId={classId} /> : null}
        </Card>
      </div>
    </>
  );
}

function PeriodsEditor({ initial, onSaved }: { initial: Period[]; onSaved: () => void }) {
  const [rows, setRows] = React.useState<Draft[]>(initial.length ? initial.map(({ label, startsAt, endsAt, isBreak }) => ({ label, startsAt, endsAt, isBreak })) : DEFAULT);
  const a = useAction();
  const set = (i: number, patch: Partial<Draft>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <Card>
      <CardHeader title="School day" subtitle={initial.length ? "Your periods and breaks." : "A typical day to start from. Change the times, then save."} />
      <ErrorNote className="mb-3">{a.error}</ErrorNote>
      <SuccessNote className="mb-3">{a.notice}</SuccessNote>
      <div className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_74px_74px_auto] items-center gap-1.5">
            <Input value={r.label} onChange={(e) => set(i, { label: e.target.value })} aria-label="Name" className="h-9" />
            <Input type="time" value={r.startsAt} onChange={(e) => set(i, { startsAt: e.target.value })} aria-label="Starts" className="h-9 px-1.5" />
            <Input type="time" value={r.endsAt} onChange={(e) => set(i, { endsAt: e.target.value })} aria-label="Ends" className="h-9 px-1.5" />
            <div className="flex items-center">
              <label className="flex items-center gap-1 px-1 text-xs text-muted" title="Break"><input type="checkbox" checked={r.isBreak} onChange={(e) => set(i, { isBreak: e.target.checked })} /> Break</label>
              <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label={`Remove ${r.label}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => { const last = rows[rows.length - 1]; setRows([...rows, { label: `Period ${rows.filter((r) => !r.isBreak).length + 1}`, startsAt: last?.endsAt ?? "08:00", endsAt: last?.endsAt ?? "08:40", isBreak: false }]); }}>
          <Plus className="h-4 w-4" /> Add period
        </Button>
        <Button size="sm" disabled={a.busy} onClick={() => void a.run(() => api("timetable/periods", { method: "PUT", body: { periods: rows } }), "School day saved.").then((r) => r && onSaved())}>
          <Save className="h-4 w-4" /> Save school day
        </Button>
      </div>
    </Card>
  );
}

function ClassEditor({ classId }: { classId: string }) {
  const week = useApi<Omit<Week, "slots"> & { slots: (Week["slots"][number] & { subjectId: string })[] }>(`timetable/classes/${classId}`);
  const { data: subjects } = useApi<ClassSubject[]>(`classes/${classId}/subjects`);
  const [cells, setCells] = React.useState<Record<string, string>>({});
  const [editing, setEditing] = React.useState(false);
  const a = useAction();
  React.useEffect(() => {
    if (week.data) setCells(Object.fromEntries(week.data.slots.map((s) => [`${s.day}|${s.periodId}`, s.subjectId])));
  }, [week.data]);

  async function save() {
    const slots = Object.entries(cells)
      .filter(([, v]) => v)
      .map(([k, subjectId]) => {
        const [day, periodId] = k.split("|");
        return { day: Number(day), periodId, subjectId };
      });
    const r = await a.run(() => api<Week>(`timetable/classes/${classId}`, { method: "PUT", body: { slots } }), "Timetable saved.");
    if (r) {
      setEditing(false);
      void week.reload();
    }
  }

  return (
    <Async data={week.data} error={week.error}>
      {(w) =>
        !w.periods.length ? (
          <p className="text-sm text-muted">Save the school day first.</p>
        ) : editing ? (
          <>
            <ErrorNote className="mb-3">{a.error}</ErrorNote>
            <div className="-mx-5 overflow-x-auto sm:-mx-6">
              <table className="w-full min-w-[760px] border-separate border-spacing-1 text-sm">
                <thead>
                  <tr><th className="w-28 px-2 py-2 text-left text-xs uppercase text-muted">Time</th>{w.days.map((d) => <th key={d} className="px-2 py-2 text-left text-xs uppercase text-muted">{d}</th>)}</tr>
                </thead>
                <tbody>
                  {w.periods.map((p) => (
                    <tr key={p.id}>
                      <td className="px-2 py-1"><p className="font-semibold">{p.label}</p><p className="text-xs text-muted">{p.startsAt}–{p.endsAt}</p></td>
                      {p.isBreak ? (
                        <td colSpan={5} className="rounded-xl bg-canvas text-center text-xs font-semibold text-muted">{p.label}</td>
                      ) : (
                        w.days.map((_, i) => {
                          const key = `${i + 1}|${p.id}`;
                          return (
                            <td key={i}>
                              <Select value={cells[key] ?? ""} onChange={(e) => setCells({ ...cells, [key]: e.target.value })} className="h-9 w-full text-xs" aria-label={`${w.days[i]} ${p.label}`}>
                                <option value="">—</option>
                                {(subjects ?? []).map((s) => <option key={s.subjectId} value={s.subjectId}>{s.name}</option>)}
                              </Select>
                            </td>
                          );
                        })
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex gap-2">
              <Button disabled={a.busy} onClick={() => void save()}><Save className="h-4 w-4" /> Save timetable</Button>
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </>
        ) : (
          <>
            <SuccessNote className="mb-3">{a.notice}</SuccessNote>
            <WeekGrid week={w} detail={(s) => s.teacher} />
            <Button className="mt-4" onClick={() => setEditing(true)}>Edit this week</Button>
          </>
        )
      }
    </Async>
  );
}
