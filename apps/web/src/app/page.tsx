"use client";
import { clearOfflineData } from "@/lib/offline";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap, HeartHandshake, ShieldCheck } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { PasswordInput } from "@/components/auth/password-input";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ErrorNote, SuccessNote } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

type Kind = "staff" | "parent" | "student" | "platform";

const KINDS: { kind: Kind; label: string; icon: React.ElementType }[] = [
  { kind: "staff", label: "Staff", icon: BookOpen },
  { kind: "parent", label: "Parent", icon: HeartHandshake },
  { kind: "student", label: "Student", icon: GraduationCap },
];

const SHOW_DEMO = process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === "true";

/** Demo accounts created by `pnpm db:seed`. Shown only when NEXT_PUBLIC_SHOW_DEMO_LOGINS=true. */
const DEMO: { kind: Kind; label: string; values: Record<string, string> }[] = [
  { kind: "staff", label: "Proprietor", values: { schoolSlug: "gcis-demo", email: "proprietor@demo.test", password: "demo-password" } },
  { kind: "staff", label: "Teacher", values: { schoolSlug: "gcis-demo", email: "teacher@demo.test", password: "demo-password" } },
  { kind: "parent", label: "Parent", values: { schoolSlug: "gcis-demo", phone: "0803 123 4567" } },
  { kind: "student", label: "Student", values: { schoolSlug: "gcis-demo", admissionNumber: "GCIS/S/001", pin: "123456" } },
  { kind: "platform", label: "Super admin", values: { email: "super@linxschool.test", password: "demo-password" } },
];

