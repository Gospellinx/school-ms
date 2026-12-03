"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { ErrorNote } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STEPS = ["Your school", "Your account"];

/** Registers a school and its proprietor account in two short steps, then opens the school admin portal. */
export default function RegisterSchool() {
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [slug, setSlug] = React.useState("");
  const [step, setStep] = React.useState(0);
  const [shy, setShy] = React.useState(false);
  const [ref, setRef] = React.useState("");
  React.useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("ref");
    if (r) setRef(r.toUpperCase());
  }, []);
  const stepOne = React.useRef<HTMLDivElement>(null);

  /** Moves on only when the school fields are valid, showing the browser's own hints otherwise. */
  function next() {
    const fields = Array.from(stepOne.current?.querySelectorAll("input") ?? []);
    const bad = fields.find((f) => !f.checkValidity());
    if (bad) {
      bad.reportValidity();
      return;
    }
    setError(null);
    setStep(1);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step === 0) return next();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setError(null);
    const res = await fetch("/session/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        school: { name: str("name"), slug: slug.toLowerCase(), motto: str("motto") || undefined, address: str("address") || undefined },
        owner: { fullName: str("fullName"), email: str("email"), password: String(f.get("password")) },
        referralCode: ref.trim() || undefined,
      }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      window.location.href = body.home ?? "/admin";
      return;
    }
    const message = body.issues?.map((i: { path: string; message: string }) => `${i.path}: ${i.message}`).join("; ") ?? body.message ?? "Could not register";
    setError(message);
    // A problem with the school details (e.g. the code is taken) is fixed on step 1.
    if (/school|slug|code/i.test(message)) setStep(0);
  }

  return (
    <AuthFrame shy={shy}>
      {/* Step indicator */}
      <ol className="flex items-center gap-2 text-xs font-semibold" aria-label="Steps">
        {STEPS.map((label, n) => (
          <li key={label} className="flex items-center gap-2" aria-current={n === step ? "step" : undefined}>
            <span
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full text-[11px] transition-colors",
                n < step ? "bg-emerald-500 text-white" : n === step ? "bg-brand-600 text-white" : "bg-canvas text-muted ring-1 ring-line",
              )}
            >
              {n < step ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n + 1}
            </span>
            <span className={n === step ? "text-ink" : "text-muted"}>{label}</span>
            {n < STEPS.length - 1 ? <span className={cn("mx-1 h-px w-8", n < step ? "bg-emerald-400" : "bg-line")} /> : null}
          </li>
        ))}
      </ol>

      <h1 className="mt-5 text-[2rem] leading-[1.1] font-medium tracking-[-0.03em]">{step === 0 ? "Register your school" : "Create your account"}</h1>
      <p className="mt-1 text-[15px] text-muted">
        {step === 0
          ? "You get Nursery, Primary, JSS and SS sections with standard grading. You can change them later."
          : "You will be the proprietor. You can add your admins and teachers once you are in."}
      </p>

      <form className="mt-5 flex flex-col gap-3.5" onSubmit={submit}>
        <ErrorNote>{error}</ErrorNote>

        <div ref={stepOne} className={cn("flex flex-col gap-3.5", step !== 0 && "hidden")}>
          <div>
            <Label htmlFor="name">School name</Label>
            <Input
              id="name"
              name="name"
              className="h-11"
              required
              placeholder="e.g. Grace of Christ International School"
              onBlur={(e) => !slug && setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40))}
            />
          </div>
          <div>
            <Label htmlFor="slug">School code</Label>
            <Input id="slug" className="h-11" required value={slug} onChange={(e) => setSlug(e.target.value)} pattern="[a-z0-9\-]+" placeholder="e.g. gcis" />
            <p className="mt-1 text-xs text-muted">Lowercase letters, numbers and dashes. Everyone types this to sign in.</p>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div><Label htmlFor="motto">Motto <span className="font-normal text-muted">(optional)</span></Label><Input id="motto" name="motto" className="h-11" /></div>
            <div><Label htmlFor="address">Address <span className="font-normal text-muted">(optional)</span></Label><Input id="address" name="address" className="h-11" /></div>
          </div>
          <div>
            <Label htmlFor="ref">Partner code <span className="font-normal text-muted">(optional)</span></Label>
            <Input id="ref" className="h-11 uppercase" value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} maxLength={20} placeholder="If an agent introduced you" />
          </div>
        </div>

        <div className={cn("flex flex-col gap-3.5", step !== 1 && "hidden")}>
          <div><Label htmlFor="fullName">Your full name</Label><Input id="fullName" name="fullName" className="h-11" required={step === 1} autoComplete="name" placeholder="e.g. Mrs. Grace Adeyemi" /></div>
          <div><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" className="h-11" required={step === 1} autoComplete="email" placeholder="you@school.ng" /></div>
          <div>
            <Label htmlFor="password">Password</Label>
            <PasswordInput id="password" name="password" className="h-11" minLength={8} required={step === 1} autoComplete="new-password" placeholder="At least 8 characters" onShyChange={setShy} />
          </div>
        </div>

        <div className="mt-1 flex items-center gap-3">
          {step === 1 ? (
            <Button type="button" variant="outline" size="lg" className="px-4" onClick={() => setStep(0)} aria-label="Back to school details">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          ) : null}
          <Button size="lg" className="group flex-1" disabled={busy}>
            {busy ? "Creating your school…" : step === 0 ? "Continue" : "Create school"}
            {busy ? null : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
          </Button>
        </div>
      </form>

      <p className="mt-3 text-sm text-muted">Free for 30 days with every feature. <Link href="/pricing" className="font-semibold text-brand-600 hover:text-brand-700">See pricing</Link></p>
      <p className="mt-2 text-sm text-muted">
        Already have an account? <Link href="/" className="font-semibold text-brand-600 hover:text-brand-700">Sign in</Link>
      </p>
    </AuthFrame>
  );
}
