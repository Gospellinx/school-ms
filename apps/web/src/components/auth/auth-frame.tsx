"use client";
import * as React from "react";
import { Logo } from "@/components/shell/logo";
import { LinxAiMark, LinxPeek } from "@/components/agent/robot";
import { cn } from "@/lib/utils";

/** Real screens from the demo school, captured from the running app (public/auth). */
const SLIDES = [
  {
    src: "/auth/dashboard.webp",
    title: "Your whole school at a glance",
    line: "Students, staff, fees collected and score entry, live for the current term.",
    bubble: "Good morning! Here’s your school today.",
  },
  {
    src: "/auth/agent.webp",
    title: "Linx AI, your school assistant",
    line: "Ask in plain English. Answers come from your school’s own records.",
    bubble: "Ask me anything about your school.",
  },
  {
    src: "/auth/forecast.webp",
    title: "WAEC, NECO, JAMB and BECE forecast",
    line: "See who is on course for five credits and who needs help while there is time.",
    bubble: "I spot at-risk candidates early.",
  },
  {
    src: "/auth/fees.webp",
    title: "Fees, collected",
    line: "Bills, part payments and online payment, class by class.",
    bubble: "I can chase overdue fees, politely.",
  },
  {
    src: "/auth/autopilot.webp",
    title: "Autopilot follow-ups",
    line: "Fee reminders and parent reports by SMS, WhatsApp and email, on their own.",
    bubble: "Reminders go out, so you don’t have to.",
  },
];

const ROTATE_MS = 6500;

function useReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** The purple panel: headline, a rotating real screenshot with Linx peeking over it, and what we cover. */
function Showcase({ shy }: { shy: boolean }) {
  const [i, setI] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const reduced = useReducedMotion();
  React.useEffect(() => {
    if (paused || reduced) return;
    const t = window.setTimeout(() => setI((n) => (n + 1) % SLIDES.length), ROTATE_MS);
    return () => window.clearTimeout(t);
  }, [i, paused, reduced]);
  const slide = SLIDES[i];

  return (
    <section
      className="relative hidden min-h-0 flex-1 flex-col overflow-hidden rounded-[1.6rem] bg-brand-600 px-10 pt-9 pb-7 text-white lg:flex xl:px-12"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="pointer-events-none absolute -top-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-brand-400/50 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-orchid-400/30 blur-3xl" />

      <div className="relative">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-white/90 ring-1 ring-white/20">
          <LinxAiMark className="h-4 w-4 text-white" /> Now with Linx AI
        </span>
        <h2 className="mt-4 max-w-xl text-[2rem] leading-[1.12] font-bold tracking-tight xl:text-[2.4rem] [@media(max-height:760px)]:text-[1.75rem]">
          The simplest way to run your school.
        </h2>
        <p className="mt-2 max-w-lg text-[15px] text-white/80 [@media(max-height:760px)]:hidden">
          Results, fees, admissions and exam prep for Nigerian schools, Nursery to SS 3. Works on any phone, even on slow data.
        </p>
      </div>

      {/* Screenshot frame. Linx peeks over its top edge and comments on each screen. */}
      <div className="relative mt-[7.5rem] min-h-0 flex-1 [@media(max-height:760px)]:mt-[5.9rem]">
        <div className="absolute -top-[5.6rem] right-8 z-20 flex items-end gap-1 xl:right-12 [@media(max-height:760px)]:-top-[4.5rem]">
          <div key={shy ? "shy" : i} className="linx-pop mb-14 max-w-[15rem] rounded-2xl rounded-br-md bg-white px-3.5 py-2 text-[13px] font-semibold text-ink shadow-lg shadow-brand-900/20 [@media(max-height:760px)]:mb-11">
            {shy ? "I’m not looking. Promise!" : slide.bubble}
          </div>
          <LinxPeek shy={shy} className="h-[6.6rem] w-auto drop-shadow-[0_6px_10px_rgba(30,10,80,0.25)] [@media(max-height:760px)]:h-[5.3rem]" />
        </div>
        <div className="relative z-10 h-full overflow-hidden rounded-2xl bg-white shadow-2xl shadow-brand-900/40 ring-1 ring-white/30">
          <div className="flex h-7 items-center gap-1.5 border-b border-line bg-canvas px-3">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
            <span className="ml-3 truncate text-[11px] text-muted">Grace of Christ International School (Demo)</span>
          </div>
          <div className="relative h-[calc(100%-1.75rem)]">
            {SLIDES.map((s, n) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={s.src}
                src={s.src}
                alt={n === i ? `Linx School screen: ${s.title}` : ""}
                aria-hidden={n !== i}
                loading={n === 0 ? "eager" : "lazy"}
                className={cn("absolute inset-0 h-full w-full object-cover object-left-top transition-opacity duration-700", n === i ? "opacity-100" : "opacity-0")}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Caption and slide picker */}
      <div className="relative mt-5 flex items-end justify-between gap-6">
        <div className="min-w-0" aria-live="polite">
          <p className="text-lg font-bold">{slide.title}</p>
          <p className="mt-0.5 line-clamp-1 text-sm text-white/75">{slide.line}</p>
        </div>
        <div className="flex shrink-0 gap-1.5 pb-1.5">
          {SLIDES.map((s, n) => (
            <button
              key={s.src}
              type="button"
              aria-label={`Show ${s.title}`}
              aria-current={n === i}
              onClick={() => setI(n)}
              className={cn("h-2 rounded-full transition-all", n === i ? "w-6 bg-white" : "w-2 bg-white/40 hover:bg-white/70")}
            />
          ))}
        </div>
      </div>

      {/* What we cover: a truthful strip instead of customer logos */}
      <div className="relative mt-5 flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-white/15 pt-4 text-sm [@media(max-height:700px)]:hidden">
        <p><span className="text-white/60">Built for </span><span className="font-semibold">Nursery · Primary · JSS · SS</span></p>
        <p><span className="text-white/60">Exam prep for </span><span className="font-semibold">WAEC · NECO · JAMB · BECE</span></p>
      </div>
    </section>
  );
}

/**
 * Sign-in and registration frame. Always exactly one screen tall: the page never scrolls; if a
 * short phone cannot fit the form, only the form column scrolls. Phones get a compact purple header
 * instead of the showcase panel.
 */
export function AuthFrame({ children, shy = false }: { children: React.ReactNode; shy?: boolean }) {
  return (
    <div className="relative h-dvh overflow-hidden bg-gradient-to-b from-brand-50 via-canvas to-orchid-100/60">
      <div className="auth-grid pointer-events-none absolute inset-0" />
      <div className="relative flex h-full lg:p-4 xl:p-5">
        <div className="flex h-full w-full overflow-hidden bg-white lg:gap-3 lg:rounded-[2rem] lg:p-3 lg:shadow-xl lg:shadow-brand-900/5 lg:ring-1 lg:ring-white">
          <div className="flex min-h-0 w-full flex-col lg:w-[46%] lg:max-w-[600px] lg:shrink-0">
            {/* Phones and tablets: compact header with Linx sitting on its edge */}
            <header className="relative shrink-0 rounded-b-[1.75rem] bg-brand-600 px-5 pt-5 pb-5 text-white lg:hidden">
              <div className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-brand-400/60 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Logo light />
                  <p className="mt-2 text-[13px] leading-snug text-white/85">Results, fees and WAEC prep in one place.</p>
                </div>
                <LinxPeek shy={shy} className="-mb-9 h-[4.4rem] w-auto shrink-0 self-end" />
              </div>
            </header>
            <div className="hidden px-10 pt-8 lg:block xl:px-14 [@media(max-height:760px)]:pt-5"><Logo /></div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto flex min-h-full w-full max-w-[420px] flex-col justify-center px-5 py-6 sm:px-6 lg:py-4">
                {children}
              </div>
            </div>

            <p className="hidden shrink-0 px-10 pb-6 text-xs text-muted xl:px-14 lg:[@media(min-height:761px)]:block">© {new Date().getFullYear()} Linx School · Made for Nigerian schools</p>
          </div>
          <Showcase shy={shy} />
        </div>
      </div>
    </div>
  );
}
