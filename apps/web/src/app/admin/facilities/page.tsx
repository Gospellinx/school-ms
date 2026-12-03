"use client";
import * as React from "react";
import { BedDouble, BookOpen, Bus, Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select } from "@/components/ui/input";
import { Table, TD, TH, THead, TR } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { StudentPicker } from "@/components/widgets/student-picker";
import { api, useApi } from "@/lib/api";
import { naira, phone, shortDate } from "@/lib/format";
import { useAction } from "@/lib/useAction";

interface Occupant { id: string; studentId: string; bed: string | null; name: string; admissionNumber: string; className: string | null; arm: string | null }
interface Room { id: string; name: string; capacity: number; occupants: Occupant[] }
interface Hostel { id: string; name: string; gender: string; warden: string | null; wardenPhone: string | null; rooms: Room[]; capacity: number; occupied: number }
interface Book { id: string; title: string; author: string | null; category: string | null; shelf: string | null; copies: number; out: number; available: number }
interface Loan { id: string; title: string; borrower: string; status: string; dueOn: string | null; borrowedOn: string | null; overdue: boolean }
interface Rider { studentId: string; stop: string | null; name: string; admissionNumber: string; className: string | null; arm: string | null }
interface Route { id: string; name: string; vehicle: string | null; driverName: string | null; driverPhone: string | null; capacity: number; feeKobo: number; stops: string[]; pickupTime: string | null; riders: Rider[] }

const cls = (c: string | null, arm: string | null) => (c ? `${c}${arm ? ` ${arm}` : ""}` : "");
const inTwoWeeks = () => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

export default function FacilitiesPage() {
  const [tab, setTab] = React.useState("Hostel");
  return (
    <>
      <PageHeader title="Facilities" subtitle="Boarding houses, the library and school buses in one place." />
      <Tabs className="mb-5" tabs={["Hostel", "Library", "Transport"]} value={tab} onChange={setTab} />
      {tab === "Hostel" ? <Hostels /> : tab === "Library" ? <Library /> : <Transport />}
    </>
  );
}

/* ----------------------------- Hostel ----------------------------- */

function Hostels() {
  const list = useApi<Hostel[]>("hostels");
  const [adding, setAdding] = React.useState(false);
  const [placing, setPlacing] = React.useState<Hostel | null>(null);
  const a = useAction();
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add hostel</Button>
      </div>
      <ErrorNote>{a.error}</ErrorNote>
      <SuccessNote>{a.notice}</SuccessNote>
      <Async data={list.data} error={list.error}>
        {(rows) => rows.length ? (
          rows.map((h) => (
            <Card key={h.id}>
              <CardHeader
                title={h.name}
                subtitle={`${h.gender === "mixed" ? "Mixed" : h.gender === "male" ? "Boys" : "Girls"} · ${h.occupied} of ${h.capacity} beds taken${h.warden ? ` · Warden ${h.warden}${h.wardenPhone ? ` (${phone(h.wardenPhone)})` : ""}` : ""}`}
                action={<Button size="sm" onClick={() => setPlacing(h)} disabled={!h.rooms.length}>Place a student</Button>}
              />
              <RoomAdder hostelId={h.id} onDone={list.reload} />
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {h.rooms.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-line p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="font-semibold">{r.name}</p>
                      <span className="flex items-center gap-1">
                        <Badge tone={r.occupants.length >= r.capacity ? "red" : "green"}>{r.occupants.length}/{r.capacity}</Badge>
                        {!r.occupants.length ? (
                          <button aria-label={`Remove ${r.name}`} className="text-muted hover:text-rose-600" onClick={() => void a.run(() => api(`hostels/rooms/${r.id}`, { method: "DELETE" }), "Room removed.").then(list.reload)}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </span>
                    </div>
                    <ul className="grid gap-1 text-sm">
                      {r.occupants.map((o) => (
                        <li key={o.id} className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate">{o.name} <span className="text-xs text-muted">{cls(o.className, o.arm)}{o.bed ? ` · bed ${o.bed}` : ""}</span></span>
                          <button aria-label={`Move ${o.name} out`} className="text-muted hover:text-rose-600" onClick={() => void a.run(() => api(`hostels/allocations/${o.studentId}`, { method: "DELETE" }), `${o.name} moved out.`).then(list.reload)}>
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                      {!r.occupants.length ? <li className="text-xs text-muted">Empty</li> : null}
                    </ul>
                  </div>
                ))}
              </div>
            </Card>
          ))
        ) : <Card><Empty icon={BedDouble} title="No hostels yet">Add each boarding house, then its rooms and how many beds each has.</Empty></Card>}
      </Async>
      <HostelDialog open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void list.reload(); }} />
      {placing ? <PlaceDialog hostel={placing} onClose={() => setPlacing(null)} onDone={() => { setPlacing(null); void list.reload(); }} /> : null}
    </div>
  );
}

