"use client";
import * as React from "react";
import { BadgeCheck, Banknote, Plus, Printer, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input, Label, Select } from "@/components/ui/input";
import { Table, THead, TH, TR, TD } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { StatCard } from "@/components/widgets/stat-card";
import { api, useApi } from "@/lib/api";
import { naira, shortDate } from "@/lib/format";
import { roleLabel, useStaff } from "@/lib/session";
import { useAction } from "@/lib/useAction";
import { PayslipCard } from "@/components/pages/payslip";
import { cn } from "@/lib/utils";

interface Summary {
  year: number;
  months: { month: string; feeKobo: number; otherIncomeKobo: number; expenseKobo: number; netKobo: number }[];
  categories: { kind: string; category: string; kobo: number }[];
  totals: { feeKobo: number; otherIncomeKobo: number; expenseKobo: number; netKobo: number };
}
interface Entry { id: string; kind: "income" | "expense"; category: string; amountKobo: number; occurredOn: string; description: string | null; method: string | null; source: string }
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const toKobo = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[,₦\s]/g, "")) * 100);

export default function FinancePage() {
  const me = useStaff();
  const [tab, setTab] = React.useState("Books");
  const canPayroll = me.staff.role !== "teacher";
  return (
    <>
      <PageHeader title="Finance" subtitle="Money in and out beyond fees, staff salaries, and what the school keeps each month." />
      <Tabs className="no-print mb-5" tabs={canPayroll ? ["Books", "Payroll"] : ["Books"]} value={tab} onChange={setTab} />
      {tab === "Books" ? <Books /> : <Payroll isOwner={me.staff.role === "proprietor"} />}
    </>
  );
}

