"use client";
import * as React from "react";
import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Async, Empty, ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { api, useApi } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { useAction } from "@/lib/useAction";

interface Shelf {
  books: { id: string; title: string; author: string | null; category: string | null; available: number }[];
  loans: { id: string; bookId: string; title: string; status: string; dueOn: string | null }[];
}

export default function StudentLibrary() {
  const [q, setQ] = React.useState("");
  const data = useApi<Shelf>(`student/library${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const a = useAction();
  const asked = new Set((data.data?.loans ?? []).map((l) => l.bookId));
  return (
    <>
      <PageHeader title="Library" subtitle="Find a book and ask for it. Collect it from the library once it is approved." />
      <ErrorNote className="mb-4">{a.error}</ErrorNote>
      <SuccessNote className="mb-4">{a.notice}</SuccessNote>
      <Async data={data.data} error={data.error}>
        {(d) => (
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <Card>
              <CardHeader title="Books" />
              <Input placeholder="Search title or author" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3 max-w-sm" />
              {d.books.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {d.books.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3">
                      <span className="min-w-0"><span className="block truncate font-semibold">{b.title}</span><span className="text-xs text-muted">{[b.author, b.category].filter(Boolean).join(" · ") || "—"}</span></span>
                      {asked.has(b.id) ? <Badge tone="blue">Asked</Badge> : (
                        <Button size="sm" variant={b.available ? "primary" : "outline"} disabled={!b.available || a.busy} onClick={() => void a.run(() => api("student/library/requests", { method: "POST", body: { bookId: b.id } }), "Request sent to the librarian.").then(data.reload)}>
                          {b.available ? "Ask for it" : "All out"}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <Empty icon={BookOpen} title={q ? "No books match" : "The library is empty for now"} />}
            </Card>
            <Card className="h-fit">
              <CardHeader title="My books" />
              {d.loans.length ? (
                <ul className="grid gap-2 text-sm">
                  {d.loans.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2">
                      <span className="font-medium">{l.title}</span>
                      {l.status === "requested" ? <Badge tone="amber">Waiting</Badge> : <Badge tone="green">Due {shortDate(l.dueOn)}</Badge>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">You have no books out.</p>}
            </Card>
          </div>
        )}
      </Async>
    </>
  );
}
