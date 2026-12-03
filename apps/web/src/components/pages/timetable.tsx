"use client";
import { CalendarDays, Coffee } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { Async, Empty } from "@/components/ui/feedback";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface Period { id: string; label: string; startsAt: string; endsAt: string; isBreak: boolean; sortOrder: number }
export interface Slot { id: string; day: number; periodId: string; subject: string; teacher?: string | null; className?: string; arm?: string }
export interface Week { days: string[]; periods: Period[]; slots: Slot[] }

const COLORS = ["bg-brand-50 text-brand-700", "bg-orchid-100 text-orchid-600", "bg-amber-50 text-amber-700", "bg-sky-50 text-sky-700", "bg-rose-50 text-rose-600", "bg-emerald-50 text-emerald-700"];

/** Days across, periods down. Each subject keeps its colour through the week. */
export function WeekGrid({ week, detail }: { week: Week; detail?: (s: Slot) => string | null | undefined }) {
  const subjects = [...new Set(week.slots.map((s) => s.subject))].sort();
  const color = (s: string) => COLORS[subjects.indexOf(s) % COLORS.length];
  if (!week.periods.length) {
    return <Empty icon={CalendarDays} title="No timetable yet">The school has not set its periods and timetable yet.</Empty>;
  }
  return (
    <div className="-mx-5 overflow-x-auto sm:-mx-6">
      <table className="w-full min-w-[720px] border-separate border-spacing-1 text-sm">
        <thead>
          <tr>
            <th className="w-28 px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">Time</th>
            {week.days.map((d) => <th key={d} className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">{d}</th>)}
          </tr>
        </thead>
        <tbody>
          {week.periods.map((p) => (
            <tr key={p.id}>
              <td className="px-2 py-2 align-top">
                <p className="font-semibold">{p.label}</p>
                <p className="text-xs text-muted tabular-nums">{p.startsAt}–{p.endsAt}</p>
              </td>
              {p.isBreak ? (
                <td colSpan={week.days.length} className="rounded-xl bg-canvas px-3 py-2 text-center text-xs font-semibold text-muted"><Coffee className="mr-1 inline h-3.5 w-3.5" />{p.label}</td>
              ) : (
                week.days.map((_, i) => {
                  const s = week.slots.find((x) => x.day === i + 1 && x.periodId === p.id);
                  return (
                    <td key={i} className={cn("h-14 rounded-xl px-3 py-2 align-top", s ? color(s.subject) : "bg-canvas/50")}>
                      {s ? (
                        <>
                          <p className="font-semibold leading-tight">{s.subject}</p>
                          {detail?.(s) ? <p className="mt-0.5 text-xs opacity-80">{detail(s)}</p> : null}
                        </>
                      ) : null}
                    </td>
                  );
                })
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A portal's own timetable page: student, teacher or a parent's child. */
export function TimetableView({ title, subtitle, path, detail }: { title: string; subtitle: string; path: string | null; detail?: (s: Slot) => string | null | undefined }) {
  const { data, error } = useApi<Week>(path);
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <Card>
        <Async data={data} error={error}>{(w) => <WeekGrid week={w} detail={detail} />}</Async>
      </Card>
    </>
  );
}
