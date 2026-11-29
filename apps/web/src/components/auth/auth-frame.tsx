"use client";
import * as React from "react";
import { Logo } from "@/components/shell/logo";
import { RobotPeek } from "@/components/agent/robot";
import { cn } from "@/lib/utils";

/** Real screens from the demo school, captured from the running app (public/auth). */
const SLIDES = [
  {
    src: "/auth/dashboard.webp",
    title: "Your whole school at a glance",
    line: "Students, staff, fees collected and score entry for the current term.",
    bubble: "Good morning! Here’s your school today.",
  },
  {
    src: "/auth/agent.webp",
    title: "Ask about your school in plain English",
    line: "Who owes fees, who is falling behind, what needs you today.",
    bubble: "Ask me anything about your school.",
  },
  {
    src: "/auth/forecast.webp",
    title: "WAEC, NECO, JAMB and BECE forecast",
    line: "See who is on course for five credits, and who needs help while there is time.",
    bubble: "I spot candidates who need help early.",
  },
  {
    src: "/auth/fees.webp",
    title: "Fees, class by class",
    line: "Bills, part payments and online payment in one place.",
    bubble: "I can chase overdue fees, politely.",
  },
  {
    src: "/auth/autopilot.webp",
    title: "Reminders that send themselves",
    line: "Fee reminders and parent reports by SMS, WhatsApp and email.",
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

/** The brand panel: headline, a rotating real screenshot with Peak peeking over it, and what we cover. */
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
      className="relative hidden min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-brand-100 px-10 pt-10 pb-7 text-ink lg:flex xl:px-12"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative">
        <p className="flex items-center gap-2 text-[12px] font-medium tracking-[0.14em] text-orchid-600 uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-orchid-400" /> For Nigerian schools · Nursery to SS 3
        </p>
        <h2 className="mt-3 max-w-xl text-[2.35rem] leading-[1.08] font-medium tracking-[-0.035em] [@media(max-height:760px)]:text-[1.9rem]">
          Run your school. Help every student reach their{" "}
          <span className="relative inline-block">
            peak
            {/* Flat orange underline that rises at the end, like the line in the logo */}
            <svg viewBox="0 0 120 14" className="absolute -bottom-2 left-0 h-[0.32em] w-full" preserveAspectRatio="none" aria-hidden="true">
              <path d="M3 10 Q60 14 117 3" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-peak-500" />
            </svg>
          </span>
          .
        </h2>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#3b4a63] [@media(max-height:760px)]:hidden">
          Results, fees, admissions and exam prep in one place. Works on any phone, even on slow data.
        </p>
      </div>

      {/* Screenshot frame. Peak peeks over its top edge and comments on each screen. */}
      <div className="relative mt-[7.5rem] min-h-0 flex-1 [@media(max-height:760px)]:mt-[5.9rem]">
        <div className="absolute -top-[5.6rem] right-8 z-20 flex items-end gap-1 xl:right-12 [@media(max-height:760px)]:-top-[4.5rem]">
          <div
            key={shy ? "shy" : i}
            className="linx-pop mb-14 max-w-[15rem] rounded-2xl rounded-br-md bg-white px-3.5 py-2 text-[13px] font-medium text-ink shadow-[0_8px_24px_-12px_rgba(15,29,44,0.35)] ring-1 ring-brand-200 [@media(max-height:760px)]:mb-11"
          >
            {shy ? "I’m not looking. Promise!" : slide.bubble}
          </div>
          <RobotPeek shy={shy} className="h-[6.6rem] w-auto [@media(max-height:760px)]:h-[5.3rem]" />
        </div>
        <div className="relative z-10 h-full overflow-hidden rounded-[14px] bg-white shadow-[0_30px_60px_-30px_rgba(15,29,44,0.35)] ring-1 ring-brand-200">
          <div className="flex h-7 items-center gap-1.5 border-b border-line bg-[#f7f9fb] px-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#e1e8ef]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#e1e8ef]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#e1e8ef]" />
            <span className="ml-3 truncate text-[11px] text-muted">Grace of Christ International School (Demo)</span>
          </div>
          <div className="relative h-[calc(100%-1.75rem)]">
            {SLIDES.map((s, n) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={s.src}
                src={s.src}
                alt={n === i ? `LearnPeak screen: ${s.title}` : ""}
                aria-hidden={n !== i}
                loading={n === 0 ? "eager" : "lazy"}
                className={cn("absolute inset-0 h-full w-full object-cover object-left-top transition-opacity duration-700", n === i ? "opacity-100" : "opacity-0")}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Caption and slide picker */}
      <div className="relative mt-6 flex items-end justify-between gap-6">
        <div className="min-w-0" aria-live="polite">
          <p className="text-[17px] font-medium tracking-[-0.01em]">{slide.title}</p>
          <p className="mt-1 line-clamp-1 text-sm text-[#3b4a63]">{slide.line}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 pb-1.5 text-[12px] text-[#3b4a63] tabular-nums">
          {SLIDES.map((s, n) => (
            <button
              key={s.src}
              type="button"
              aria-label={`Show ${s.title}`}
              aria-current={n === i}
              onClick={() => setI(n)}
              className={cn("h-1.5 rounded-full transition-all", n === i ? "w-7 bg-brand-600" : "w-3 bg-brand-200 hover:bg-brand-300")}
            />
          ))}
        </div>
      </div>

      {/* What we cover: a truthful strip instead of customer logos */}
      <div className="relative mt-6 grid grid-cols-2 gap-6 border-t border-brand-200 pt-5 text-sm [@media(max-height:700px)]:hidden">
        <div>
          <p className="text-[11px] tracking-[0.14em] text-[#3b4a63] uppercase">Built for</p>
          <p className="mt-1 font-medium">Nursery · Primary · JSS · SS</p>
        </div>
        <div>
          <p className="text-[11px] tracking-[0.14em] text-[#3b4a63] uppercase">Exam prep for</p>
          <p className="mt-1 font-medium">WAEC · NECO · JAMB · BECE</p>
        </div>
      </div>
    </section>
  );
}

/**
 * Sign-in and registration frame. Always exactly one screen tall: the page never scrolls; if a
 * short phone cannot fit the form, only the form column scrolls. Phones get a compact light blue
 * header instead of the showcase panel.
 */
export function AuthFrame({ children, shy = false }: { children: React.ReactNode; shy?: boolean }) {
  return (
    <div className="relative h-dvh overflow-hidden bg-canvas text-ink">
      <div className="relative flex h-full lg:p-4 xl:p-5">
        <div className="flex h-full w-full overflow-hidden bg-white lg:gap-3 lg:rounded-[28px] lg:p-3 lg:shadow-[0_40px_80px_-50px_rgba(15,29,44,0.35)] lg:ring-1 lg:ring-line">
          <div className="flex min-h-0 w-full flex-col lg:w-[46%] lg:max-w-[600px] lg:shrink-0">
            {/* Phones and tablets: compact header with Peak sitting on its edge */}
            <header className="relative shrink-0 rounded-b-[24px] bg-brand-100 px-5 pt-5 pb-5 lg:hidden">
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Logo />
                  <p className="mt-2 text-[13px] leading-snug text-[#3b4a63]">Results, fees and WAEC prep in one place.</p>
                </div>
                <RobotPeek shy={shy} className="-mb-9 h-[4.4rem] w-auto shrink-0 self-end" />
              </div>
            </header>
            <div className="hidden px-10 pt-8 lg:block xl:px-14 [@media(max-height:760px)]:pt-5"><Logo /></div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col justify-center px-5 py-6 sm:px-6 lg:py-4">
                {children}
              </div>
            </div>

            <p className="hidden shrink-0 px-10 pb-6 text-xs text-muted xl:px-14 lg:[@media(min-height:761px)]:block">© {new Date().getFullYear()} LearnPeak · Made for Nigerian schools</p>
          </div>
          <Showcase shy={shy} />
        </div>
      </div>
    </div>
  );
}