function RoomAdder({ hostelId, onDone }: { hostelId: string; onDone: () => unknown }) {
  const a = useAction();
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const r = await a.run(() => api(`hostels/${hostelId}/rooms`, { method: "POST", body: { name: String(f.get("name")), capacity: Number(f.get("capacity")) } }));
    if (r) { form.reset(); void onDone(); }
  }
  return (
    <form onSubmit={add} className="flex flex-wrap items-end gap-2">
      <div><Label>New room</Label><Input name="name" placeholder="Room 1" required className="w-36" /></div>
      <div><Label>Beds</Label><Input name="capacity" type="number" min={1} max={100} defaultValue={8} required className="w-24" /></div>
      <Button variant="outline" disabled={a.busy}><Plus className="h-4 w-4" /> Add room</Button>
      <ErrorNote className="w-full">{a.error}</ErrorNote>
    </form>
  );
}

function HostelDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api("hostels", { method: "POST", body: { name: f.get("name"), gender: f.get("gender"), warden: f.get("warden") || null, wardenPhone: f.get("wardenPhone") || null } }));
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add a hostel">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label>Name</Label><Input name="name" placeholder="Queen Amina House" required /></div>
        <div><Label>Who stays here</Label><Select name="gender" className="w-full"><option value="female">Girls</option><option value="male">Boys</option><option value="mixed">Mixed</option></Select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Warden</Label><Input name="warden" /></div>
          <div><Label>Warden phone</Label><Input name="wardenPhone" /></div>
        </div>
        <Button disabled={a.busy}>Save hostel</Button>
      </form>
    </Dialog>
  );
}

function PlaceDialog({ hostel, onClose, onDone }: { hostel: Hostel; onClose: () => void; onDone: () => void }) {
  const [studentId, setStudentId] = React.useState("");
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api("hostels/allocations", { method: "PUT", body: { studentId, roomId: f.get("roomId"), bed: (f.get("bed") as string) || undefined } }));
    if (r) onDone();
  }
  return (
    <Dialog open onClose={onClose} title={`Place a student in ${hostel.name}`} subtitle="A student already in a room is moved here.">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <StudentPicker value={studentId} onChange={setStudentId} />
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Room</Label>
            <Select name="roomId" className="w-full">
              {hostel.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.capacity - r.occupants.length} free)</option>)}
            </Select>
          </div>
          <div><Label>Bed (optional)</Label><Input name="bed" placeholder="Top 3" /></div>
        </div>
        <Button disabled={a.busy || !studentId}>Place student</Button>
      </form>
    </Dialog>
  );
}

/* ----------------------------- Library ----------------------------- */