async function post(action: string, body: unknown) {
  const res = await fetch(`/session/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const issues = (data as { issues?: { message: string }[] }).issues;
    throw new Error(issues?.length ? issues.map((i) => i.message).join("; ") : (data as { message?: string }).message ?? "Could not sign in");
  }
  return data as { home?: string; devCode?: string };
}

export default function SignIn() {
  const [kind, setKind] = React.useState<Kind>("staff");
  const [values, setValues] = React.useState<Record<string, string>>({ schoolSlug: "" });
  const [codeSent, setCodeSent] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [shy, setShy] = React.useState(false);

  const v = (k: string) => values[k] ?? "";
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [k]: e.target.value });

  function choose(k: Kind) {
    setKind(k);
    setError(null);
    setNotice(null);
    setCodeSent(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const school = v("schoolSlug").trim().toLowerCase();
      let res: { home?: string; devCode?: string };
      if (kind === "staff") res = await post("login", { schoolSlug: school, email: v("email").trim(), password: v("password") });
      else if (kind === "student") res = await post("student", { schoolSlug: school, admissionNumber: v("admissionNumber").trim(), pin: v("pin").trim() });
      else if (kind === "platform") res = await post("platform", { email: v("email").trim(), password: v("password") });
      else if (!codeSent) {
        const sent = await post("parent-code", { schoolSlug: school, phone: v("phone") });
        setCodeSent(true);
        setNotice(
          sent.devCode
            ? `No SMS provider is set up, so here is the code instead: ${sent.devCode}`
            : "If this number is on the school's records, a 6-digit code is on its way by SMS.",
        );
        if (sent.devCode) setValues((cur) => ({ ...cur, code: sent.devCode! }));
        return;
      } else res = await post("parent", { schoolSlug: school, phone: v("phone"), code: v("code").trim() });
      // A new sign-in must not see offline copies of someone else's pages (queued changes stay with their owner).
      await clearOfflineData({ outbox: false });
      window.location.href = res.home ?? "/";
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame shy={shy}>
      <h1 className="text-[2rem] leading-[1.1] font-medium tracking-[-0.03em]">{kind === "platform" ? "Linx School staff" : "Welcome back"}</h1>
      <p className="mt-1 text-[15px] text-muted">{kind === "platform" ? "Sign in to manage all schools." : "Sign in to your school portal."}</p>

      {kind !== "platform" ? (
        <div className="mt-6 grid grid-cols-3 gap-1 rounded-2xl bg-canvas p-1 [@media(max-height:760px)]:mt-4" role="tablist" aria-label="I am signing in as">
          {KINDS.map(({ kind: k, label, icon: Icon }) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => choose(k)}
              className={cn(
                "flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors",
                kind === k ? "bg-white text-brand-700 shadow-sm ring-1 ring-line" : "text-muted hover:text-ink",
              )}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      ) : null}

      <form className="mt-5 flex flex-col gap-3.5 [@media(max-height:760px)]:mt-4 [@media(max-height:760px)]:gap-3" onSubmit={submit}>
        <ErrorNote>{error}</ErrorNote>
        <SuccessNote>{notice}</SuccessNote>
        {kind !== "platform" ? (
          <div>
            <Label htmlFor="school">School code</Label>
            <Input id="school" className="h-11" placeholder="e.g. gcis" value={v("schoolSlug")} onChange={set("schoolSlug")} required autoComplete="organization" />
          </div>
        ) : null}
        {kind === "staff" || kind === "platform" ? (
          <>
            <div>
              <Label htmlFor="email">Email address</Label>
              <Input id="email" className="h-11" type="email" placeholder="you@school.ng" value={v("email")} onChange={set("email")} required autoComplete="email" />
            </div>
            <div>
              <Label htmlFor="pw">Password</Label>
              <PasswordInput id="pw" className="h-11" value={v("password")} onChange={set("password")} required autoComplete="current-password" onShyChange={setShy} />
            </div>
          </>
        ) : kind === "student" ? (
          <>
            <div>
              <Label htmlFor="adm">Admission number</Label>
              <Input id="adm" className="h-11" placeholder="e.g. GCIS/S/001" value={v("admissionNumber")} onChange={set("admissionNumber")} required />
            </div>
            <div>
              <Label htmlFor="pin">PIN</Label>
              <PasswordInput id="pin" className="h-11" inputMode="numeric" placeholder="6-digit PIN from your school" value={v("pin")} onChange={set("pin")} required onShyChange={setShy} />
            </div>
          </>
        ) : (
          <>
            <div>
              <Label htmlFor="phone">Phone number the school has for you</Label>
              <Input id="phone" className="h-11" type="tel" inputMode="tel" placeholder="0803 123 4567" value={v("phone")} onChange={set("phone")} required disabled={codeSent} />
            </div>
            {codeSent ? (
              <div>
                <Label htmlFor="code">6-digit code</Label>
                <Input id="code" className="h-11" inputMode="numeric" autoComplete="one-time-code" value={v("code")} onChange={set("code")} required />
                <button type="button" className="mt-2 text-sm font-semibold text-brand-600" onClick={() => { setCodeSent(false); setNotice(null); }}>
                  Use a different number
                </button>
              </div>
            ) : null}
          </>
        )}
        <Button size="lg" className="group mt-1 w-full" disabled={busy}>
          {busy ? "Please wait…" : kind === "parent" && !codeSent ? "Text me a code" : "Sign in"}
          {busy ? null : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
        </Button>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted [@media(max-height:760px)]:mt-4">
        {kind === "platform" ? (
          <button type="button" className="font-semibold text-brand-600" onClick={() => choose("staff")}>Back to school sign-in</button>
        ) : (
          <>
            {kind === "staff" ? <p>New school? <Link href="/register" className="font-semibold text-brand-600 hover:text-brand-700">Register your school</Link></p> : <span />}
            <button type="button" className="inline-flex items-center gap-1.5 hover:text-ink" onClick={() => choose("platform")}>
              <ShieldCheck className="h-4 w-4" /> Linx School staff
            </button>
          </>
        )}
      </div>

      {SHOW_DEMO ? (
        <div className="mt-5 flex flex-wrap items-center gap-1 rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 px-2.5 py-2 [@media(max-height:760px)]:mt-4">
          <span className="mr-0.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Demo</span>
          {DEMO.map((d) => (
            <button
              key={d.label}
              type="button"
              onClick={() => { choose(d.kind); setValues(d.values); }}
              className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100 hover:bg-brand-50"
            >
              {d.label}
            </button>
          ))}
        </div>
      ) : null}
    </AuthFrame>
  );
}
