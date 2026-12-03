"use client";
import { Suspense } from "react";
import { BedDouble, BookOpen, Bus } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { WeekGrid, type Week } from "@/components/pages/timetable";
import { Card, CardHeader } from "@/components/ui/card";
import { Async, Empty, Loading } from "@/components/ui/feedback";
import { useApi } from "@/lib/api";
import { ChildPicker, childClass, childName, useChild } from "@/lib/child";
import { phone, shortDate } from "@/lib/format";

interface Services {
  hostel: { hostel: string; room: string; bed: string | null; warden: string | null; wardenPhone: string | null } | null;
  transport: { route: string; stop: string | null; pickupTime: string | null; driverName: string | null; driverPhone: string | null; vehicle: string | null } | null;
  books: { title: string; dueOn: string | null }[];
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-muted">{label}</span><span className="text-right font-medium">{value}</span></div>;
}

function SchoolLife() {
  const child = useChild();
  const week = useApi<Week>(child ? `parent/children/${child.id}/timetable` : null);
  const services = useApi<Services>(child ? `parent/children/${child.id}/services` : null);
  if (!child) return <Card><Empty title="No children linked yet" /></Card>;
  return (
    <>
      <PageHeader title="School life" subtitle={`${childName(child)} · ${childClass(child)}`} actions={<ChildPicker current={child} />} />
      <Async data={services.data} error={services.error}>
        {(s) => (
          <div className="mb-5 grid gap-5 md:grid-cols-3">
            <Card>
              <CardHeader title={<span className="flex items-center gap-2"><Bus className="h-5 w-5 text-brand-600" /> School bus</span>} />
              {s.transport ? (
                <>
                  <Row label="Route" value={s.transport.route} />
                  {s.transport.stop ? <Row label="Stop" value={s.transport.stop} /> : null}
                  {s.transport.pickupTime ? <Row label="Pick-up" value={s.transport.pickupTime} /> : null}
                  {s.transport.driverName ? <Row label="Driver" value={s.transport.driverName} /> : null}
                  {s.transport.driverPhone ? <Row label="Driver’s phone" value={<a className="text-brand-700 underline" href={`tel:${s.transport.driverPhone}`}>{phone(s.transport.driverPhone)}</a>} /> : null}
                  {s.transport.vehicle ? <Row label="Vehicle" value={s.transport.vehicle} /> : null}
                </>
              ) : <p className="text-sm text-muted">Not on a school bus.</p>}
            </Card>
            <Card>
              <CardHeader title={<span className="flex items-center gap-2"><BedDouble className="h-5 w-5 text-brand-600" /> Boarding</span>} />
              {s.hostel ? (
                <>
                  <Row label="Hostel" value={s.hostel.hostel} />
                  <Row label="Room" value={`${s.hostel.room}${s.hostel.bed ? `, bed ${s.hostel.bed}` : ""}`} />
                  {s.hostel.warden ? <Row label="Warden" value={s.hostel.warden} /> : null}
                  {s.hostel.wardenPhone ? <Row label="Warden’s phone" value={<a className="text-brand-700 underline" href={`tel:${s.hostel.wardenPhone}`}>{phone(s.hostel.wardenPhone)}</a>} /> : null}
                </>
              ) : <p className="text-sm text-muted">Day student.</p>}
            </Card>
            <Card>
              <CardHeader title={<span className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-brand-600" /> Library books</span>} />
              {s.books.length ? s.books.map((b) => <Row key={b.title} label={b.title} value={`Due ${shortDate(b.dueOn)}`} />) : <p className="text-sm text-muted">No books out.</p>}
            </Card>
          </div>
        )}
      </Async>
      <Card>
        <CardHeader title="Timetable" />
        <Async data={week.data} error={week.error}>{(w) => <WeekGrid week={w} detail={(x) => x.teacher} />}</Async>
      </Card>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading />}><SchoolLife /></Suspense>;
}
