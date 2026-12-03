"use client";
import { LogIn, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, useApi } from "@/lib/api";
import { useAction } from "@/lib/useAction";

const time = (t: string) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

/** Staff sign in when they arrive and sign out when they leave. */
export function ClockIn() {
  const today = useApi<{ entry: { clockIn: string; clockOut: string | null } | null }>("clock/today");
  const a = useAction();
  const go = (path: "in" | "out") => void a.run(() => api(`clock/${path}`, { method: "POST" })).then(() => today.reload());
  if (!today.data) return null;
  const row = today.data.entry;
  return (
    <div className="no-print flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm">
      {!row ? (
        <>
          <span className="text-muted">You have not signed in today.</span>
          <Button size="sm" disabled={a.busy} onClick={() => go("in")}><LogIn className="h-4 w-4" /> Sign in for today</Button>
        </>
      ) : !row.clockOut ? (
        <>
          <span>Signed in at <b>{time(row.clockIn)}</b>.</span>
          <Button size="sm" variant="outline" disabled={a.busy} onClick={() => go("out")}><LogOut className="h-4 w-4" /> Sign out</Button>
        </>
      ) : (
        <span>In at <b>{time(row.clockIn)}</b>, out at <b>{time(row.clockOut)}</b>. See you tomorrow.</span>
      )}
      {a.error ? <span className="text-rose-600">{a.error}</span> : null}
    </div>
  );
}