function Library() {
  const [q, setQ] = React.useState("");
  const books = useApi<Book[]>(`library/books${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const loans = useApi<Loan[]>("library/loans");
  const [adding, setAdding] = React.useState(false);
  const [lending, setLending] = React.useState<Book | null>(null);
  const a = useAction();
  const reload = () => { void books.reload(); void loans.reload(); };
  const act = (l: Loan, action: "lend" | "decline" | "return", msg: string) => void a.run(() => api(`library/loans/${l.id}`, { method: "PATCH", body: { action } }), msg).then(reload);
  return (
    <div className="grid gap-5">
      <ErrorNote>{a.error}</ErrorNote>
      <SuccessNote>{a.notice}</SuccessNote>
      <Card>
        <CardHeader title="Requests and books out" subtitle="Students ask for books from their portal. Overdue books are in red." />
        <Async data={loans.data} error={loans.error}>
          {(rows) => rows.length ? (
            <Table>
              <THead><tr><TH>Book</TH><TH>Borrower</TH><TH>Status</TH><TH>Due</TH><TH /></tr></THead>
              <tbody>
                {rows.map((l) => (
                  <TR key={l.id}>
                    <TD className="font-medium">{l.title}</TD>
                    <TD>{l.borrower}</TD>
                    <TD>{l.status === "requested" ? <Badge tone="amber">Requested</Badge> : l.overdue ? <Badge tone="red">Overdue</Badge> : <Badge tone="blue">Out</Badge>}</TD>
                    <TD className={l.overdue ? "font-semibold text-rose-600" : ""}>{l.dueOn ? shortDate(l.dueOn) : "—"}</TD>
                    <TD className="text-right">
                      {l.status === "requested" ? (
                        <span className="inline-flex gap-1.5">
                          <Button size="sm" disabled={a.busy} onClick={() => act(l, "lend", "Lent for two weeks.")}>Lend</Button>
                          <Button size="sm" variant="ghost" disabled={a.busy} onClick={() => act(l, "decline", "Request declined.")}>Decline</Button>
                        </span>
                      ) : <Button size="sm" variant="outline" disabled={a.busy} onClick={() => act(l, "return", "Marked returned.")}>Returned</Button>}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          ) : <p className="text-sm text-muted">No requests and no books out.</p>}
        </Async>
      </Card>
      <Card>
        <CardHeader
          title="Catalogue"
          action={<Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add book</Button>}
        />
        <Input placeholder="Search title or author" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3 max-w-sm" />
        <Async data={books.data} error={books.error}>
          {(rows) => rows.length ? (
            <Table>
              <THead><tr><TH>Title</TH><TH>Author</TH><TH>Shelf</TH><TH>Available</TH><TH /></tr></THead>
              <tbody>
                {rows.map((b) => (
                  <TR key={b.id}>
                    <TD><span className="font-medium">{b.title}</span>{b.category ? <span className="block text-xs text-muted">{b.category}</span> : null}</TD>
                    <TD>{b.author ?? "—"}</TD>
                    <TD>{b.shelf ?? "—"}</TD>
                    <TD><Badge tone={b.available ? "green" : "gray"}>{b.available} of {b.copies}</Badge></TD>
                    <TD className="text-right"><Button size="sm" variant="outline" disabled={!b.available} onClick={() => setLending(b)}>Lend</Button></TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          ) : <Empty icon={BookOpen} title={q ? "No books match" : "No books yet"}>Add the books on your shelves and how many copies of each.</Empty>}
        </Async>
      </Card>
      <BookDialog open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
      {lending ? <LendDialog book={lending} onClose={() => setLending(null)} onDone={() => { setLending(null); reload(); }} /> : null}
    </div>
  );
}

function BookDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => (f.get(k) as string) || null;
    const r = await a.run(() => api("library/books", { method: "POST", body: { title: f.get("title"), author: s("author"), isbn: s("isbn"), category: s("category"), shelf: s("shelf"), copies: Number(f.get("copies")) } }));
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add a book">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label>Title</Label><Input name="title" required /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Author</Label><Input name="author" /></div>
          <div><Label>ISBN</Label><Input name="isbn" /></div>
          <div><Label>Category</Label><Input name="category" placeholder="Literature" /></div>
          <div><Label>Shelf</Label><Input name="shelf" placeholder="B2" /></div>
          <div><Label>Copies</Label><Input name="copies" type="number" min={1} max={1000} defaultValue={1} required /></div>
        </div>
        <Button disabled={a.busy}>Save book</Button>
      </form>
    </Dialog>
  );
}

function LendDialog({ book, onClose, onDone }: { book: Book; onClose: () => void; onDone: () => void }) {
  const [studentId, setStudentId] = React.useState("");
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api("library/loans", { method: "POST", body: { bookId: book.id, studentId, dueOn: f.get("dueOn") } }));
    if (r) onDone();
  }
  return (
    <Dialog open onClose={onClose} title={`Lend “${book.title}”`}>
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <StudentPicker value={studentId} onChange={setStudentId} />
        <div><Label>Bring back by</Label><Input name="dueOn" type="date" defaultValue={inTwoWeeks()} required /></div>
        <Button disabled={a.busy || !studentId}>Lend book</Button>
      </form>
    </Dialog>
  );
}

/* ----------------------------- Transport ----------------------------- */

function Transport() {
  const routes = useApi<Route[]>("transport/routes");
  const [adding, setAdding] = React.useState(false);
  const [boarding, setBoarding] = React.useState<Route | null>(null);
  const a = useAction();
  return (
    <div className="grid gap-5">
      <div><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add route</Button></div>
      <ErrorNote>{a.error}</ErrorNote>
      <SuccessNote>{a.notice}</SuccessNote>
      <Async data={routes.data} error={routes.error}>
        {(rows) => rows.length ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {rows.map((r) => (
              <Card key={r.id}>
                <CardHeader
                  title={r.name}
                  subtitle={[r.vehicle, r.driverName ? `Driver ${r.driverName}${r.driverPhone ? ` (${phone(r.driverPhone)})` : ""}` : null, r.pickupTime ? `Pick-up ${r.pickupTime}` : null, r.feeKobo ? `${naira(r.feeKobo)} a term` : null].filter(Boolean).join(" · ")}
                  action={<Button size="sm" onClick={() => setBoarding(r)}>Add rider</Button>}
                />
                <div className="mb-3 flex flex-wrap gap-1.5">
                  <Badge tone={r.riders.length >= r.capacity ? "red" : "green"}>{r.riders.length}/{r.capacity} seats</Badge>
                  {r.stops.map((s) => <Badge key={s} tone="gray">{s}</Badge>)}
                </div>
                <ul className="grid gap-1 text-sm">
                  {r.riders.map((x) => (
                    <li key={x.studentId} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{x.name} <span className="text-xs text-muted">{cls(x.className, x.arm)}{x.stop ? ` · ${x.stop}` : ""}</span></span>
                      <button aria-label={`Take ${x.name} off`} className="text-muted hover:text-rose-600" onClick={() => void a.run(() => api(`transport/riders/${x.studentId}`, { method: "DELETE" }), `${x.name} taken off the bus.`).then(routes.reload)}>
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                  {!r.riders.length ? <li className="text-xs text-muted">No riders yet</li> : null}
                </ul>
              </Card>
            ))}
          </div>
        ) : <Card><Empty icon={Bus} title="No bus routes yet">Add each route with its stops, driver and seats. Parents see their child’s bus, stop and driver’s number.</Empty></Card>}
      </Async>
      <RouteDialog open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void routes.reload(); }} />
      {boarding ? <RiderDialog route={boarding} onClose={() => setBoarding(null)} onDone={() => { setBoarding(null); void routes.reload(); }} /> : null}
    </div>
  );
}

function RouteDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => (f.get(k) as string) || null;
    const stops = String(f.get("stops") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const r = await a.run(() =>
      api("transport/routes", {
        method: "POST",
        body: { name: f.get("name"), vehicle: s("vehicle"), driverName: s("driverName"), driverPhone: s("driverPhone"), capacity: Number(f.get("capacity")), feeKobo: Math.round(Number(f.get("fee") || 0) * 100), stops, pickupTime: s("pickupTime") },
      }),
    );
    if (r) onDone();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add a bus route">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <div><Label>Route name</Label><Input name="name" placeholder="Gwarinpa – Life Camp" required /></div>
        <div><Label>Stops (comma separated)</Label><Input name="stops" placeholder="3rd Avenue, Charley Boy junction, Life Camp gate" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Vehicle</Label><Input name="vehicle" placeholder="Toyota Hiace ABJ 123 XY" /></div>
          <div><Label>Seats</Label><Input name="capacity" type="number" min={1} max={100} defaultValue={18} required /></div>
          <div><Label>Driver</Label><Input name="driverName" /></div>
          <div><Label>Driver phone</Label><Input name="driverPhone" /></div>
          <div><Label>Pick-up time</Label><Input name="pickupTime" placeholder="06:30" /></div>
          <div><Label>Fee per term (₦)</Label><Input name="fee" type="number" min={0} step="0.01" defaultValue={0} /></div>
        </div>
        <Button disabled={a.busy}>Save route</Button>
      </form>
    </Dialog>
  );
}

function RiderDialog({ route, onClose, onDone }: { route: Route; onClose: () => void; onDone: () => void }) {
  const [studentId, setStudentId] = React.useState("");
  const a = useAction();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() => api("transport/riders", { method: "PUT", body: { studentId, routeId: route.id, stop: (f.get("stop") as string) || undefined } }));
    if (r) onDone();
  }
  return (
    <Dialog open onClose={onClose} title={`Add a rider to ${route.name}`} subtitle="A student already on another bus is moved here.">
      <form className="grid gap-4" onSubmit={save}>
        <ErrorNote>{a.error}</ErrorNote>
        <StudentPicker value={studentId} onChange={setStudentId} />
        <div><Label>Stop</Label>
          <Select name="stop" className="w-full">
            <option value="">—</option>
            {route.stops.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </div>
        <Button disabled={a.busy || !studentId}>Add rider</Button>
      </form>
    </Dialog>
  );
}