function Books() {
  const [year, setYear] = React.useState(Number(today().slice(0, 4)));
  const summary = useApi<Summary>(`finance/summary?year=${year}`);
  const entries = useApi<Entry[]>(`finance/ledger?from=${year}-01-01&to=${year}-12-31`);
  const { data: cats } = useApi<{ expense: string[]; income: string[] }>("finance/categories");
  const [adding, setAdding] = React.useState<"income" | "expense" | null>(null);
  const a = useAction();
  const reload = () => { void summary.reload(); void entries.reload(); };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
          {[0, 1, 2].map((d) => <option key={d} value={Number(today().slice(0, 4)) - d}>{Number(today().slice(0, 4)) - d}</option>)}
        </Select>
        <Button onClick={() => setAdding("expense")}><Plus className="h-4 w-4" /> Record expense</Button>
        <Button variant="secondary" onClick={() => setAdding("income")}><Plus className="h-4 w-4" /> Record other income</Button>
      </div>
      <Async data={summary.data} error={summary.error}>
        {(s) => {
          const peak = Math.max(1, ...s.months.map((m) => Math.max(m.feeKobo + m.otherIncomeKobo, m.expenseKobo)));
          return (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard icon={Wallet} label="Fees collected" value={naira(s.totals.feeKobo, { compact: true })} />
                <StatCard icon={TrendingUp} label="Other income" value={naira(s.totals.otherIncomeKobo, { compact: true })} tone="green" />
                <StatCard icon={TrendingDown} label="Expenses" value={naira(s.totals.expenseKobo, { compact: true })} tone="amber" />
                <StatCard icon={Banknote} label={s.totals.netKobo >= 0 ? "Left over" : "Short by"} value={naira(Math.abs(s.totals.netKobo), { compact: true })} tone="orchid" />
              </div>
              <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
                <Card>
                  <CardHeader title={`Month by month, ${s.year}`} subtitle="Blue is money in (fees and other income). Orange is money out." />
                  <div className="flex h-56 items-end gap-1.5 sm:gap-3">
                    {s.months.map((m, i) => (
                      <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${MONTHS[i]}: in ${naira(m.feeKobo + m.otherIncomeKobo)}, out ${naira(m.expenseKobo)}`}>
                        <div className="flex h-full w-full items-end justify-center gap-0.5">
                          <div className="w-1/2 max-w-4 rounded-t-md bg-brand-500" style={{ height: `${((m.feeKobo + m.otherIncomeKobo) / peak) * 100}%` }} />
                          <div className="w-1/2 max-w-4 rounded-t-md bg-orange-400" style={{ height: `${(m.expenseKobo / peak) * 100}%` }} />
                        </div>
                        <span className="text-[11px] text-muted">{MONTHS[i]}</span>
                      </div>
                    ))}
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Where money went" subtitle="Expenses by category this year" />
                  {s.categories.filter((c) => c.kind === "expense").length ? (
                    <ul className="flex flex-col gap-3">
                      {s.categories.filter((c) => c.kind === "expense").map((c) => (
                        <li key={c.category}>
                          <div className="flex justify-between text-sm"><span className="font-medium">{c.category}</span><span className="tabular-nums">{naira(c.kobo)}</span></div>
                          <div className="mt-1 h-2 rounded-full bg-canvas"><div className="h-2 rounded-full bg-orange-400" style={{ width: `${(c.kobo / Math.max(1, s.totals.expenseKobo)) * 100}%` }} /></div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-muted">No expenses recorded this year.</p>}
                </Card>
              </div>
            </>
          );
        }}
      </Async>
      <Card>
        <CardHeader title="Entries" subtitle="Fee payments are counted automatically from Fees and are not listed here." />
        <ErrorNote className="mb-3">{a.error}</ErrorNote>
        <Async data={entries.data} error={entries.error}>
          {(rows) =>
            rows.length ? (
              <Table>
                <THead><tr><TH>Date</TH><TH>Category</TH><TH>Details</TH><TH>Method</TH><TH className="text-right">Amount</TH><TH /></tr></THead>
                <tbody>
                  {rows.map((r) => (
                    <TR key={r.id}>
                      <TD>{shortDate(r.occurredOn)}</TD>
                      <TD><Badge tone={r.kind === "income" ? "green" : "amber"}>{r.category}</Badge></TD>
                      <TD className="text-muted">{r.description}</TD>
                      <TD className="capitalize">{r.method}</TD>
                      <TD className={cn("text-right font-semibold tabular-nums", r.kind === "expense" && "text-orange-600")}>{r.kind === "expense" ? "−" : "+"}{naira(r.amountKobo)}</TD>
                      <TD>{r.source === "manual" ? <button className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Delete" onClick={() => void a.run(() => api(`finance/ledger/${r.id}`, { method: "DELETE" })).then(reload)}><Trash2 className="h-4 w-4" /></button> : <Badge tone="gray">Payroll</Badge>}</TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            ) : <Empty title="Nothing recorded yet">Record diesel, repairs, salaries and other spending to see what the school keeps.</Empty>
          }
        </Async>
      </Card>
      <EntryDialog kind={adding} categories={adding ? cats?.[adding] ?? [] : []} onClose={() => setAdding(null)} onDone={reload} />
    </div>
  );
}

function EntryDialog({ kind, categories, onClose, onDone }: { kind: "income" | "expense" | null; categories: string[]; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const r = await a.run(
      () => api("finance/ledger", { method: "POST", body: { kind, category: String(f.get("category")).trim(), amountKobo: toKobo(f.get("amount")), occurredOn: f.get("occurredOn"), description: String(f.get("description") || "").trim() || undefined, method: f.get("method") } }),
      "Saved.",
    );
    if (r) { form.reset(); onDone(); }
  }
  return (
    <Dialog open={!!kind} onClose={onClose} title={kind === "income" ? "Record other income" : "Record an expense"}>
      <form className="grid gap-4" onSubmit={submit}>
        <ErrorNote>{a.error}</ErrorNote>
        <SuccessNote>{a.notice}</SuccessNote>
        <div><Label htmlFor="cat">Category</Label><Input id="cat" name="category" list="cats" required placeholder={kind === "income" ? "Uniforms and books" : "Diesel and power"} /><datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="amt">Amount (₦)</Label><Input id="amt" name="amount" inputMode="decimal" required placeholder="45,000" /></div>
          <div><Label htmlFor="on">Date</Label><Input id="on" name="occurredOn" type="date" defaultValue={today()} max={today()} required /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="desc">Details</Label><Input id="desc" name="description" placeholder="200 litres for the generator" /></div>
          <div><Label htmlFor="m">Paid by</Label><Select id="m" name="method" className="w-full" defaultValue="cash"><option value="cash">Cash</option><option value="transfer">Transfer</option><option value="pos">POS</option><option value="cheque">Cheque</option><option value="other">Other</option></Select></div>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Close</Button><Button disabled={a.busy}>Save</Button></div>
      </form>
    </Dialog>
  );
}

interface PayLine { name: string; amountKobo: number }
interface StaffPayRow { id: string; fullName: string; role: string; grossKobo: number; netKobo: number; pay: { baseKobo: number; allowances: PayLine[]; deductions: PayLine[]; bankName: string | null; accountNumber: string | null; accountName: string | null } | null }
interface Run { id: string; month: string; status: "draft" | "approved" | "paid"; grossKobo: number; netKobo: number }
interface Slip { id: string; name: string; role: string; baseKobo: number; allowances: PayLine[]; deductions: PayLine[]; grossKobo: number; netKobo: number; bankName: string | null; accountNumber: string | null }

function Payroll({ isOwner }: { isOwner: boolean }) {
  const people = useApi<StaffPayRow[]>("payroll/staff");
  const runs = useApi<Run[]>("payroll/runs");
  const [editing, setEditing] = React.useState<StaffPayRow | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const a = useAction();
  const month = today().slice(0, 7);

  return (
    <div className="grid gap-5">
      <ErrorNote>{a.error}</ErrorNote>
      <SuccessNote>{a.notice}</SuccessNote>
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card className="no-print">
          <CardHeader title="Staff pay" subtitle="Monthly salary, allowances and deductions for each person." />
          <Async data={people.data} error={people.error}>
            {(rows) => (
              <Table>
                <THead><tr><TH>Name</TH><TH>Gross</TH><TH>Take-home</TH><TH>Account</TH><TH /></tr></THead>
                <tbody>
                  {rows.map((p) => (
                    <TR key={p.id}>
                      <TD><p className="font-semibold">{p.fullName}</p><p className="text-xs text-muted">{roleLabel(p.role)}</p></TD>
                      <TD className="tabular-nums">{p.pay ? naira(p.grossKobo) : <span className="text-muted">Not set</span>}</TD>
                      <TD className="font-semibold tabular-nums">{p.pay ? naira(p.netKobo) : ""}</TD>
                      <TD className="text-xs text-muted">{p.pay?.accountNumber ? `${p.pay.bankName ?? ""} ${p.pay.accountNumber}` : ""}</TD>
                      <TD><Button size="sm" variant="outline" onClick={() => setEditing(p)}>{p.pay ? "Edit" : "Set pay"}</Button></TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            )}
          </Async>
        </Card>
        <Card className="no-print">
          <CardHeader title="Payroll runs" subtitle="Start a month, the proprietor approves it, then mark it paid. Paid salaries go into the books." />
          <Button className="mb-4 w-full" disabled={a.busy} onClick={() => void a.run(() => api<Run>("payroll/runs", { method: "POST", body: { month } }), `Payroll for ${month} started.`).then((r) => { void runs.reload(); if (r) setOpen(r.id); })}>
            <Plus className="h-4 w-4" /> Start payroll for {month}
          </Button>
          <Async data={runs.data} error={runs.error}>
            {(rows) => rows.length ? (
              <ul className="flex flex-col gap-2">
                {rows.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => setOpen(r.id)} className={cn("flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left", open === r.id ? "border-brand-400 bg-brand-50" : "border-line")}>
                      <span><span className="font-semibold">{r.month}</span><span className="block text-xs text-muted">{naira(r.netKobo)} take-home</span></span>
                      <Badge tone={r.status === "paid" ? "green" : r.status === "approved" ? "blue" : "amber"}>{r.status === "draft" ? "Draft" : r.status === "approved" ? "Approved" : "Paid"}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No payroll yet.</p>}
          </Async>
        </Card>
      </div>
      {open ? <RunDetail id={open} isOwner={isOwner} onChange={() => void runs.reload()} onDeleted={() => { setOpen(null); void runs.reload(); }} /> : null}
      <PayDialog person={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void people.reload(); }} />
    </div>
  );
}

function RunDetail({ id, isOwner, onChange, onDeleted }: { id: string; isOwner: boolean; onChange: () => void; onDeleted: () => void }) {
  const run = useApi<{ run: Run; payslips: Slip[] }>(`payroll/runs/${id}`);
  const a = useAction();
  const act = (path: string, msg: string) => void a.run(() => api(`payroll/runs/${id}/${path}`, { method: "POST" }), msg).then(() => { void run.reload(); onChange(); });
  return (
    <Async data={run.data} error={run.error}>
      {({ run: r, payslips }) => (
        <Card className="print-sheet">
          <CardHeader
            title={`Payroll for ${r.month}`}
            subtitle={`${payslips.length} staff · gross ${naira(r.grossKobo)} · take-home ${naira(r.netKobo)}`}
            action={
              <div className="no-print flex flex-wrap gap-2">
                {r.status === "draft" && isOwner ? <Button size="sm" onClick={() => act("approve", "Approved. Staff can now see their payslips.")}><BadgeCheck className="h-4 w-4" /> Approve</Button> : null}
                {r.status === "draft" && !isOwner ? <Badge tone="amber">Waiting for the proprietor to approve</Badge> : null}
                {r.status === "approved" ? <Button size="sm" onClick={() => act("paid", "Marked paid and added to the books.")}>Mark salaries paid</Button> : null}
                {r.status === "draft" ? <Button size="sm" variant="danger" onClick={() => void a.run(() => api(`payroll/runs/${id}`, { method: "DELETE" })).then((x) => x && onDeleted())}>Delete</Button> : null}
                <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print payslips</Button>
              </div>
            }
          />
          <ErrorNote className="mb-3">{a.error}</ErrorNote>
          <SuccessNote className="mb-3">{a.notice}</SuccessNote>
          <div className="grid gap-4 md:grid-cols-2">
            {payslips.map((s) => <PayslipCard key={s.id} slip={s} month={r.month} />)}
          </div>
        </Card>
      )}
    </Async>
  );
}

function LinesEditor({ label, lines, onChange }: { label: string; lines: { name: string; amount: string }[]; onChange: (l: { name: string; amount: string }[]) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex flex-col gap-2">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_120px_auto] gap-2">
            <Input value={l.name} onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Name" aria-label={`${label} name`} />
            <Input value={l.amount} onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} placeholder="₦" inputMode="decimal" aria-label={`${label} amount`} />
            <button type="button" onClick={() => onChange(lines.filter((_, j) => j !== i))} className="rounded-lg p-2 text-muted hover:bg-canvas" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => onChange([...lines, { name: "", amount: "" }])}><Plus className="h-4 w-4" /> Add</Button>
      </div>
    </div>
  );
}

function PayDialog({ person, onClose, onDone }: { person: StaffPayRow | null; onClose: () => void; onDone: () => void }) {
  const a = useAction();
  const toLines = (l: PayLine[] | undefined) => (l ?? []).map((x) => ({ name: x.name, amount: String(x.amountKobo / 100) }));
  const [allow, setAllow] = React.useState<{ name: string; amount: string }[]>([]);
  const [deduct, setDeduct] = React.useState<{ name: string; amount: string }[]>([]);
  React.useEffect(() => {
    setAllow(person?.pay ? toLines(person.pay.allowances) : [{ name: "Housing", amount: "" }, { name: "Transport", amount: "" }]);
    setDeduct(person?.pay ? toLines(person.pay.deductions) : [{ name: "Pension (8%)", amount: "" }, { name: "PAYE tax", amount: "" }]);
  }, [person]);
  const clean = (l: { name: string; amount: string }[]) => l.filter((x) => x.name.trim() && x.amount).map((x) => ({ name: x.name.trim(), amountKobo: Math.round(Number(x.amount.replace(/[,₦\s]/g, "")) * 100) }));
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await a.run(() =>
      api(`payroll/staff/${person!.id}`, {
        method: "PUT",
        body: { baseKobo: toKobo(f.get("base")), allowances: clean(allow), deductions: clean(deduct), bankName: String(f.get("bankName") || "") || null, accountNumber: String(f.get("accountNumber") || "") || null, accountName: String(f.get("accountName") || "") || null },
      }),
    );
    if (r) onDone();
  }
  return (
    <Dialog open={!!person} onClose={onClose} title={`Pay for ${person?.fullName ?? ""}`} subtitle="Monthly amounts in naira." wide>
      <form className="grid gap-4" onSubmit={submit}>
        <ErrorNote>{a.error}</ErrorNote>
        <div className="max-w-xs"><Label htmlFor="base">Basic salary (₦ a month)</Label><Input id="base" name="base" inputMode="decimal" required defaultValue={person?.pay ? String(person.pay.baseKobo / 100) : ""} /></div>
        <div className="grid gap-4 md:grid-cols-2">
          <LinesEditor label="Allowances" lines={allow} onChange={setAllow} />
          <LinesEditor label="Deductions" lines={deduct} onChange={setDeduct} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><Label htmlFor="bank">Bank</Label><Input id="bank" name="bankName" defaultValue={person?.pay?.bankName ?? ""} /></div>
          <div><Label htmlFor="acct">Account number</Label><Input id="acct" name="accountNumber" inputMode="numeric" pattern="\d{10}" defaultValue={person?.pay?.accountNumber ?? ""} /></div>
          <div><Label htmlFor="acctName">Account name</Label><Input id="acctName" name="accountName" defaultValue={person?.pay?.accountName ?? ""} /></div>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Close</Button><Button disabled={a.busy}>Save pay</Button></div>
      </form>
    </Dialog>
  );
}
